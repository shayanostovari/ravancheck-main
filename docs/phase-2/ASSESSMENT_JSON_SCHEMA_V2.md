# Optional Assessment JSON v2 Design

This document defines an optional future extension. The current importer accepts the inspected legacy text-only schema and does not claim runtime support for v2 or image-question import.

```json
{
  "schemaVersion": 2,
  "forms": [{
    "code": "synthetic-example",
    "title": "Synthetic example",
    "category": "example-category",
    "instructions": "",
    "questions": [{
      "id": "q-001",
      "position": 0,
      "type": "single_choice_text",
      "text": "Synthetic question text",
      "required": false,
      "selection": {"min": null, "max": 1},
      "options": [{"id": "q-001-a", "position": 0, "text": "Synthetic option", "media": null}]
    }]
  }]
}
```

Reserved question types: `single_choice_text`, `multiple_selection_text`, and `single_choice_image`. `media` may reference only an already uploaded, authorized private assessment asset; the importer must not download remote URLs. Positions are zero-based and preserve source ordering. IDs are stable within the assessment source; position alone is not an identifier.

`required`, selection bounds and question types must be explicit. No scoring key, weight, diagnosis or clinical readiness may be inferred from this schema or option position. Any future importer must retain preview, checksum, duplicate protection, transaction boundaries and draft-by-default behavior, and must be verified with synthetic fixtures while preserving all legacy files.
