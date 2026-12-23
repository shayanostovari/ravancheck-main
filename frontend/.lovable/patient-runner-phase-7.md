# Phase 7 — Dynamic patient assessment runner

Frontend presentation only. Django owns token generation and validation, link expiry, one-time
completion, the assigned question snapshot, answer persistence, scoring, interpretation, SMS and
media protection. Nothing here is authorization, and backend security has not been (and cannot
be) verified from the frontend.

## Route and layout

| Route | Screen |
| --- | --- |
| `/assessment/$token` | Patient runner: loading → introduction → one question per screen → final confirmation → completion, or a blocked-link state |

- The path matches the example links shown by the psychologist assignment workflow
  (`https://<host>/assessment/<token>`). **Django must generate links in this format** (or the
  owner changes this single route file).
- Client-only (`ssr: false`), `noindex, nofollow, noarchive`, `referrer: no-referrer`.
- Independent shell (`AssessmentRunnerLayout`): approved logo only, no marketing/dashboard/clinic
  navigation, pricing, sign-in or account controls. Psychologist/clinic name and logo appear only
  when the access response includes them.

## Code map

| Concern | File |
| --- | --- |
| Presentation models, closed Zod schemas, `RunnerApi` | `src/types/runner.ts` |
| Django → runner mapping (order, sanitizing, blocking) | `src/features/runner/adapter.ts` |
| Pure in-memory answer logic | `src/features/runner/state.ts` |
| Service boundary (fail closed) | `src/services/runner-api.ts` |
| Shell, screens, question registry, session | `src/features/runner/{layout,screens,questions,runner,leave-guard}.tsx` |
| Preview flag (`VITE_RUNNER_PREVIEW`, dev only) | `src/config/runner.ts` |
| Synthetic fixtures and simulated responses | `src/mocks/runner.ts`, `src/mocks/runner-media/*.svg` |
| Tests | `src/test/runner.test.tsx` |

## Required Django operations (names and paths are the owner's decision)

1. **Open link** — `RunnerApi.open(token)` → access envelope:
   `{ state, assessment?, content? }`.
   - `state`: `valid | invalid | expired | completed | revoked | unavailable | temporarily_unavailable`
     (provisional). Unknown values render as a neutral "unavailable".
   - Must not depend on the psychologist's subscription: a valid link stays usable after expiry
     of the subscription.
   - `invalid` and `revoked` render the same neutral message so the page never reveals whether a
     patient, psychologist or assignment exists.
2. **Final submission** — `RunnerApi.submit(token, { versionId, answers: [{ questionId, optionIds[] }] })`
   → `{ outcome, message?, content? }` with
   `outcome`: `accepted | validation_error | temporary_failure | invalid | expired | completed`.
3. **Submission status** — after an unknown outcome the page calls *open link* again and follows
   the returned state. An explicit status endpoint may replace this later.

Both are implemented by replacing `unconnectedRunnerApi` in `src/services/runner-api.ts`; map
field names in `src/features/runner/adapter.ts` only. Transport should throw
`RunnerApiError("network")` only when the request certainly was not sent, and
`RunnerApiError("unknown")` (the default for any other failure) otherwise.

## Sanitized question-delivery model

`assessment`: `versionId`, `titleFa`, `titleEn?`, `description?`, `instructions?`,
`estimatedMinutes?`, `questionCount?`, `cover?`, `notices[]`, `psychologist? {name, logo?}`,
`clinic? {name, logo?}`, `questions[]`.

`question`: `id`, `type`, `text?`, `instructions?`, `image?`, `options[]`, `required`, `order`,
`selectionMin?`, `selectionMax?`, `presentation? { optionColumns? }`.

`option`: `id`, `label?`, `image?`, `order`. Media is `{ url, alt, width?, height? }`.

- Supported `type` values: `single_choice`, `multiple_choice`, `image_choice`
  (registry `QUESTION_RENDERERS`). No other types exist in this phase.
- **Never send** correct answers, weights, scale assignments, reverse-scoring flags,
  interpretation rules or thresholds. The schemas are closed, so such fields are dropped before
  rendering, but they would still be visible in the network response.
- Do not reuse clinician/report/admin serializers for this endpoint.
- Text is rendered as plain text (line breaks preserved); HTML is never executed.

### Ordering and version consistency

- Questions and options are shown in ascending `order`; ties keep the delivered sequence. The
  frontend never shuffles, branches, skips or fetches a newer public definition.
- Django must bind every assignment to an assessment version / question snapshot at creation
  time and keep serving that snapshot even if an administrator edits the assessment later.
  `versionId` is echoed back in the submission so Django can reject a mismatch.

### What blocks the whole assessment (state `unsupported`)

No question is ever silently dropped. The patient sees "نمایش این آزمون در حال حاضر ممکن نیست"
when any question has: an unsupported type, no text and no image, no options, duplicate
question/option ids, a text option without a label, an image option without a safe image, an
unsafe stimulus image URL, `selectionMax` above the option count, `selectionMin` above the
maximum; or when the assessment has no questions or `questionCount` differs from the delivered
questions.

### Media

- Only `https:` or same-site root-relative URLs are accepted (`safeMediaUrl`).
- The question image and every image option are *required stimuli*: answering and progressing
  are disabled until they have loaded; a failure shows a retry action and never a substitute.
- Images keep their aspect ratio (`object-fit: contain`), are never cropped, and are requested
  with `referrerpolicy="no-referrer"`. No enlargement control is offered yet; add it only if the
  backend presentation contract allows it.
- `alt` text is shown to assistive technology as supplied — Django Admin must make sure it does
  not reveal the answer.

## Answer state

- Answers live in React state of the active `RunnerSession` (`questionId → optionIds`). No
  localStorage, sessionStorage, IndexedDB, cookies, URL parameters, drafts, background sync or
  resume. Refresh, close or a new link starts empty.
- Selecting never advances automatically. Previous/next keep and allow changing answers.
- Usability validation only: required questions need an answer; `selectionMin`/`selectionMax`
  apply to multiple-selection questions once something is chosen; optional questions may stay
  empty. Django must validate the complete set independently.
- Progress = current question number ÷ question count (navigation position, not performance).
  No timer exists; the 24-hour validity is not a test duration.
- Leaving with answers: in-app navigation shows a dismissible dialog; refresh/close uses the
  browser's own prompt, which browsers may suppress. The patient is never trapped.

## Submission handling

| Result | Presentation | Answers |
| --- | --- | --- |
| `accepted` | Completion screen (editable title/body from `content`) | cleared |
| `validation_error` | Alert on the question screen (`message` if supplied) | kept |
| `temporary_failure` | Alert, patient may submit again manually | kept |
| request not sent (`network`) | Alert, patient may submit again manually | kept |
| `expired` / `completed` / `invalid` | The matching link-state screen | cleared |
| no confirmed response / unreadable response | "وضعیت ثبت پاسخ‌ها مشخص نیست" + status check | kept until resolved |

- One click = one request (in-flight guard + disabled controls). Nothing is resent automatically.
- **Django must** validate, persist and mark the assignment completed atomically, and must make
  submission idempotent per assignment (e.g. an idempotency key or "already completed" for a
  repeated identical submission). After an unknown outcome the status check may report `valid`,
  and the patient can then submit again — the backend, not the browser, is the one-time guard.
- Success is shown only after `accepted`. It does not wait for, or mention, SMS delivery, scoring
  or analysis; Django sends the psychologist's SMS on its own.
- The completion page never shows scores, interpretations, answers, reports or timings.

## Editable content (`content` on either response)

`completionTitle`, `completionBody`, `help`, `contactNote` (authorized contact guidance for
blocked links) — all optional plain text with application defaults. Security wording, link-state
headings, validation messages, navigation labels and accessibility labels stay in the app.

## Privacy and security requirements for Django / hosting

- Treat the token as a credential: validate it on every request, rate-limit lookups and
  submissions, never log it, never place it in analytics.
- Send `Referrer-Policy: no-referrer` and `Cache-Control: no-store` for runner API responses and
  the runner page; add `X-Robots-Tag: noindex`.
- Protect assessment media (short-lived or token-bound URLs); do not expose them on public CDNs
  or third-party optimizers.
- The page loads the Vazirmatn stylesheet from Google Fonts like the rest of the site; with
  `no-referrer` the link is not sent. Self-hosting the font would remove this external request.
- No tracking scripts, console logging or patient identity fields are used on this route.

## Preview (development only, `VITE_RUNNER_PREVIEW=true`)

Tokens are plain demonstration strings, not credentials. A collapsed panel at the bottom of the
runner lists them; assignment rows and the "link created" step in the psychologist preview show
«صفحه نمونه مراجع», which opens `/assessment/preview-<assignment id>`.

| Token | Scenario |
| --- | --- |
| `preview-<anything>` / `preview-mixed` | 8 mixed questions: 2/5/7/3 options, long text and labels, min 1–max 3 selection, optional question, image questions with and without captions |
| `preview-short`, `preview-long`, `preview-minimal` | 3 questions; 40 questions with varying option counts; no optional content |
| `preview-image-failure`, `preview-unsupported` | required image fails to load; unsupported question type |
| `preview-loading`, `preview-error`, `preview-temporary` | slow load; connection error; temporary outage |
| `preview-invalid`, `preview-expired`, `preview-completed`, `preview-revoked`, `preview-unavailable` | blocked link states |
| `preview-submit-slow`, `-failure`, `-network`, `-validation`, `-unknown`, `-expired` | submission scenarios |

A preview link that was "submitted" reports `completed` until the page reloads; answers are
discarded immediately. Demo images are labelled SVG shapes bundled with the fixtures. Production
never loads this module.

## Remaining assumptions

- Final endpoint paths, field names, state/outcome vocabularies and error transport.
- Whether optional questions are sent as empty `optionIds` (current) or omitted.
- Whether Django returns structured per-question validation errors (only a plain `message` is
  shown today).
- Whether image enlargement, consent text or extra patient fields are required.
- Whether the preview dashboard should mark an assignment completed after a preview submission
  (not simulated: Django provides the authoritative assignment status).
