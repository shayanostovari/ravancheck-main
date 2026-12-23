# Security regression report

## Verified controls

- Result list/detail/answers require a psychologist, `canViewResults`, and owner-scoped assignments.
- Answers must belong to the exact immutable version assigned and submitted. Foreign assignment and patient requests are not disclosed.
- Active subscription is required for raw answers and answer images. Historical grace keeps only permitted result metadata; it does not reveal responses.
- Option images are served only for options selected in that submission. Image responses are private, no-store, no-referrer and `nosniff`.
- Comparison requires `canCompareResults` and `canViewResults`; the patient must belong to the requesting psychologist. Missing scientific compatibility is represented as non-comparable with no numeric values.
- Clinic reports, answers, comparisons, documents, patient contacts and PDF remain denied by explicit Django capabilities.
- No schema migration, source assessment import, external service connection, production credential or publication was used.

## Automated evidence

The complete Django suite passed 151 tests (4 skipped). Targeted assignment/organization tests cover ownership, active/expired/grace/renewed access, immutable version matching, protected images and incompatible comparison history. The frontend suite passed 267 tests in 18 files. See `PHASE_3_TEST_RESULTS.md`.

## Limits

No live browser or PostgreSQL acceptance is claimed. Automatic tests do not replace operational review of account roles and subscription policy before enabling any new clinic capability.
