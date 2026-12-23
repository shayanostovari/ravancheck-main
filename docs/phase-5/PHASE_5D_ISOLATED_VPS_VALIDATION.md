# Phase 5D isolated VPS validation procedure

This procedure validates the candidate configuration only. It does not run the public publisher, open firewall ports, change the live Nginx service, or alter the database and persistent volumes. Do not continue if a durable transaction journal is present.

## 1. Enter an authorized root shell

The deployment user has no passwordless sudo. Use the owner's authorized root access method and then run:

```bash
cd /opt/ravancheck-staging
test "$(id -u)" -eq 0
test ! -e /var/lib/ravancheck-phase5d/active-transaction
test ! -e /opt/ravancheck-staging/.phase5d-emergency-private-recovery
```

If either journal exists, stop. For a public transaction journal only, after confirming the pinned host identity and owner approval, the root operator may run the publisher in recovery-only mode. It restores and verifies the journaled previous public release, then exits before checking or activating a new candidate. It refuses recovery-only mode if no public transaction journal exists:

```bash
INDEPENDENT_HOST_IDENTITY_CONFIRMED=YES PUBLIC_PREVIEW_APPROVED=YES PHASE5D_RECOVERY_ONLY=YES bash scripts/phase5d-root-publish-public-preview.sh
```

If the emergency-private journal exists, do not use that command. Stop and follow the explicitly approved emergency rollback procedure. Do not remove any journal or stale-lock archive by hand.

## 2. Validate the delivered source and Compose models

```bash
cd /opt/ravancheck-staging
bash -n scripts/lib/phase5d-public-transaction.sh
bash -n scripts/phase5d-root-publish-public-preview.sh
bash -n scripts/phase5d-root-rollback-public-preview.sh
bash -n scripts/phase5d-root-private-preview-check.sh
python3 scripts/tests/test_public_rollback_policy.py
docker compose --project-name ravancheck-staging --project-directory /opt/ravancheck-staging --env-file /opt/ravancheck-staging/.env.staging -f /opt/ravancheck-staging/compose.staging.yaml config --quiet
docker compose --project-name ravancheck-staging --project-directory /opt/ravancheck-staging --env-file /opt/ravancheck-staging/.env.staging -f /opt/ravancheck-staging/compose.staging.yaml -f /opt/ravancheck-staging/compose.public-preview.yaml config --quiet
docker compose -p ravancheck-phase5d-private-check -f /opt/ravancheck-staging/.phase5d-candidate/compose.public-preview-private-test.yaml config --quiet
```

These commands include local failure-injection tests and Compose parsing. The tests do not restart or recreate Docker services.

## 3. Run the isolated candidate test

The owner PowerShell block transfers the runner and two text inputs into a unique temporary directory, verifies their SHA256 values, runs `bash -n`, then invokes the runner at that exact path. The runner uses a unique lowercase Compose project, mounts its own Nginx candidate config, certificate and static files read-only, and binds only loopback test ports. It does not use or overwrite existing release/candidate files. It compares effective Nginx configuration and image identity, checks active Basic Auth while treating `auth_basic off` and an unused htpasswd mount separately, tests HTTPS pages/private APIs and checks the isolated ACME body and HTTP redirect independently.

Before and after candidate cleanup, the same functions capture valid HTTPS results for identical routes and capture service IDs/health, normalized database mounts, project volumes, Nginx ports and UFW rules. On startup or cleanup failure, it runs Compose cleanup only for the unique test project and retains the unique temporary directory/logs if cleanup or any assertion fails. It never invokes the public publisher or changes live configuration.

The command must finish with `CANDIDATE_ROUTE_TLS_AUTH_AND_MOUNT_CHECKS_PASSED`, `LIVE_SERVICES_DB_MOUNTS_VOLUMES_FIREWALL_AND_PORTS_UNCHANGED`, `LIVE_HTTPS_RESPONSES_VALID_AND_UNCHANGED`, and `UNIQUE_VALIDATION_DIRECTORY_CLEANED`. On failure, keep the reported diagnostics directory for inspection; do not remove any existing snapshot or candidate file.

The runner prints its unique Compose project name and confirms that the project has no remaining container after cleanup. If cleanup fails, use only the exact diagnostics path and project name printed by that run; do not guess a path or remove other candidate files.

Do not run `phase5d-root-publish-public-preview.sh` as part of this isolated validation. The force-recreation and public rollback path changes the live Nginx container and needs a separate owner-approved maintenance operation after this stage passes.

## Backup retention

Release and rollback snapshots are retained indefinitely by the scripts. No automatic pruning is configured. Keep existing snapshots and quarantined stale-lock records. Any later manual archival or deletion must be owner-approved, follow successful checksum verification, and preserve a separately protected recovery copy. Do not remove the last known-good public release or an unresolved recovery journal.

## Completed isolated validation — owner-reported VPS execution

The owner reports the isolated runner completed successfully with `PHASE5D_ISOLATED_VALIDATION_PASSED`.

- Local regression tests: 37/37 passed.
- Candidate HTTPS route checks: 17/17 passed. Candidate Nginx image and effective configuration were verified; ports were loopback-only and required mounts read-only.
- No active Basic Auth was found. The ACME HTTP challenge body and HTTP-to-HTTPS redirect passed.
- Existing live service IDs/health, database identity and normalized mounts, project volumes, firewall rules and public HTTPS responses were unchanged.
- The unique isolated candidate project was cleaned up.

This verifies the isolated candidate configuration and listed route checks only. The candidate was not deployed. These results do not complete full browser/application security acceptance, authenticated session workflows or Django CSRF runtime verification. The live configuration remains the pre-existing public configuration observed during the test; candidate/local configuration remains a separately validated artifact.
