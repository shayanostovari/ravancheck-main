"""Local policy and failure-injection tests for Phase 5D transactions."""

from __future__ import annotations

import os
from pathlib import Path
import re
import shlex
import shutil
import subprocess
import tempfile
import unittest


ROOT = Path(__file__).resolve().parents[2]
HELPER = ROOT / "scripts/lib/phase5d-public-transaction.sh"
ISOLATED_RUNNER = ROOT / "scripts/phase5d-root-isolated-validation.sh"
if os.name == "nt":
    BASH = os.environ.get("PHASE5D_TEST_BASH", r"C:\Program Files\Git\bin\bash.exe")
else:
    BASH = os.environ.get("PHASE5D_TEST_BASH", shutil.which("bash") or "bash")


def read(relative_path: str) -> str:
    return (ROOT / relative_path).read_text(encoding="utf-8")


def shell_path(path: Path) -> str:
    value = path.resolve().as_posix()
    if os.name == "nt" and re.match(r"^[A-Za-z]:", value):
        value = "/" + value[0].lower() + value[2:]
    return shlex.quote(value)


def run_bash(script: str, *, timeout: float = 10) -> subprocess.CompletedProcess[str]:
    environment = os.environ.copy()
    bash_preamble = f"source {shell_path(HELPER)}\n"
    if os.name == "nt":
        environment["PHASE5D_PYTHON"] = "python"
        # Windows cannot atomically replace directory junctions. Keep the
        # production helper untouched and use an explicit state-file adapter
        # only in the Git Bash test process; production's os.replace branch is
        # covered by a source-level assertion and is executed on Linux hosts.
        bash_preamble += (
            "phase5d_atomic_switch_link() { local target=$1 link=$2 tmp=${link}.test.$$; "
            "printf '%s\\n' \"$target\" >\"$tmp\" || return 1; "
            "mv -f -- \"$tmp\" \"$link\"; }\n"
        )
    return subprocess.run(
        [BASH, "-c", f"{bash_preamble}{script}"],
        cwd=ROOT,
        text=True,
        capture_output=True,
        timeout=timeout,
        check=False,
        env=environment,
    )


def run_isolated_runner_bash(script: str, *, timeout: float = 10) -> subprocess.CompletedProcess[str]:
    environment = os.environ.copy()
    environment["PHASE5D_VALIDATION_LIBRARY_ONLY"] = "YES"
    return subprocess.run(
        [BASH, "-c", f"source {shell_path(ISOLATED_RUNNER)}\n{script}"],
        cwd=ROOT,
        text=True,
        capture_output=True,
        timeout=timeout,
        check=False,
        env=environment,
    )


class PublicPreviewPolicyTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.public_nginx = read("deploy/nginx/staging-public-preview.conf")
        cls.public_compose = read("compose.public-preview.yaml")
        cls.candidate_compose = read("compose.public-preview-private-test.yaml")
        cls.staging_compose = read("compose.staging.yaml")
        cls.django_settings = read("backend/config/settings/base.py")
        cls.publisher = read("scripts/phase5d-root-publish-public-preview.sh")
        cls.emergency_rollback = read("scripts/phase5d-root-rollback-public-preview.sh")
        cls.private_check = read("scripts/phase5d-root-private-preview-check.sh")

    def setUp(self) -> None:
        self.temp = Path(tempfile.mkdtemp(prefix="ravancheck-phase5d-test-"))
        self.old = self.temp / "release-old"
        self.candidate = self.temp / "release-candidate"
        self.current = self.temp / "current"
        (self.temp / "old.conf").write_text("old public config\n", encoding="utf-8")
        (self.temp / "old.compose").write_text("old public compose\n", encoding="utf-8")
        (self.temp / "candidate.conf").write_text("candidate public config\n", encoding="utf-8")
        (self.temp / "candidate.compose").write_text("candidate public compose\n", encoding="utf-8")
        self.create_release(self.old, "old.conf", "old.compose")
        self.create_release(self.candidate, "candidate.conf", "candidate.compose")
        result = run_bash(f"phase5d_atomic_switch_link {shell_path(self.old)} {shell_path(self.current)}")
        self.assertEqual(result.returncode, 0, result.stderr)

    def tearDown(self) -> None:
        shutil.rmtree(self.temp, ignore_errors=True)

    def create_release(self, destination: Path, nginx_name: str, compose_name: str) -> None:
        result = run_bash(
            "phase5d_create_release "
            f"{shell_path(destination)} {shell_path(self.temp / nginx_name)} {shell_path(self.temp / compose_name)}"
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def assert_current_target(self, expected: Path) -> None:
        if os.name == "nt":
            check = run_bash(f"[[ $(cat {shell_path(self.current)}) == {shell_path(expected)} ]]")
        else:
            check = run_bash(f"[[ $(readlink -f {shell_path(self.current)}) == $(readlink -f {shell_path(expected)}) ]]")
        self.assertEqual(check.returncode, 0, check.stderr)

    def test_production_release_pointer_uses_atomic_symlink_replace(self) -> None:
        helper = read("scripts/lib/phase5d-public-transaction.sh")
        self.assertIn("os.symlink(target,tmp,target_is_directory=True); os.replace(tmp,link)", helper)
        self.assertIn("/proc/sys/kernel/random/boot_id", helper)
        self.assertIn('os.fsync(f.fileno())', helper)

    def test_nginx_effective_dump_checksum_matches_target_file_and_rejects_mismatch(self) -> None:
        config = self.temp / "staging-public-preview.conf"
        dump_file = self.temp / "nginx-T.txt"
        config.write_text("server { listen 8443 ssl; }\n", encoding="utf-8")
        dump_file.write_text("# configuration file /etc/nginx/conf.d/default.conf:\n" + config.read_text() + "\n# configuration file /etc/nginx/nginx.conf:\nevents {}\n", encoding="utf-8")
        good = run_bash(f"dump=$(cat {shell_path(dump_file)}); phase5d_verify_nginx_dump \"$dump\" {shell_path(config)}")
        self.assertEqual(good.returncode, 0, good.stderr)
        dump_file.write_text("# configuration file /etc/nginx/conf.d/default.conf:\nserver { listen 8080; }\n", encoding="utf-8")
        bad = run_bash(f"dump=$(cat {shell_path(dump_file)}); phase5d_verify_nginx_dump \"$dump\" {shell_path(config)}")
        self.assertNotEqual(bad.returncode, 0)

    def test_sigkill_after_switch_leaves_journal_and_next_run_can_recover(self) -> None:
        journal = self.temp / "active-transaction"
        crashed = run_bash(
            f"phase5d_write_recovery_state {shell_path(journal)} activation-started {shell_path(self.temp / 'snapshot')} {shell_path(self.old)} {shell_path(self.candidate)}\n"
            f"phase5d_atomic_switch_link {shell_path(self.candidate)} {shell_path(self.current)}\nkill -KILL $$"
        )
        self.assertNotEqual(crashed.returncode, 0)
        self.assertTrue(journal.is_file())
        self.assert_current_target(self.candidate)
        recovered = run_bash(
            f"phase5d_restore_release_link {shell_path(self.old)} {shell_path(self.current)}\n"
            f"phase5d_clear_recovery_state {shell_path(journal)}"
        )
        self.assertEqual(recovered.returncode, 0, recovered.stderr)
        self.assertFalse(journal.exists())
        self.assert_current_target(self.old)

    def test_public_nginx_has_no_basic_auth_and_keeps_security_headers(self) -> None:
        self.assertNotRegex(self.public_nginx, r"(?m)^\s*auth_basic(?:_user_file)?\s")
        self.assertIn('add_header X-Robots-Tag "noindex, nofollow, noarchive, nosnippet" always;', self.public_nginx)
        self.assertIn('add_header Strict-Transport-Security "max-age=86400; includeSubDomains" always;', self.public_nginx)
        self.assertIn("proxy_hide_header Referrer-Policy;", self.public_nginx)
        self.assertIn('add_header Referrer-Policy "same-origin" always;', self.public_nginx)

    def test_public_compose_does_not_mount_htpasswd(self) -> None:
        self.assertIn("volumes: !override", self.public_compose)
        self.assertNotIn("staging.htpasswd", self.public_compose)
        self.assertNotIn("staging.htpasswd", self.candidate_compose)
        self.assertIn(".phase5d-public-current/staging-public-preview.conf", self.public_compose)
        self.assertIn("/etc/letsencrypt:/etc/letsencrypt:ro", self.public_compose)
        self.assertIn("staticfiles:/srv/static:ro", self.public_compose)

    def test_public_nginx_keeps_admin_and_private_apis_at_django_boundary(self) -> None:
        self.assertRegex(self.public_nginx, r"(?s)location \^~ /admin/ \{.*?proxy_pass http://backend:8000;")
        self.assertRegex(self.public_nginx, r"(?s)location /api/ \{.*?proxy_pass http://backend:8000;")
        self.assertIn("location ^~ /media/ { return 404; }", self.public_nginx)
        self.assertIn("location ^~ /assets/", self.public_nginx)

    def test_application_session_and_csrf_guards_remain_enabled(self) -> None:
        self.assertIn('"django.middleware.csrf.CsrfViewMiddleware"', self.django_settings)
        self.assertIn("https://ravancheck.ir,https://www.ravancheck.ir", self.staging_compose)
        self.assertIn('DJANGO_CSRF_COOKIE_SECURE: "true"', self.staging_compose)
        self.assertIn('DJANGO_SESSION_COOKIE_SECURE: "true"', self.staging_compose)

    def test_live_config_is_inspected_for_effective_basic_auth_and_candidate_validation(self) -> None:
        self.assertIn('docker exec "$LIVE_NGINX" nginx -T', self.publisher)
        self.assertIn('docker run --rm --network none', self.publisher)
        self.assertIn("Candidate effective Nginx config contains Basic Auth.", self.publisher)
        self.assertIn('docker port "$LIVE_NGINX"', self.publisher)
        self.assertIn('docker inspect --format', self.publisher)

    def test_published_port_guards_handle_grep_patterns_starting_with_dash(self) -> None:
        self.assertIn("grep -Eq -- '-> (0\\.0\\.0\\.0|\\[::\\]):80$'", self.publisher)
        self.assertIn("grep -Eq -- '-> (0\\.0\\.0\\.0|\\[::\\]):443$'", self.publisher)
        self.assertIn("grep -Eq -- '-> (0\\.0\\.0\\.0|\\[::\\]):80$'", self.private_check)

    def test_automatic_rollback_verifies_nginx_health_https_headers_and_no_auth(self) -> None:
        self.assertIn("docker exec \"$cid\" nginx -t", self.publisher)
        self.assertIn("https://ravancheck.ir/", self.publisher)
        self.assertIn("grep -i '^WWW-Authenticate:'", self.publisher)
        self.assertIn("phase5d_check_security_headers", self.publisher)
        self.assertIn("PUBLIC_ROLLBACK_VERIFIED", self.publisher)
        self.assertNotIn("phase5d-root-rollback-public-preview.sh", self.publisher)
        self.assertIn("up -d --force-recreate --no-build --no-deps nginx", self.publisher)
        self.assertIn("phase5d_verify_nginx_config", self.publisher)
        self.assertIn("/api/v1/dashboard/overview/", self.publisher)
        self.assertIn("/media/private/phase5d-rollback-check", self.publisher)

    def test_activation_and_rollback_force_only_nginx_and_check_config_fingerprints(self) -> None:
        self.assertIn('"${PUBLIC_COMPOSE[@]}" up -d --force-recreate --no-build --no-deps nginx', self.publisher)
        self.assertIn('phase5d_verify_nginx_config "$cid" "$release_dir/staging-public-preview.conf"', self.publisher)
        self.assertIn('phase5d_verify_nginx_config "$nginx_cid" "$ROOT/deploy/nginx/staging.conf" private', self.emergency_rollback)
        self.assertIn('up -d --force-recreate --no-build --no-deps nginx', self.emergency_rollback)
        helper = read("scripts/lib/phase5d-public-transaction.sh")
        self.assertIn('docker exec "$container_id" cat /etc/nginx/conf.d/default.conf | sha256sum', helper)
        self.assertIn('phase5d_verify_nginx_dump "$dump" "$expected_conf"', helper)

    def test_security_header_parser_accepts_full_set_and_rejects_each_missing_header(self) -> None:
        required = [
            "Strict-Transport-Security: max-age=86400; includeSubDomains",
            "X-Robots-Tag: noindex, nofollow, noarchive, nosnippet",
            "Referrer-Policy: same-origin",
            "X-Content-Type-Options: nosniff",
            "X-Frame-Options: DENY",
        ]
        header_file = self.temp / "headers.txt"
        header_file.write_text("\r\n".join(required) + "\r\n", encoding="ascii")
        good = run_bash(f"phase5d_check_security_headers {shell_path(header_file)}")
        self.assertEqual(good.returncode, 0, good.stderr)
        for missing in required:
            header_file.write_text("\r\n".join(line for line in required if line != missing) + "\r\n", encoding="ascii")
            bad = run_bash(f"phase5d_check_security_headers {shell_path(header_file)}")
            self.assertNotEqual(bad.returncode, 0, f"accepted missing header: {missing}")

    def test_snapshot_manifest_covers_timer_hook_and_private_emergency_files(self) -> None:
        renewal = self.temp / "renewal.conf"
        hook = self.temp / "hook"
        private_compose = self.temp / "private.compose"
        private_nginx = self.temp / "private.nginx"
        snapshot = self.temp / "snapshot"
        snapshot.mkdir()
        renewal.write_text("renewal-data\n", encoding="utf-8")
        hook.write_text("hook-data\n", encoding="utf-8")
        private_compose.write_text("private-compose\n", encoding="utf-8")
        private_nginx.write_text("private-nginx\n", encoding="utf-8")
        made = run_bash(
            "phase5d_create_snapshot "
            f"{shell_path(snapshot)} {shell_path(self.old)} {shell_path(renewal)} {shell_path(hook)} active enabled "
            f"{shell_path(private_compose)} {shell_path(private_nginx)}"
        )
        self.assertEqual(made.returncode, 0, made.stderr)
        verified = run_bash(f"phase5d_verify_snapshot {shell_path(snapshot)}")
        self.assertEqual(verified.returncode, 0, verified.stderr)
        self.assertEqual((snapshot / "nginx-reload-hook-state").read_text().strip(), "present")
        self.assertEqual((snapshot / "certbot-timer-active-state").read_text().strip(), "active")
        self.assertEqual((snapshot / "certbot-timer-enabled").read_text().strip(), "yes")
        self.assertEqual((snapshot / "certbot-timer-masked").read_text().strip(), "no")
        self.assertEqual((snapshot / "certbot-timer-unit-file-state").read_text().strip(), "enabled")
        self.assertTrue((snapshot / "snapshot.sha256").is_file())

    def test_incomplete_or_corrupt_snapshot_is_rejected_without_restoring_files(self) -> None:
        renewal = self.temp / "renewal.conf"
        hook = self.temp / "hook"
        private_compose = self.temp / "private.compose"
        private_nginx = self.temp / "private.nginx"
        snapshot = self.temp / "snapshot"
        snapshot.mkdir()
        renewal.write_text("old renewal\n", encoding="utf-8")
        hook.write_text("old hook\n", encoding="utf-8")
        private_compose.write_text("private compose\n", encoding="utf-8")
        private_nginx.write_text("private nginx\n", encoding="utf-8")
        run = run_bash(
            "phase5d_create_snapshot "
            f"{shell_path(snapshot)} {shell_path(self.old)} {shell_path(renewal)} {shell_path(hook)} inactive disabled "
            f"{shell_path(private_compose)} {shell_path(private_nginx)}"
        )
        self.assertEqual(run.returncode, 0, run.stderr)
        (snapshot / "previous-public-preview.conf").write_text("tampered\n", encoding="utf-8")
        renewal.write_text("current renewal\n", encoding="utf-8")
        restore = run_bash(
            "phase5d_restore_snapshot_files "
            f"{shell_path(snapshot)} {shell_path(renewal)} {shell_path(hook)}"
        )
        self.assertNotEqual(restore.returncode, 0)
        self.assertEqual(renewal.read_text(encoding="utf-8"), "current renewal\n")
        self.assertEqual(hook.read_text(encoding="utf-8"), "old hook\n")

    def test_legacy_snapshot_is_retained_but_requires_explicit_timer_limit_acknowledgement(self) -> None:
        snapshot = self.temp / "legacy-snapshot"
        snapshot.mkdir()
        files = {
            "previous-public-preview.conf": "public nginx\n",
            "previous-public-preview-compose.yaml": "public compose\n",
            "ravancheck.ir.conf": "renewal\n",
            "compose.staging.yaml": "private compose\n",
            "staging.conf": "private nginx\n",
            "certbot-timer-was-active": "1\n",
            "previous-release-target": str(self.old) + "\n",
            "nginx-reload-hook-state": "absent\n",
        }
        for name, value in files.items():
            (snapshot / name).write_text(value, encoding="utf-8")
        legacy_manifest = " ".join(files.keys())
        made = run_bash(f"cd {shell_path(snapshot)} && sha256sum {legacy_manifest} >snapshot.sha256")
        self.assertEqual(made.returncode, 0, made.stderr)
        verified = run_bash(f"phase5d_verify_snapshot {shell_path(snapshot)}")
        self.assertEqual(verified.returncode, 0, verified.stderr)
        refused = run_bash(f"phase5d_timer_restore_compatibility_check {shell_path(snapshot)}")
        self.assertNotEqual(refused.returncode, 0)
        acknowledged = run_bash(f"PHASE5D_ACCEPT_LEGACY_TIMER_SNAPSHOT=YES phase5d_timer_restore_compatibility_check {shell_path(snapshot)}")
        self.assertEqual(acknowledged.returncode, 0, acknowledged.stderr)
        self.assertTrue((snapshot / "snapshot.sha256").is_file(), "legacy backups must not be deleted")

    def test_hup_trap_runs_rollback_and_restores_public_pointer(self) -> None:
        marker = self.temp / "rollback-ran"
        script = (
            f"phase5d_atomic_switch_link {shell_path(self.candidate)} {shell_path(self.current)}\n"
            f"trap 'phase5d_atomic_switch_link {shell_path(self.old)} {shell_path(self.current)}; printf done >{shell_path(marker)}; exit 129' EXIT\n"
            "phase5d_install_signal_traps\nkill -HUP $$\n"
        )
        result = run_bash(script)
        self.assertEqual(result.returncode, 129, result.stderr)
        self.assertTrue(marker.is_file())
        self.assert_current_target(self.old)

    def test_candidate_nginx_validation_failure_never_switches_live_pointer(self) -> None:
        state = self.temp / "activated"
        script = (
            "validate_candidate() { return 1; }\n"
            f"activate_release() {{ printf called >{shell_path(state)}; return 0; }}\n"
            f"phase5d_activate_release {shell_path(self.candidate)} {shell_path(self.current)} {shell_path(self.old)} validate_candidate activate_release; rc=$?; printf '%s' \"$rc\" >{shell_path(self.temp / 'rc')}\n"
        )
        result = run_bash(script)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.temp / "rc").read_text(), "10")
        self.assertFalse(state.exists())
        self.assert_current_target(self.old)

    def test_compose_mismatch_is_rejected_before_pointer_switch(self) -> None:
        state = self.temp / "activated"
        script = (
            "validate_compose() { grep -q 'approved-overlay' \"$1/compose.public-preview.yaml\"; }\n"
            f"activate_release() {{ printf called >{shell_path(state)}; return 0; }}\n"
            f"phase5d_activate_release {shell_path(self.candidate)} {shell_path(self.current)} {shell_path(self.old)} validate_compose activate_release; rc=$?; printf '%s' \"$rc\" >{shell_path(self.temp / 'rc')}\n"
        )
        result = run_bash(script)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.temp / "rc").read_text(), "10")
        self.assertFalse(state.exists())
        self.assert_current_target(self.old)

    def test_reload_failure_rolls_back_to_previous_release_and_runtime_state(self) -> None:
        state = self.temp / "runtime-release"
        script = (
            "validate_ok() { return 0; }\n"
            "reload_with_injected_failure() { if [[ $1 == *release-candidate ]]; then printf candidate >\"$STATE\"; return 1; else printf previous >\"$STATE\"; return 0; fi; }\n"
            f"STATE={shell_path(state)}\n"
            f"phase5d_activate_release {shell_path(self.candidate)} {shell_path(self.current)} {shell_path(self.old)} validate_ok reload_with_injected_failure; rc=$?; printf '%s' \"$rc\" >{shell_path(self.temp / 'rc')}\n"
        )
        result = run_bash(script)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.temp / "rc").read_text(), "15", result.stderr)
        self.assertEqual(state.read_text(), "previous")
        self.assert_current_target(self.old)

    def test_rollback_failure_is_not_reported_as_success_and_keeps_basic_auth_absent(self) -> None:
        state = self.temp / "runtime-release"
        script = (
            "validate_ok() { return 0; }\n"
            "reload_fails_for_every_release() { printf failed >\"$STATE\"; return 1; }\n"
            f"STATE={shell_path(state)}\n"
            f"phase5d_activate_release {shell_path(self.candidate)} {shell_path(self.current)} {shell_path(self.old)} validate_ok reload_fails_for_every_release; rc=$?; printf '%s' \"$rc\" >{shell_path(self.temp / 'rc')}\n"
        )
        result = run_bash(script)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.temp / "rc").read_text(), "14")
        self.assertEqual(state.read_text(), "failed")
        self.assert_current_target(self.old)
        self.assertNotRegex((self.old / "staging-public-preview.conf").read_text(), r"(?m)^\s*auth_basic\s")

    def test_frontend_health_failure_rolls_back_without_recreating_database(self) -> None:
        state = self.temp / "runtime-release"
        script = (
            "validate_ok() { return 0; }\n"
            "frontend_health_injected_failure() { if [[ $1 == *release-candidate ]]; then printf frontend-unhealthy >\"$STATE\"; return 1; else printf previous-public >\"$STATE\"; return 0; fi; }\n"
            f"STATE={shell_path(state)}\n"
            f"phase5d_activate_release {shell_path(self.candidate)} {shell_path(self.current)} {shell_path(self.old)} validate_ok frontend_health_injected_failure; rc=$?; printf '%s' \"$rc\" >{shell_path(self.temp / 'rc')}\n"
        )
        result = run_bash(script)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual((self.temp / "rc").read_text(), "15")
        self.assertEqual(state.read_text(), "previous-public")
        self.assert_current_target(self.old)

    def test_database_identity_and_mount_mismatch_guard_fails_closed(self) -> None:
        good = run_bash("phase5d_database_guard db-old db-old mounts-a mounts-a")
        bad_id = run_bash("phase5d_database_guard db-old db-new mounts-a mounts-a")
        bad_mount = run_bash("phase5d_database_guard db-old db-old mounts-a mounts-b")
        self.assertEqual(good.returncode, 0)
        self.assertNotEqual(bad_id.returncode, 0)
        self.assertNotEqual(bad_mount.returncode, 0)
        self.assertIn('"${PUBLIC_COMPOSE[@]}" up -d --force-recreate --no-build --no-deps nginx', self.publisher)
        self.assertNotRegex(self.publisher, r"docker compose[^\n]*down\s+-v")
        self.assertNotRegex(self.publisher, r"docker compose[^\n]*volume\s+(rm|prune)")

    def test_deployment_lock_rejects_concurrent_owner_and_cleans_after_exit(self) -> None:
        lock = self.temp / "deployment.lock"
        ready = self.temp / "lock-ready"
        holder_script = (
            f"phase5d_acquire_lock {shell_path(lock)} || exit 1\n"
            f"printf ready >{shell_path(ready)}\nsleep 1\nphase5d_release_lock\n"
        )
        holder_env = os.environ.copy()
        if os.name == "nt":
            holder_env["PHASE5D_PYTHON"] = "python"
        holder = subprocess.Popen([BASH, "-c", f"source {shell_path(HELPER)}\n{holder_script}"], cwd=ROOT, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=holder_env)
        try:
            for _ in range(50):
                if ready.exists():
                    break
                if holder.poll() is not None:
                    break
                import time
                time.sleep(0.02)
            self.assertTrue(ready.exists(), "lock holder never acquired the filesystem lock")
            contender = run_bash(f"phase5d_acquire_lock {shell_path(lock)}")
            self.assertNotEqual(contender.returncode, 0)
            self.assertTrue((lock / "owner").is_file())
            self.assertEqual(holder.wait(timeout=5), 0)
            holder.communicate(timeout=1)
            self.assertFalse(lock.exists())
        finally:
            if holder.poll() is None:
                holder.terminate()
                holder.wait(timeout=5)

    def test_stale_lock_is_quarantined_but_never_deleted_when_owner_is_live(self) -> None:
        lock = self.temp / "stale.lock"
        lock.mkdir()
        (lock / "owner").write_text("99999999 nonlinux unknown\n", encoding="ascii")
        acquired = run_bash(f"phase5d_acquire_lock {shell_path(lock)}")
        self.assertEqual(acquired.returncode, 0, acquired.stderr)
        self.assertIn("Quarantined stale", acquired.stderr)
        self.assertTrue((lock / "owner").is_file())
        quarantined = list(self.temp.glob("stale.lock.stale-*"))
        self.assertEqual(len(quarantined), 1)
        self.assertTrue((quarantined[0] / "owner").is_file())
        released = run_bash(f"phase5d_release_lock")
        self.assertEqual(released.returncode, 0, released.stderr)

    def test_recovery_journal_is_durable_readable_and_recoverable_after_interruption(self) -> None:
        journal = self.temp / "active-transaction"
        write = run_bash(
            f"phase5d_write_recovery_state {shell_path(journal)} activation-started {shell_path(self.temp / 'snapshot')} {shell_path(self.old)} {shell_path(self.candidate)}"
        )
        self.assertEqual(write.returncode, 0, write.stderr)
        if os.name != "nt":
            self.assertEqual((journal.stat().st_mode & 0o777), 0o600)
        fields = run_bash(f"phase5d_read_recovery_state {shell_path(journal)}")
        self.assertEqual(fields.returncode, 0, fields.stderr)
        self.assertEqual(fields.stdout.splitlines(), ["3", "activation-started", str(self.temp / "snapshot").replace('\\', '/'), str(self.old).replace('\\', '/'), str(self.candidate).replace('\\', '/'), "none", "none"])
        rewrite = run_bash(
            f"phase5d_write_recovery_state {shell_path(journal)} rollback-started {shell_path(self.temp / 'snapshot')} {shell_path(self.old)} {shell_path(self.candidate)}"
        )
        self.assertEqual(rewrite.returncode, 0, rewrite.stderr)
        self.assertIn("phase=rollback-started", journal.read_text(encoding="utf-8"))
        clear = run_bash(f"phase5d_clear_recovery_state {shell_path(journal)}")
        self.assertEqual(clear.returncode, 0, clear.stderr)
        self.assertFalse(journal.exists())

    def test_recovery_only_mode_fails_closed_without_a_journal_before_candidate_checks(self) -> None:
        publisher = read("scripts/phase5d-root-publish-public-preview.sh")
        guard = 'if [[ ${PHASE5D_RECOVERY_ONLY:-NO} == YES && ! -e "$RECOVERY_STATE" ]]'
        recovery_only_success = "INTERRUPTED_TRANSACTION_RECOVERY_COMPLETED; no new release was activated."
        candidate_check = '[[ -s "$CANDIDATE/staging-public-preview.conf"'
        self.assertIn(guard, publisher)
        self.assertLess(publisher.index(guard), publisher.index("if [[ -e \"$RECOVERY_STATE\" ]]; then"))
        self.assertLess(publisher.index(recovery_only_success), publisher.index(candidate_check))
        self.assertIn("Recovery-only mode was requested, but no public transaction journal exists.", publisher)

    def test_isolated_runner_uses_one_https_snapshot_function_and_final_snapshot_after_cleanup(self) -> None:
        runner = read("scripts/phase5d-root-isolated-validation.sh")
        self.assertEqual(len(re.findall(r"(?m)^capture_live_https\(\)", runner)), 1)
        self.assertEqual(len(re.findall(r"(?m)^capture_live_state\(\)", runner)), 1)
        self.assertIn('capture_live_https "$WORK/live-https-before.txt"', runner)
        self.assertIn('capture_live_https "$WORK/live-https-after.txt"', runner)
        cleanup = runner.split("cleanup() {", 1)[1].split("\n}\n", 1)[0]
        self.assertLess(cleanup.index('docker compose -p "$PROJECT"'), cleanup.index('capture_live_state "$WORK/live-state-after.txt"'))
        self.assertIn("LIVE_HTTPS_RESPONSES_VALID_AND_UNCHANGED", cleanup)
        self.assertIn("LIVE_SERVICES_DB_MOUNTS_VOLUMES_FIREWALL_AND_PORTS_UNCHANGED", cleanup)

    def test_isolated_runner_checks_image_ports_mounts_auth_acme_and_preserves_live_files(self) -> None:
        runner = read("scripts/phase5d-root-isolated-validation.sh")
        self.assertIn('"$CANDIDATE_IMAGE_ID" == "$LIVE_IMAGE_ID"', runner)
        self.assertIn('entries[0].get("HostIp")!="127.0.0.1"', runner)
        self.assertIn('m.get("RW") is not False', runner)
        self.assertIn('required.issubset(destinations)', runner)
        self.assertIn('if [[ -n "$(auth_basic_active "$WORK/candidate-nginx-T.txt")" ]]', runner)
        self.assertIn('section=section.strip("\\n")', runner)
        self.assertIn('"$(cat "$ACME_BODY")" == "$CANARY"', runner)
        self.assertIn("CSRF_NOT_ASSERTED_BY_NGINX_METHOD_DENIAL", runner)
        self.assertIn('START_ATTEMPTED=1\ndocker compose -p "$PROJECT"', runner)
        self.assertIn('down --remove-orphans', runner)
        self.assertIn('pull_policy: never', runner)
        self.assertNotIn('rm -f -- "$ROOT/.phase5d-candidate', runner)

    def test_isolated_runner_distinguishes_auth_basic_off_from_active_directives(self) -> None:
        disabled = self.temp / "nginx-auth-off.txt"
        disabled.write_text("auth_basic off;\nauth_basic_user_file /etc/nginx/auth/staging.htpasswd;\n", encoding="utf-8")
        active = self.temp / "nginx-auth-on.txt"
        active.write_text('auth_basic "private";\nauth_basic_user_file /etc/nginx/auth/staging.htpasswd;\n', encoding="utf-8")
        result = run_isolated_runner_bash(
            f"[[ -z $(auth_basic_active {shell_path(disabled)}) ]] || exit 1; "
            f"[[ -n $(auth_basic_active {shell_path(active)}) ]] || exit 2"
        )
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_isolated_runner_successful_cleanup_is_scoped_to_unique_project(self) -> None:
        work = self.temp / "work-success"
        bundle = self.temp / "bundle-success"
        work.mkdir()
        bundle.mkdir()
        result = run_isolated_runner_bash(
            f"BUNDLE={shell_path(bundle)}; WORK={shell_path(work)}; COMPOSE={shell_path(work / 'compose.yaml')}; "
            "PROJECT=ravancheck-v-testabc; START_ATTEMPTED=1; BASELINE_READY=1; FAIL=0; "
            "printf 'state\\n' >\"$WORK/live-state-before.txt\"; printf 'https\\n' >\"$WORK/live-https-before.txt\"; "
            "capture_live_state() { cp \"$WORK/live-state-before.txt\" \"$1\"; }; "
            "capture_live_https() { cp \"$WORK/live-https-before.txt\" \"$1\"; }; "
            "docker() { printf '%s\\n' \"$*\" >>\"$WORK/docker-calls\"; [[ \"$*\" == *'ps -aq'* ]] && return 0; return 0; }; "
            "true; cleanup"
        )
        self.assertEqual(result.returncode, 0, result.stderr + result.stdout)
        self.assertIn("LIVE_HTTPS_RESPONSES_VALID_AND_UNCHANGED", result.stdout)
        calls = (work / "docker-calls").read_text(encoding="utf-8")
        self.assertIn("ravancheck-v-testabc", calls)
        self.assertIn("down --remove-orphans", calls)

    def test_isolated_runner_partial_start_failure_attempts_cleanup_and_preserves_diagnostics(self) -> None:
        work = self.temp / "work-start-fail"
        work.mkdir()
        result = run_isolated_runner_bash(
            f"BUNDLE={shell_path(self.temp)}; WORK={shell_path(work)}; COMPOSE={shell_path(work / 'compose.yaml')}; "
            "PROJECT=ravancheck-v-startfail; START_ATTEMPTED=1; BASELINE_READY=0; FAIL=0; "
            "docker() { printf '%s\\n' \"$*\" >>\"$WORK/docker-calls\"; return 0; }; "
            "false || cleanup"
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("VALIDATION_DIAGNOSTICS_PRESERVED=", result.stderr)
        calls = (work / "docker-calls").read_text(encoding="utf-8")
        self.assertIn("down --remove-orphans", calls)

    def test_isolated_runner_cleanup_failure_preserves_diagnostics(self) -> None:
        work = self.temp / "work-cleanup-fail"
        work.mkdir()
        result = run_isolated_runner_bash(
            f"BUNDLE={shell_path(self.temp)}; WORK={shell_path(work)}; COMPOSE={shell_path(work / 'compose.yaml')}; "
            "PROJECT=ravancheck-v-cleanfail; START_ATTEMPTED=1; BASELINE_READY=0; FAIL=0; "
            "docker() { case \"$*\" in *'down --remove-orphans'*) return 1;; *) return 0;; esac; }; "
            "true; cleanup"
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("ISOLATED_COMPOSE_CLEANUP_FAILED", result.stderr)
        self.assertIn("VALIDATION_DIAGNOSTICS_PRESERVED=", result.stderr)

    def test_isolated_runner_detects_changed_live_state_after_cleanup(self) -> None:
        work = self.temp / "work-state-change"
        work.mkdir()
        result = run_isolated_runner_bash(
            f"BUNDLE={shell_path(self.temp)}; WORK={shell_path(work)}; COMPOSE={shell_path(work / 'compose.yaml')}; "
            "PROJECT=ravancheck-v-statechange; START_ATTEMPTED=0; BASELINE_READY=1; FAIL=0; "
            "printf 'before\\n' >\"$WORK/live-state-before.txt\"; printf 'https\\n' >\"$WORK/live-https-before.txt\"; "
            "capture_live_state() { printf 'changed\\n' >\"$1\"; }; "
            "capture_live_https() { cp \"$WORK/live-https-before.txt\" \"$1\"; }; "
            "true; cleanup"
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("LIVE_STATE_CHANGED_AFTER_CLEANUP", result.stderr)
        self.assertIn("VALIDATION_DIAGNOSTICS_PRESERVED=", result.stderr)

    def test_timer_snapshot_restoration_preserves_active_enabled_runtime_and_masked_state(self) -> None:
        snapshot = self.temp / "timer-state"
        snapshot.mkdir()
        script = (
            "ACTIVE=inactive; UNIT=disabled;\n"
            "systemctl() { case $1 in show) printf '%s\\n' \"$ACTIVE\";; is-enabled) printf '%s\\n' \"$UNIT\";; disable) UNIT=disabled;; enable) if [[ $2 == --runtime ]]; then UNIT=enabled-runtime; else UNIT=enabled; fi;; start) ACTIVE=active;; stop) ACTIVE=inactive;; unmask) UNIT=disabled;; mask) if [[ $2 == --runtime ]]; then UNIT=masked-runtime; else UNIT=masked; fi;; *) return 1;; esac; }\n"
            f"phase5d_write_timer_snapshot {shell_path(snapshot)} active enabled-runtime\n"
            f"phase5d_restore_timer_state {shell_path(snapshot)} || exit 1\n"
            "[[ $ACTIVE == active && $UNIT == enabled-runtime ]] || exit 2\n"
            f"phase5d_write_timer_snapshot {shell_path(snapshot)} inactive masked-runtime\n"
            "ACTIVE=active; UNIT=enabled;\n"
            f"phase5d_restore_timer_state {shell_path(snapshot)} || exit 3\n"
            "[[ $ACTIVE == inactive && $UNIT == masked-runtime ]]"
        )
        result = run_bash(script)
        self.assertEqual(result.returncode, 0, result.stderr)

    def test_private_checker_handles_hup_and_keeps_forced_termination_recovery_marker(self) -> None:
        self.assertIn("trap 'exit 129' HUP", self.private_check)
        self.assertIn("phase5d_write_recovery_state", self.private_check)
        self.assertIn("phase5d_read_recovery_state", self.private_check)
        self.assertIn('"${TEST[@]}" down --remove-orphans', self.private_check)
        self.assertIn('phase5d_release_lock', self.private_check)
        self.assertIn('phase5d_verify_nginx_config "$TEST_CID"', self.private_check)
        self.assertIn("trap 'exit 129' HUP", self.private_check)

    def test_emergency_rollback_is_interactive_and_never_deletes_firewall_rules(self) -> None:
        self.assertIn("RESTORE_PRIVATE_BASIC_AUTH:-} == YES", self.emergency_rollback)
        self.assertIn('[[ -t 0 ]]', self.emergency_rollback)
        self.assertIn("RESTORE PUBLIC TO PRIVATE BASIC AUTH", self.emergency_rollback)
        self.assertIn("phase5d_verify_snapshot", self.emergency_rollback)
        self.assertIn('phase5d_acquire_lock "$LOCK_DIR"', self.emergency_rollback)
        self.assertIn("phase5d_restore_timer_state \"$BACKUP\"", self.emergency_rollback)
        self.assertIn("--network none", self.emergency_rollback)
        self.assertIn("phase5d_write_recovery_state \"$EMERGENCY_STATE\"", self.emergency_rollback)
        self.assertIn('up -d --force-recreate --no-build --no-deps nginx', self.emergency_rollback)
        self.assertIn("KEEP CURRENT CERTBOT ENABLE MASK STATE", self.emergency_rollback)
        self.assertIn('status" != 401', self.emergency_rollback)
        self.assertIn("WWW-Authenticate:", self.emergency_rollback)
        self.assertNotRegex(self.emergency_rollback, r"(?m)^\s*ufw\s+.*\b(delete|reset)\b")
        self.assertIn("EMERGENCY_PRIVATE_ROLLBACK_COMPLETED; existing firewall rules were preserved", self.emergency_rollback)

    def test_route_check_rejects_www_auth_and_checks_private_routes(self) -> None:
        self.assertIn("WWW-Authenticate", self.private_check)
        self.assertIn("staging\\.htpasswd", self.private_check)
        self.assertIn("/api/v1/dashboard/overview/", self.private_check)
        self.assertIn("/api/v1/clinic/overview/", self.private_check)
        self.assertIn("/media/private/phase5d-public-access-check", self.private_check)
        self.assertIn("X-Robots-Tag", self.private_check)


if __name__ == "__main__":
    unittest.main(verbosity=2)
