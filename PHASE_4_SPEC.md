
# RavanCheck — Phase 4: Complete Assessment Bank Administration

## Mission

Complete and simplify the existing Django Admin assessment management workflow so that the platform owner can independently create categories, import assessment JSON files, configure assessment metadata, manage questions and options, and upload assessment images without editing source code.

Project root: D:\RavanCheck

Communicate exclusively in Persian.

The psychological analysis engine is explicitly deferred. Do not inspect, implement or connect it.

## 1. Review existing implementation

Read:

- MASTER_SPEC.md
- AGENTS.md
- docs/phase-2/ADMIN_CAPABILITY_MATRIX.md
- docs/phase-2/ASSESSMENT_JSON_SCHEMA_V2.md
- docs/phase-2/ASSESSMENT_MANAGEMENT_GUIDE_FA.md
- docs/phase-3/PHASE_3_FINAL_REPORT.md
- docs/phase-3/RESULT_AND_ANSWER_API_CONTRACT.md
- Existing assessment models, Admin registrations, import services, serializers and frontend components.

Reuse and improve existing functionality instead of duplicating it.

## 2. Assessment Admin organization

Provide a practical Persian RTL management workflow for:

- Assessment categories.
- Assessments.
- JSON assessment imports.
- Assessment versions.
- Questions and options.
- Assessment images.
- Import history.

Include appropriate search, filtering, ordering, validation and Persian field descriptions.

## 3. Category management

Allow the superuser to:

- Create new assessment categories.
- Edit category titles.
- Configure stable category codes and slugs.
- Set descriptions.
- Upload category cover images.
- Set image alt text.
- Configure approved icons.
- Set display order.
- Hide or deactivate categories.
- Assign assessments to categories.
- Reassign assessments to different categories.
- Prevent unsafe deletion of referenced categories.

Do not hardcode the number of categories.

Preserve the existing category relationship unless a separately approved product requirement calls for multiple categories per assessment.

## 4. Assessment metadata

Make all supported assessment metadata manageable through Django Admin.

Include:

- Persian assessment title.
- Optional English title.
- Stable canonical assessment code.
- Category selection.
- Short description.
- Full description.
- Target audience.
- Estimated duration in minutes.
- Patient-facing instructions.
- Public assessment cover image.
- Image alt text.
- Featured status.
- Display order.
- Catalog visibility.
- Publication status.
- Current assessment version.
- SEO metadata where supported.

Require only fields necessary for the workflow.

Question counts must be calculated from the authoritative current version.

Estimated duration must be editable by the owner.

Stable assessment identifiers must not change silently after use.

## 5. Direct JSON import from Django Admin

Provide an easy-to-use JSON import action directly inside Django Admin.

The owner must not need a terminal, management command, code editor or manual database access.

Support:

- Single JSON file upload.
- Batch JSON upload.
- Category selection.
- Explicit assessment identification.
- Assessment metadata editing.
- Estimated duration.
- Public cover image upload or selection.
- Preview before database writes.
- Clear validation errors in Persian.
- Automatic question and option counts.
- Explicit final confirmation.
- Import history.
- Duplicate detection.
- Transactional import.

Allow the owner to distinguish between:

A. Creating a new assessment.
B. Importing a new draft version of an existing assessment.

Never silently overwrite an existing assessment version.

Exact duplicate imports must not create duplicate assessments.

For batch imports, support per-assessment metadata and category assignment.

## 6. Preserve legacy JSON compatibility

Continue supporting the existing format:

{
  "forms": [
    {
      "title": "Example assessment",
      "questions": [
        {
          "question": "Example question",
          "multi": false,
          "options": ["Option A", "Option B"]
        }
      ]
    }
  ]
}

All 13 existing source files must remain compatible.

Do not rewrite or modify original source JSON files.

Do not re-import existing files merely to demonstrate compatibility.

Use isolated test databases for regression tests.

## 7. Implement versioned JSON v2 support

The current ASSESSMENT_JSON_SCHEMA_V2.md is a proposed design, not an implemented importer.

Complete and implement a documented, backward-compatible versioned schema supporting:

- Stable question identifiers.
- Stable option identifiers.
- Explicit original source positions.
- Single-choice text questions.
- Multiple-selection text questions.
- Single-choice image questions.
- Required and optional questions.
- Minimum and maximum selection counts.
- Question images.
- Option images.

Image references must resolve only to authorized private assessment media uploaded through Django Admin.

Do not fetch arbitrary external image URLs.

Do not infer scoring keys or psychological meaning from source positions, option order or labels.

Provide synthetic JSON examples for all three question types.

## 8. Manual question and option editing

Allow authorized administrators to create and edit draft questions and options directly in Django Admin.

Support:

- Adding and removing eligible draft questions.
- Adding and removing eligible draft options.
- Question text editing.
- Option text editing.
- Question and option image uploads.
- Selection-rule validation.
- Explicit ordering.
- Image previews.
- Original source identifiers.
- Clear distinction between source order and display ordering.

Published or previously used immutable versions must remain protected.

Changes to locked versions must require a new draft version.

Existing submissions must continue referencing the exact original assessment version.

## 9. Assessment images

Clearly separate:

A. Public assessment cover images.
B. Private question and option images.

Public covers must appear in applicable public and dashboard catalog cards.

Private question and option images must be accessible only through authorized assessment and result delivery mechanisms.

Support safe image previews and upload validation.

Reject unsafe, malformed and oversized files.

Do not expose protected assessment materials through the public media library.

Do not generate images.

Document the remaining production malware-scanning requirement.

## 10. Frontend integration

Verify actual Django-managed fields reach the existing frontend.

Ensure the frontend correctly displays:

- Assessment cover.
- Assessment name.
- Category.
- Description.
- Estimated duration.
- Authoritative question count.
- Target audience.
- Patient instructions.
- Availability status.
- Featured status.

New eligible categories and assessments must appear automatically according to publication and visibility settings.

Preserve the Lovable design and RTL layout.

Do not use preview data to simulate integration.

Do not expose unpublished assessments, scoring data or private question content through public catalog APIs.

## 11. Publication and execution safeguards

Keep catalog publication separate from clinical execution eligibility.

Newly imported clinical assessments must remain draft and non-executable until the separately approved review and execution authorization process is completed.

Do not activate the existing 13 clinical assessments.

Allow technical verification using explicitly marked, development-only synthetic assessments.

Do not invent clinical scoring rules, interpretations, diagnoses or recommendations.

Do not connect the analysis engine.

## 12. Data preservation

Before making changes:

- Create and integrity-check a private database backup.
- Record aggregate assessment, version, question and option counts.
- Record the 13 existing source file hashes.

Preserve:

- Existing patient records.
- Existing submissions.
- Assignment history.
- Historical assessment versions.
- Existing assessment identifiers.
- Existing source JSON files.

Use additive, data-preserving migrations if necessary.

Do not reset or flush the database.

## 13. Testing

Add and run tests for:

- Creating and editing categories.
- Assessment category assignment.
- Assessment metadata validation.
- Estimated duration.
- Public cover images.
- Single-file and batch import.
- Legacy JSON compatibility.
- JSON v2 compatibility.
- All three question types.
- Duplicate import protection.
- Invalid import rejection.
- Preview without writes.
- Transaction rollback.
- Stable source identifiers.
- Version immutability.
- Protected assessment imagery.
- Admin-to-API integration.
- Frontend catalog rendering.
- Unauthorized access denial.
- Prevention of unauthorized clinical execution.

Run the full backend and frontend regression suites, Django checks, migration checks, TypeScript and production builds.

Report PostgreSQL and browser verification separately.

Do not claim live browser verification unless performed.

## 14. Documentation

Create the following files in docs/phase-4/:

- PHASE_4_FINAL_REPORT.md
- ASSESSMENT_ADMIN_GUIDE_FA.md
- ASSESSMENT_JSON_SCHEMA_V2.md
- ASSESSMENT_IMPORT_EXAMPLES.md
- ASSESSMENT_ADMIN_CAPABILITY_MATRIX.md
- DATA_PRESERVATION_REPORT.md
- PHASE_4_TEST_RESULTS.md
- MANUAL_ACCEPTANCE_CHECKLIST_FA.md
- REMAINING_LIMITATIONS.md

The Persian guide must explain exactly how the platform owner can add a category, upload a JSON assessment, configure metadata, set its estimated duration, upload an image and manage its draft version.

## Definition of done

The platform owner can continue adding new assessment categories and assessment JSON files entirely through Django Admin without modifying source code.

All three question types are supported.

Assessment metadata and cover images propagate to the frontend.

Existing assessments and submissions remain preserved.

No clinical analysis or scoring is fabricated.

Do not begin psychological analysis engine integration.

Do not begin payment, SMS or deployment work.

Communicate all progress and the final handoff exclusively in Persian.

Begin now.
