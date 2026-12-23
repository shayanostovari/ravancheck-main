# Remaining limitations

- The workspace lacks `PHASE_3_SPEC.md`; the owner-provided pasted specification was used as the scope source.
- The separate analysis engine is intentionally not connected or inspected. Result pages contain real completion metadata and submitted answers only; scores, interpretation, diagnosis and recommendations are unavailable.
- PDF generation/download is not implemented and remains denied.
- All historical comparisons are marked incompatible because current records do not carry approved compatibility evidence or analyzed values.
- Clinic managers retain summary/list access only. Reports, answers, comparison, documents, patient contact, PDF and write capabilities remain denied.
- Answer review is restricted to an active entitlement; metadata may remain visible during the existing historical grace window.
- Owner decision remains necessary before broadening historical access for raw answers or documents; this phase keeps answers active-only and does not grant clinic sensitive capabilities by default.
- Future PDF work must require a persisted authorized analysis, recheck owner/role/entitlement at download time, use a report snapshot linked to the submission/version, apply the psychologist's stored logo only under approved policy, and return a private no-store attachment with safe content headers. No PDF is generated now.
- Browser/manual acceptance and a live host PostgreSQL run remain outstanding. Automated tests and local SQLite preservation checks are not production acceptance.
- Eight PNG files are present under media, including public assessment-category assets; their content was not opened or changed. The SQLite backup does not contain media, so a restore process needs a separate media backup plan.
- No Phase 4 work, live SMS/payment, deployment or publication was performed.
