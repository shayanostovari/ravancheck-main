# VPS Infrastructure Report

## Host identity and authorization

The owner explicitly authorized a limited exception to independent Liara verification for this private staging deployment. SSH used the pre-existing ED25519 `known_hosts` pin `SHA256:++zQDjqLut0gjB7/goz1yDWMNLVsXeX4qEnLRmXNFyY`, with `StrictHostKeyChecking=yes` and `ForwardAgent=no`. No unexpected host key was accepted. Liara support has not independently confirmed the fingerprint; that verification is deferred, not completed, and remains mandatory before production launch, public access, DNS/TLS publication, or transfer of sensitive materials.

## Live host audit

| Item | Observed |
|---|---|
| OS / architecture | Ubuntu 24.04 / x86_64 |
| CPU | 1 vCPU |
| Memory / swap | 1.9 GiB RAM / 2.0 GiB swap |
| Root filesystem | 18 GiB total; 13 GiB free before install; 11 GiB free after deployment |
| SSH | `root` retained on port 38222; separate `ravancheck-deploy` key login succeeded |
| Docker | Engine 29.1.3; Compose 2.40.3 |
| Firewall | UFW active; inbound allow rule only for TCP 38222 (IPv4/IPv6) |
| Security services | Docker and Fail2ban active; automatic security update timer enabled |
| Existing listeners before setup | SSH 38222 and local resolver only; no application service or container was present |

The deployment script did not edit SSH configuration or remove root recovery access. The deployment user belongs to the Docker group; this is effectively root-level access and must remain restricted to the owner/operator.

## Deployment and reachability

Prepared application images were loaded; no VPS build was performed. PostgreSQL uses a fresh persistent volume. All four services—PostgreSQL, Django/Gunicorn, TanStack SSR, and Nginx—reached healthy. API health and SSR were verified through Nginx, and the Persian homepage was opened in a browser over SSH forwarding.

Compose specifies a loopback-only host mapping for Nginx, while PostgreSQL/backend/frontend have no host port bindings. On this VPS's Docker internal-only bridge, the Nginx host mapping did not produce an effective host listener. The host can reach the Nginx container at its bridge IP, and the verified SSH tunnel targets that current IP (`172.18.0.5`). UFW allows SSH only; the staging site is not publicly reachable through an app port. The runbook queries the current container IP for future tunnels because Docker may assign a different address after recreation.

## Data and secret handling

The transferred bundle was SHA-256 verified before extraction and scanned; it contained no patient data, assessment-source materials, private keys, production secrets, or database files. Random staging-only secrets were generated on the VPS and kept in a mode-0700 directory. No active SQLite file or patient data was mounted. The fresh PostgreSQL volume contains only its schema and migration state.

## Phase 5C update — 2026-12-19

Three synthetic authentication accounts and one clinic were added after a verified encrypted database backup. No patient or assessment record was added. The DB-only backup was restored in a disposable local PostgreSQL container. Current service health and resource samples are recorded in [the Phase 5C report](PHASE_5C_REPORT.md). No DNS/TLS/public ingress, analysis, SMS, or payment configuration was added. Approved public site content is absent from the source database and was not imported.
