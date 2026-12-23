# Assessment JSON Schema v2 (implemented)

The importer accepts UTF-8 JSON with a root object containing exactly `schemaVersion` and `forms`; `schemaVersion` must be integer `2`. Unknown keys are rejected at each level. All examples/labels are synthetic.

## Envelope and form fields

```json
{
  "schemaVersion": 2,
  "forms": [{
    "code": "sample-assessment",
    "title": "نمونهٔ ساختگی",
    "englishTitle": "Synthetic example",
    "category": "general",
    "shortDescription": "توضیح کوتاه نمونه",
    "description": "توضیح کامل نمونه",
    "targetPopulation": "گروه نمونه",
    "durationMinutes": 12,
    "instructions": "دستورالعمل نمونه",
    "featured": false,
    "displayOrder": 0,
    "questions": []
  }]
}
```

`code` is a required stable slug; `title` is required. Other form metadata is optional and editable/overridable in Admin per form. `category` is an optional stable category code because the Admin mapping explicitly selects a category. `durationMinutes` is omitted/null or integer 1–1440. `featured` is boolean; `displayOrder` is a nonnegative integer through 1,000,000.

## Question and option

Every question has `id`, `position`, `type`, `required`, exact `selection: {"min": integer, "max": integer}`, `options`, and `text` (empty only for image-choice). `order` defaults to `position`; optional `instructions`, `media` and `imageAlt` are accepted. IDs, original positions and display order are stable/unique within their relevant scope. Positions are nonnegative integers through 1,000,000. Text fields are bounded; question text maximum is 20,000 characters.

Every option is an object with `id`, `position`, `text`, and optional `order`, `media`, `imageAlt`. Options must not be empty; at most 100 per question. Original `position` preserves source identity; `order` sets presentation order independently.

| `type` | Prompt and option text | `selection.max` | Media |
|---|---|---:|---|
| `single_choice_text` | Required nonempty question/option text | 1 | No image required |
| `multiple_selection_text` | Required nonempty question/option text | 1…option count | No image required |
| `single_choice_image` | Prompt and option text may be empty | 1 | Question and every option must reference a registered private image |

For `required: true`, `min` must be at least 1. For `required: false`, `min` must equal 0. `max` must be between 1 and number of options; `min <= max`. The importer validates format only; it does not infer a key, score, meaning, diagnosis, or recommendation.

## Private media references

`media` is null or a lowercase hyphenated code, for example `sample-question-image`. It must resolve to an `AssessmentMediaAsset` uploaded through Django Admin. The importer never fetches a URL, never accepts arbitrary external media, and never resolves public-library assets as private question material. Missing IDs reject the import. Alt text defaults from the authorized asset if omitted.

## Bounds and compatibility

Maximum per file: 5 MiB, 100 forms, 1,000 questions per form; JSON depth 20. A batch supports at most 20 files/25 MiB, 500 forms, 10,000 questions and 100,000 options. Duplicate JSON object keys, unknown keys, duplicate source identifiers/positions/orders and invalid selection rules are rejected. The legacy schema remains supported; see [synthetic examples](ASSESSMENT_IMPORT_EXAMPLES.md).

All imports create new assessments or a new **draft** version only. Exact file SHA-256 duplicates are rejected. Admin preview has no database writes; final confirmation is transactional.
