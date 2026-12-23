# Clinic access control matrix

The Django clinic overview remains authoritative. Current manager capabilities deliberately deny sensitive clinical data; UI route guards mirror that policy and backend clinic endpoints return non-sensitive summaries only.

| Capability / data | Django capability | Clinic UI/API in this phase |
|---|---|---|
| List psychologists, patients, assignments, result summaries | `canViewPsychologists`, `canViewPatients`, `canViewAssignments`, `canViewResults` | Scoped summary/list only |
| Patient contact details | `canViewPatientContact: false` | Hidden and not exposed |
| Full reports and raw answers | `canViewReports: false`, `canViewAnswers: false` | Denied; report route requires `canViewReports` |
| PDF export | `canDownloadPdf: false` | Not offered |
| Patient documents | `canViewDocuments: false`, `canDownloadDocuments: false` | Denied |
| Cross-result comparison | `canCompareResults: false` | Denied |
| Clinic subscription/support | Django-provided capabilities | Existing limited views |
| Manager's own profile and password | Account self-service APIs | Allowed for self only; verified mobile is immutable through this form, manager licence field hidden |
| Branding, billing, membership writes | Not granted to clinic manager | Denied/default unavailable |

No clinic role gains access through dashboard result APIs: those APIs require the psychologist role and object ownership. A clinic cannot use another role's result UUID or direct URL to bypass Django checks.

## Evidence

Backend clinic capability tests assert false values for reports and patient contact. Clinic result API tests assert `canViewReport: false`. Frontend direct report route is capability-gated. Django and Vitest suites pass. A live browser role-switch acceptance remains outstanding.
