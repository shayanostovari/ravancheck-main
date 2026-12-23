# Database architecture

The application is a modular Django monolith. PostgreSQL is the production target; SQLite remains the fast local test default and is not equivalent for locking/concurrency. A custom mobile-number user model was created before initial auth migrations.

| Domain | Entities and constraints |
|---|---|
| Accounts | Mobile user, OTP challenge, session/auth state; canonical unique Iranian mobile; hashed credentials/challenges |
| CMS | Site/brand configuration, navigation, home sections/items, public pages/forms, blog taxonomy/articles, legal content, SEO and dashboard editorial records |
| Assessments | Category, assessment identity, immutable version, question, option, private source/import history; stable IDs and original source positions |
| Patients | Owner-scoped patient and private document metadata/storage references |
| Assignments | Owner/patient/exact assessment version, hashed one-time access token, expiry/revocation/completion; unique structured submission and response records |
| Subscriptions | Dynamic plan; individual subscription snapshot; payment transaction with status, provider reference and one-time quote fingerprint |
| Clinics | Separate manager, capacity-limited memberships and owner-managed clinic subscription model |
| Support | Categories, owner-scoped tickets/messages and protected attachments |

Database and model checks enforce exact subscription target, plan-kind compatibility, clinic membership uniqueness/capacity, assessment source identity/version constraints, assignment token uniqueness and unique nonempty payment references/quote fingerprints. Private records are not deleted by ordinary UI. Response rows preserve immutable version/question/option IDs and original order; they store no scores.

All migrations were applied against an isolated disposable PostgreSQL 18 cluster and test database. PostgreSQL threaded tests cover concurrent submission, same-quote checkout and duplicate assessment import; the full PostgreSQL suite passed. SQLite `makemigrations --check --dry-run` is clean. These local synthetic checks do not verify the eventual hosted database configuration or production load profile.
