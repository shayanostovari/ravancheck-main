# Future analysis-engine boundary

The separate psychological analysis engine is explicitly deferred and was not inspected, connected, modified or replaced. No scoring rules, reverse scoring, thresholds, norms, diagnoses, interpretation, recommendations, synthetic results or clinical PDFs exist in this implementation.

Current assignment submissions retain owner/assignment provenance, immutable assessment and version IDs, stable question/option IDs, original zero-based positions, selected option IDs and submission time. Assignment completion and `analysis_unavailable` are separate states; the runner never receives a score or patient-facing report.

If the owner separately authorizes a future integration, first obtain the real engine contract and validate mappings against licensed/approved assessment versions. Preserve provenance and audit any reprocessing; do not silently reprocess historic responses or invent assumptions for missing values. Missing data remains missing, never zero. Access to answers/results remains object-scoped, and patient result access remains prohibited unless the authoritative product policy changes.
