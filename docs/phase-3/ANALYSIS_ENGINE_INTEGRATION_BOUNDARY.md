# Analysis engine integration boundary

Phase 3 does not connect to, inspect or change the separate analysis engine. The Django result endpoint returns stored submission metadata with `analysis: null` and `analysisStatus: unavailable`. The frontend presents this state directly and does not infer a score or interpretation from answers.

## Existing immutable input record

| Stored source | Canonical fields available |
|---|---|
| Assessment | Assessment UUID and stable `code` |
| Assigned form | Immutable `AssessmentVersion` UUID, number and assessment FK |
| Question | UUID, `order`, `source_position`, type and text from the assigned version |
| Option | UUID, question FK, order/source position and label from the assigned version |
| Submission | Submission ID, assignment FK, exact version FK, `submitted_at`, `responses.versionId` and answer rows containing `questionId` plus selected `optionIds` |
| Result availability | Current API emits `analysisStatus: unavailable`, `analysis: null`, `generatedAt: null`; no result job/table is implied |

The answer API resolves identifiers against the submission's immutable assigned version and exposes no scoring keys. Stable identifiers and original source positions are available for a future separately approved process. There is no analysis execution, rescore, or worker in this phase.

## Neutral future association requirements

A future approved integration must associate each analysis record with the exact submission ID, assignment ID, assessment UUID/code and version UUID, and retain the analysis state and backend timestamp. An output must be returned only when it is actually persisted for that submission; absent outputs remain unavailable. This describes association and honesty requirements, not an engine endpoint, payload schema, job protocol, clinical contract or scoring model.

No engine URL, credentials, queue, payload, callback or schema is introduced in this phase. No diagnosis, scoring, severity, clinical recommendation, interpretation, risk flag or fake report is generated. PDF remains disabled.

The comparison API returns history only. It does not claim that versions are compatible; all current records are non-comparable until approved scientific compatibility metadata and values exist. Any future integration requires a separately approved specification and must preserve this boundary.
