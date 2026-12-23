#!/usr/bin/env bash
set -Eeuo pipefail

ROOT=/opt/ravancheck-staging
CANDIDATE="$ROOT/.phase5d-candidate/compose.staging.yaml"
cd "$ROOT"
[[ -s "$CANDIDATE" ]] || { echo 'Corrected candidate Compose file is missing.' >&2; exit 2; }

compose() {
  docker compose --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$CANDIDATE" "$@"
}

for image in ravancheck/backend:phase5d-domain ravancheck/frontend:phase5d-domain-ssr-proxyfix; do
  docker image inspect "$image" >/dev/null || { echo "Candidate image missing: $image" >&2; exit 2; }
done

backend_cid=''
frontend_cid=''
override_file="$ROOT/.phase5d-candidate/ssr-test.override.yaml"
cleanup() {
  [[ -z "$frontend_cid" ]] || docker rm -f "$frontend_cid" >/dev/null 2>&1 || true
  [[ -z "$backend_cid" ]] || docker rm -f "$backend_cid" >/dev/null 2>&1 || true
  rm -f "$override_file"
}
trap cleanup EXIT

suffix="$(date -u +%Y%m%d%H%M%S)"
backend_name="ravancheck-phase5d-backend-check-$suffix"
backend_cid="$(compose run -d --no-deps --name "$backend_name" backend)"
[[ -n "$backend_cid" ]] || { echo 'Could not start isolated candidate backend.' >&2; exit 3; }

state=''
for _ in $(seq 1 50); do
  state="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$backend_cid" 2>/dev/null || true)"
  [[ "$state" == healthy || "$state" == unhealthy ]] && break
  sleep 2
done
docker inspect --format '{{range .State.Health.Log}}{{printf "healthcheck_exit=%d output=%s\n" .ExitCode .Output}}{{end}}' "$backend_cid"
[[ "$state" == healthy ]] || { echo "Corrected backend healthcheck did not become healthy (state=$state)." >&2; exit 4; }

docker exec "$backend_cid" python -c 'import http.client; c=http.client.HTTPConnection("127.0.0.1",8000,timeout=4); c.request("GET","/api/v1/health/",headers={"Host":"ravancheck.ir","X-Forwarded-Proto":"https"}); r=c.getresponse(); print("No-redirect healthcheck status="+str(r.status)+" location="+str(r.getheader("Location"))); raise SystemExit(0 if r.status == 200 and not r.getheader("Location") else 1)'

backend_ip="$(docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' "$backend_cid")"
[[ -n "$backend_ip" ]] || { echo 'Could not find isolated candidate backend address.' >&2; exit 5; }
[[ "$backend_ip" =~ ^[0-9]+\.[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo 'Unexpected isolated backend address format.' >&2; exit 5; }
printf 'services:\n  frontend:\n    extra_hosts:\n      - "backend:%s"\n' "$backend_ip" > "$override_file"
chmod 0600 "$override_file"
frontend_name="ravancheck-phase5d-frontend-check-$suffix"
frontend_cid="$(docker compose --project-directory "$ROOT" --env-file "$ROOT/.env.staging" -f "$CANDIDATE" -f "$override_file" run -d --no-deps --name "$frontend_name" frontend)"
[[ -n "$frontend_cid" ]] || { echo 'Could not start isolated candidate SSR container.' >&2; exit 5; }

state=''
for _ in $(seq 1 40); do
  state="$(docker inspect --format '{{if .State.Health}}{{.State.Health.Status}}{{else}}{{.State.Status}}{{end}}' "$frontend_cid" 2>/dev/null || true)"
  [[ "$state" == healthy || "$state" == unhealthy ]] && break
  sleep 2
done
[[ "$state" == healthy ]] || {
  docker logs --tail 60 "$frontend_cid" 2>&1 || true
  echo "Isolated candidate frontend did not become healthy (state=$state)." >&2
  exit 6
}

docker exec "$frontend_cid" node -e 'fetch("http://backend:8000/api/v1/public/content/",{redirect:"manual",headers:{Accept:"application/json","X-Forwarded-Proto":"https"}}).then(async r=>{console.log("SSR internal public API status="+r.status+" location="+String(r.headers.get("location")));if(r.status!==200||r.headers.has("location"))process.exit(1);await r.arrayBuffer()}).catch(e=>{console.error("SSR internal API request failed: "+e.name);process.exit(1)})'
docker exec "$frontend_cid" node -e 'fetch("http://127.0.0.1:3000/").then(async r=>{const b=await r.arrayBuffer();console.log("Isolated SSR homepage status="+r.status+" bytes="+b.byteLength);if(!r.ok||b.byteLength===0)process.exit(1)}).catch(e=>{console.error("Isolated SSR request failed: "+e.name);process.exit(1)})'

echo 'Isolated candidate checks passed: backend health is HTTP 200 without redirects; candidate SSR homepage responds; no host ports were published.'
echo 'Temporary candidate containers will be removed. Existing services, database, volumes, firewall and public ports were not changed.'
