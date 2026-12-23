# Data preservation report

**Date:** 2026-12-18. The active local SQLite database was copied before code changes to the private path `backend/.local-private-backups/phase3-prechange-20261218.sqlite3`.

| Check | Result |
|---|---|
| Active database integrity | `ok` |
| Backup integrity | `ok` |
| SQLite tables | 53 in both files |
| Per-table row counts | Identical before/after implementation |
| Active and backup size | 1,511,424 bytes each |
| Backup SHA-256 | `4fb9cfc1e6e0c46cb970c66e2913acbf78f6f641391b2ac03f1976d099aa5b4b` |
| Aggregate active model counts | Users 8; patients 1; assignments 1; submissions 1; assessments 14; versions 14; questions 513; options 2,094; import records 13; clinics 1; clinic memberships 4; subscriptions 2 |
| Migration files | No new migration; `makemigrations --check --dry-run` reports no changes |
| Assessment source files | 13 JSON files; 13/13 SHA-256 values exactly match import records |
| Media files | 8 PNG files currently exist under the media root, including public assessment-category assets; none is referenced by a stored FileField. File contents were not opened, copied or changed. SQLite backups do not include media files. |
| Source assessment content | No import, edit or publication was performed |

The backup is a local recovery artifact and contains private application data. It is intentionally excluded from reports and frontend assets; retain its existing private storage location. Any recovery drill must account for media separately from SQLite; all eight files were left untouched. The post-test inventory included one more public category PNG than the earlier seven-file count; its origin was not established, so it was preserved. No patient information, media path or assessment source JSON is reproduced here.
