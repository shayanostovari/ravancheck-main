# RavanCheck — Phase 5 Master Specification
# Infrastructure, PostgreSQL, Security and Real Staging Deployment

## Mission

Prepare and deploy the existing RavanCheck application to its newly purchased Liara VPS as a secure, private, resource-efficient staging environment.

This is an implementation and deployment phase, not merely a planning or documentation phase.

Communicate with the project owner exclusively in Persian.

Save this complete specification as PHASE_5_SPEC.md in the project root.

## 1. Existing project

Project directory:
D:\RavanCheck

The existing application contains:

- Django and Django REST Framework backend
- React and TanStack Start SSR frontend
- Persian RTL design
- Django Admin
- Dynamic website content
- Psychologist dashboard
- Clinic manager dashboard
- Authentication and user management
- Patient management
- Assessment assignment and submission
- Subscription and entitlement infrastructure
- Assessment bank management
- JSON legacy and v2 assessment import
- Public and private media management
- Protected assessment versions
- Automated backend and frontend tests

Phases 1 through 4 have been completed at the implementation level.

Read the previous specifications, AGENTS.md,
current project documentation, Phase 4 reports,
existing deployment configuration and actual source
code before making changes.

Do not assume that documentation alone proves that
a feature works.

Preserve all working functionality and existing designs.

## 2. Purchased VPS

Provider: Liara Cloud VPS
Server name: ravancheck
Operating system: Ubuntu 24.04 LTS
IP address: 62.60.191.124
SSH port: 38222
Initial SSH user: root

Available resources:

- CPU: 1 vCPU
- RAM: approximately 1.9 GiB
- Swap: 2 GiB, already configured
- Root filesystem: approximately 17.5 GiB
- Available disk space: approximately 13 GiB

SSH key exists locally at:

%USERPROFILE%\.ssh\ravancheck_ed25519

The existing SSH key is passphrase-protected.

The project owner has already successfully connected
to the server using this key.

Do not request, print, copy, upload, read into the
conversation or log the private key contents or its
passphrase.

Use an authorized local SSH agent or owner-assisted
interactive authentication when required.

Verify the SSH host identity through a trusted
provider console before continuing.
Do not disable host key verification.

If Codex cannot access the remote server due to
sandbox or network restrictions, prepare the required
scripts and provide precise commands for the owner.
Do not claim remote execution succeeded when it did not.

## 3. Mandatory scope boundaries

Do NOT:

- Implement or connect the psychological analysis engine
- Implement clinical scoring or interpretation
- Fabricate psychological reports
- Activate unapproved clinical assessments
- Connect real payment gateways
- Connect real SMS providers
- Replace the existing frontend design
- Rewrite the existing architecture unnecessarily
- Delete or reset existing databases
- Remove existing users or assessment data
- Upload production secrets to Git
- Expose PostgreSQL to the public internet
- Publish private media through public media paths
- Enable public registration on staging
- Launch a publicly accessible clinical service

The deployed application must remain a private
staging environment until explicitly approved.

## 4. Initial infrastructure audit

Before modifying the VPS, verify:

- Operating system and architecture
- CPU and RAM
- Existing swap
- Disk space and mounted volumes
- Existing listening ports
- SSH configuration
- Firewall configuration
- Existing services
- Network access to required package repositories
- Docker and Compose availability
- System update status

Preserve the existing LVM configuration and swap.

Do not repartition disks or resize filesystems
without explicit owner approval.

Document the baseline infrastructure.

## 5. Secure server preparation

Prepare the VPS using appropriate production-oriented
Linux security practices.

Implement:

- Security updates
- A dedicated non-root deployment user
- SSH public-key authentication
- Least-privilege access
- Appropriate sudo configuration
- Firewall configuration
- SSH brute-force protections where appropriate
- System time synchronization
- Basic logging and log rotation

Preserve SSH port 38222.

Do not disable the currently working SSH access or
root login until the replacement login has been
verified from a separate session and recovery access
is confirmed.

Account for Docker's interaction with firewall rules.
Do not expose internal container ports.

Do not disable security controls merely to make
deployment easier.

## 6. Docker architecture

Inspect the existing application and implement
a reproducible Docker Compose deployment.

Required services:

- Reverse proxy (Nginx)
- Django application server
- TanStack Start SSR server
- PostgreSQL

Use the application's existing compatible WSGI or
ASGI deployment architecture.

Do not use the Django development server or Vite
development server as production-like services.

Use compatible and maintained runtime versions,
pinned dependency versions and reproducible builds.

Preserve the existing package lockfiles.

Create or update:

- Backend Dockerfile
- Frontend Dockerfile
- Docker Compose staging configuration
- Environment variable templates
- Nginx configuration
- Docker ignore files
- Persistent volume definitions
- Service health checks

Use multi-stage builds where appropriate.

Do not add Redis, Kubernetes, additional databases,
monitoring stacks or other infrastructure unless a
demonstrated project requirement justifies them.

## 7. Low-resource deployment

The current VPS has only 1 vCPU and 2 GB RAM.

Resource efficiency is mandatory.

- Avoid concurrent heavy builds on the VPS.
- Prefer building Linux-compatible deployment images
  outside the VPS whenever practical.
- Verify that the frontend SSR runtime works on Linux
  and is not dependent on a Windows-specific setup.
- Minimize unnecessary image layers and dependencies.
- Configure conservative application worker counts.
- Configure reasonable PostgreSQL connection limits.
- Monitor RAM, CPU, swap, disk and container usage.
- Preserve sufficient disk space for operation,
  updates and rollback.

Do not assume the VPS has adequate production capacity.

If the available resources are insufficient, stop
before causing resource exhaustion and report measured
requirements and recommended upgrade options.

Do not purchase or upgrade VPS resources without
owner approval.

## 8. PostgreSQL migration

The existing development database uses SQLite.

Implement and verify a supported PostgreSQL staging
configuration.

Requirements:

- Select a supported PostgreSQL major version.
- Use persistent database storage.
- Generate strong unique database credentials.
- Keep PostgreSQL on a private container network.
- Run all Django migrations.
- Verify database constraints and indexes.
- Run the full PostgreSQL-specific test suite.
- Verify concurrent submissions and transactions.

Before transferring existing data:

- Back up the local SQLite database.
- Inventory existing records and media.
- Identify sensitive or real patient information.
- Prepare an explicit staging data transfer plan.
- Exclude real patient records, authentication secrets
  and unnecessary sensitive data from staging.
- Preserve assessment source files and version history.
- Verify data integrity using record counts and hashes.

Prefer a fresh staging database containing the
authorized assessment bank, site configuration and
synthetic test data.

Do not blindly transfer the entire development database.

Do not delete or modify the original SQLite database.

## 9. Secure environment configuration

Separate local, staging and future production
configuration.

Implement:

- Unique environment-specific SECRET_KEY
- DEBUG=False on staging
- Correct ALLOWED_HOSTS
- Appropriate CSRF configuration
- Secure session and cookie settings for HTTPS
- Explicit trusted proxy configuration
- Protected environment files
- Restricted database credentials
- Secret-safe application logging

Never commit environment secrets to Git.

Disable:

- Frontend mock mode
- Preview accounts and preview data
- Debug endpoints
- Public development OTP endpoints
- Test payment endpoints on externally accessible routes

Use a documented, private, staging-only method
for testing authentication without real SMS.

## 10. Private staging deployment

Initially deploy the application behind an SSH tunnel
or another verified private access mechanism.

Keep the staging HTTP listener bound to loopback
unless proper external access controls are configured.

Do not publish an unrestricted application on the
server IP merely to demonstrate that deployment works.

Provide the owner with a tested SSH tunnel command
for reviewing the application from Windows.

Prepare future DNS and HTTPS configuration, but do
not invent a domain name or change DNS records
without owner authorization.

If the owner provides a staging subdomain, configure:

- Valid TLS certificate
- HTTPS redirects
- Independent staging access protection
- Noindex headers and robots directives

Public registration and real clinical processing
must remain disabled.

## 11. Media and storage

Separate:

- Public website images
- Assessment covers
- Private assessment question and option images
- Private patient documents
- Static application assets

Requirements:

- Persistent media volumes
- No public directory listing
- Authorization checks for protected files
- Correct MIME and security headers
- Upload size limitations
- Image and document validation
- Protection against executable uploads
- No public access to private storage

Review malware-scanning requirements.

Do not falsely claim that malware scanning exists
unless it is implemented and tested.

Document remaining upload security requirements
before accepting real user data.

## 12. Frontend and SSR deployment

Preserve the current visual design and Persian RTL
interface.

Verify:

- Real Django API connectivity
- TanStack Start SSR
- Public-page HTML rendering
- Dynamic metadata
- Canonical URLs
- Sitemap generation
- Robots directives
- Static asset delivery
- Dynamic site content
- Assessment catalog data
- Loading and error states
- Authentication and session persistence

Prevent search engine indexing of staging,
dashboards, administrative routes and patient links.

Do not cache personalized responses or patient data.

Ensure that sensitive tokens and answers are not
included in analytics, proxy logs, error reports
or public SSR output.

## 13. Backup and recovery

Implement documented backup and restore workflows for:

- PostgreSQL
- Public media
- Private media
- Deployment configuration
- Assessment bank data

Create backup scripts with configurable scheduling
and retention.

Keep backups encrypted and access-restricted.

Prepare off-server backup support.

Do not send data to any external backup provider
without owner approval.

Test restore using an isolated database and storage
location.

Do not overwrite the active database during a
restore test.

Report which backup protections are fully operational
and which depend on additional infrastructure.

## 14. End-to-end acceptance testing

Execute the existing regression test suites.

Additionally verify the real staging deployment:

- Reverse proxy health
- Django health endpoint
- PostgreSQL connectivity
- Frontend SSR
- Admin authentication
- Psychologist authentication
- Clinic manager authentication
- Tenant isolation
- Subscription restrictions
- Patient creation with synthetic information
- Assessment assignment using the approved
  nonclinical test fixture
- Assessment link completion
- Duplicate submission prevention
- Expiration handling
- JSON import in Django Admin
- Category and assessment metadata management
- Public assessment cover delivery
- Private file authorization
- Error handling and service restart

Preserve the assessment analysis engine exclusion.

Do not fabricate test results.

Clearly distinguish:

- Verified through automated tests
- Verified through real browser or HTTP tests
- Implemented but unverified
- Blocked
- Out of scope

## 15. Deployment and maintenance workflow

Implement a repeatable workflow for:

- First deployment
- Application updates
- Database migrations
- Backup before updates
- Docker image updates
- Service restarts
- Health verification
- Rollback
- Log inspection

Use the existing Git repository where available.

Prepare a private remote repository workflow,
but do not publish code externally without approval.

Do not commit secrets, databases, private media,
clinical source materials or generated backups.

Use reversible deployment procedures.

Avoid risky destructive Docker cleanup commands.

## 16. Required documentation

Create:

docs/phase-5/

Include at least:

1. PHASE_5_FINAL_REPORT.md
2. VPS_INFRASTRUCTURE_REPORT.md
3. DEPLOYMENT_ARCHITECTURE.md
4. DEPLOYMENT_RUNBOOK_FA.md
5. POSTGRESQL_MIGRATION_REPORT.md
6. SECURITY_HARDENING_REPORT.md
7. BACKUP_AND_RESTORE_GUIDE_FA.md
8. RESOURCE_USAGE_REPORT.md
9. PHASE_5_TEST_RESULTS.md
10. MANUAL_ACCEPTANCE_CHECKLIST_FA.md
11. DNS_AND_SSL_GUIDE_FA.md
12. REMAINING_LIMITATIONS.md

Update the existing project checkpoints,
known issues and implementation progress.

Documentation must contain actual results,
not aspirational claims.

Never include credentials or private keys.

## 17. Definition of done

Phase 5 is complete only to the extent that the
following have been implemented and verified:

- Secure VPS access
- Reproducible Docker deployment
- Functional PostgreSQL database
- Real frontend and backend integration
- Private staging access
- Persistent storage
- Backup and restore workflow
- Regression testing
- Resource usage verification
- Deployment and rollback documentation

If an external dependency, permission,
domain, backup destination or resource limitation
prevents completion, document the blocker and
continue with other safe independent tasks.

Do not repeatedly attempt blocked actions.

Do not mark unverified deployment features as
successfully deployed.

Complete as much of the authorized implementation
and private staging deployment as possible.

Communicate all progress, questions, warnings and
final reports to the owner in Persian.

## Owner-approved exception — private staging only

The project owner explicitly authorized a limited exception to independent Liara verification for the private staging deployment. For this deployment only, trust the already pinned ED25519 host fingerprint `SHA256:++zQDjqLut0gjB7/goz1yDWMNLVsXeX4qEnLRmXNFyY` in local `known_hosts`.

All SSH and SCP connections must retain `StrictHostKeyChecking=yes`, use that existing pin, and set `ForwardAgent=no`. If the host key is absent or differs, stop without accepting or replacing it. This exception does not authorize connecting to an unexpected key.

Independent verification through Liara is deferred, not completed. It remains mandatory before production launch, public access, DNS/TLS publication, transfer of confidential assessment materials, real patient data, or production secrets.

The private staging deployment may transfer only the verified application images and necessary deployment files. Use synthetic data only. Keep Nginx bound to loopback and access the staging environment through the SSH tunnel. Public registration, clinical assessment execution, analysis, SMS, and payment remain disabled.
