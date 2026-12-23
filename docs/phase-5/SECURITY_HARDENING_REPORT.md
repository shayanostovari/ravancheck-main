# Security Hardening Report

## Implemented in workspace

- `config.settings.staging` requires a non-default secret key and PostgreSQL URL; `DEBUG=False`.
- Public registration and clinical assessment execution are disabled (`BLOCK_CLINICAL_ASSESSMENT_EXECUTION=True`). The auth context reports registration disabled; all registration request, verify and completion API paths return 404 when the flag is off. A separate staging-only gate permits only the explicitly marked `synthetic-acceptance-*` fixture for private technical acceptance; ordinary and clinically flagged versions remain unassignable. The end-to-end synthetic runner roundtrip passed in an isolated test database.
- Staging settings reject any SMS/payment provider other than `unavailable`.
- Credentials are provided through Docker secret files. The generator refuses to replace existing secrets and writes them with restrictive permissions.
- PostgreSQL, backend and frontend have no host port bindings. Compose declares the Nginx mapping on loopback; Docker did not realize an effective host listener on the internal-only bridge. Access was verified through an SSH tunnel to Nginx's current internal container IP. UFW allows SSH 38222 only.
- Nginx does not serve private media, disables directory listing, limits uploads, suppresses URL/query details in access logs, and adds noindex, no-store and defensive response headers.
- Runner API and assessment-link routes suppress Nginx error logging to avoid writing bearer paths; Django's existing credential-path redaction remains enabled.
- Static and media storage are separated into named volumes. Application containers use non-root users.

## Verified on the VPS

- Docker Engine/Compose, UFW, Fail2ban and the automatic security update timer are installed and active. UFW's only inbound allow rule is SSH TCP 38222. Existing root SSH and port settings were preserved; no SSH configuration was edited.
- A separate `ravancheck-deploy` key login succeeded. Its Docker group membership is effectively root-equivalent and must remain restricted to the owner/operator.
- Owner-authorized private staging used only the already pinned ED25519 fingerprint, with `StrictHostKeyChecking=yes` and `ForwardAgent=no`. Independent Liara verification is deferred, not completed, and remains mandatory before production, public ingress or sensitive-data transfer.
- No TLS certificate exists. Access is through an encrypted SSH tunnel to an HTTP loopback endpoint. Cookies use HTTP-compatible staging flags; public HTTPS requires separate reviewed secure-cookie/HSTS configuration.

## Remaining controls

Uploads have format/size validation in the application and Nginx request-size limiting, but malware scanning is not implemented. Do not place real patient documents in staging until a reviewed scanning and retention control is added. Phase 5C configured and verified an age-encrypted, database-only backup and isolated restore before creating three synthetic accounts; the private age identity stays local. Media are not included in this backup, and the archive is stored on the VPS plus its local ciphertext copy, not an independent off-site repository. Do not add real user, patient, or assessment data until retention, media backup, and off-site recovery requirements are reviewed.
