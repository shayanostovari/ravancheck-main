# Result and answer API contract

All routes are under `/api/v1/`, require an authenticated psychologist session, use private no-store responses, and enforce Django ownership and subscription capabilities. Foreign or missing objects return 404 where applicable; capability denial returns 403.

| Method and path | Behavior |
|---|---|
| `GET /results/` | Paginated completed submissions, only where the submission version matches the assignment version. Supports existing search, assessment, patient, date, status, sort and page filters. Includes `analysisStatus: unavailable`; no scores. |
| `GET /results/{assignment_id}/` | Result metadata including assessment and version IDs/numbers, question count, patient, assignment, submission and capabilities. `analysis` and `generatedAt` are null. |
| `GET /results/{assignment_id}/answers/` | Paginated actual submitted answers, ordered by source position/order, searchable by text, UUID or question number. Returns only selected options, selected answer images, counts and question metadata. Requires active entitlement and `canViewResults`. |
| `GET /results/{assignment_id}/answers/media/question/{question_id}/` | Private image attached to a question in the exact assigned version; active entitlement required. |
| `GET /results/{assignment_id}/answers/media/option/{question_id}/{option_id}/` | Private image only when that option was selected in the submitted response; active entitlement required. |
| `GET /patients/{patient_id}/results/comparison/` | Owner-scoped completed version history grouped by assessment. Every item is explicitly `compatible: false`; score values and scales are empty until approved compatibility/scoring evidence exists. Requires `canCompareResults` and `canViewResults`. |

## Entitlement behavior

The existing three-month historical result window keeps result metadata available when the subscription capability allows it. Raw answers and their images require an active subscription. Closed result access and absent capabilities deny access. Renewal restores answer access subject to the same capability. Clinic routes do not inherit psychologist access.

## Data guarantees

Answers are resolved against the immutable `AssignmentSubmission.version` and only served if it matches `Assignment.version`. Response options are joined to that version's questions. No score, diagnosis, interpretation, recommendation or synthetic response is generated. Private image responses set `nosniff`, no-referrer and no-store cache headers.
