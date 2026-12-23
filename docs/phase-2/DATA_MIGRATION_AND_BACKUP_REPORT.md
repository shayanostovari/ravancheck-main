# Backup, Migration, and Data Preservation Report

## Backup

Before changes, the SQLite database was copied using SQLite's backup API to private path `backend/.local-private-backups/phase2-prechange-20261218-013615.sqlite3`. `PRAGMA integrity_check` returned `ok`; size was 1,499,136 bytes and SHA-256 was `395afc883fd13f591830c3520dbc5cc82ac312e3e27fa2c44f20cf69c7540808`. The directory is ignored by Git. No row-level data is included in this report.

## Database changes

Five additive migrations (`content.0007`, `content.0008`, `assessments.0008`, `content.0009`, `content.0010`) are applied to the local SQLite database. They add site business hours/support phone, article cover alt, assessment category image/alt/approved icon, the public media library and protected navigation parent links. Existing records use compatible defaults. Integrity checks before/after returned `ok`; assessment counts remained unchanged (14 assessments/versions, 513 questions, 2,094 options and 13 import records). The backup predates these migrations. `makemigrations --check --dry-run` reports no model changes.

## Assessment source data

SHA-256 hashes of 13 source JSON files match all 13 corresponding `ImportRecord` hashes. No source file was edited or moved. Read-only aggregate counts are 14 assessments/versions, 513 questions, and 2,094 options: 13 source assessments (510 questions/2,088 options) plus one previously existing synthetic technical acceptance assessment (3/6). These counts align with prior records. Newly imported legacy questions/options receive stable source IDs from assessment code and zero-based source position; this changes only future imports, not existing rows or files.

## Limits

The backup covers only SQLite, not private media. No PostgreSQL backup or restore exercise is claimed. Final tests used an isolated test database; test fixtures were not inserted into the owner database.
