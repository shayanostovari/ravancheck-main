# Psychologist dashboard — Phase 2

Routes: /dashboard/assessments, /dashboard/assessments/$id, /dashboard/patients, /dashboard/patients/$id, /dashboard/assignments/new, /dashboard/assignments.

Integration point: `WorkspaceApi` in src/types/workspace.ts (categories, assessments, patients, patient fields, create/update patient, assignments, create assignment, documents, upload with progress). Errors use `WorkspaceApiError` kinds (unavailable, denied, notFound, duplicate, validation; fieldErrors map onto form fields). Production uses `unconnectedWorkspaceApi` until the owner implements the Django adapter. Capabilities canRegisterPatient, canEditPatient, canUploadDocuments were added to the overview DTO.

Preview: src/mocks/workspace.ts keeps synthetic, linked data in tab memory only (lost on refresh). Example links use example.invalid. Uploaded files are never stored; only metadata is shown, and view/download explain that no real file exists.

Not in this phase: report renderer and result comparison (Phase 3), subscriptions/payments, runner, clinic manager.
