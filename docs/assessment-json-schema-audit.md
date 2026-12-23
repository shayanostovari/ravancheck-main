# Assessment JSON schema audit

Audit used a fatal UTF-8 decoder, JSON parser, and exact structural checks. The 13 files were not edited.

- Files: **13**; forms: **13**; questions: **510**; options: **2,088**.
- All files use root object `forms`. Every discovered form has `title` and `questions`; every question has a string `question`, strict boolean `multi`, and ordered string `options`. No structural validation issue was found for this schema.
- Every source currently has exactly one form. Every question has `multi: false`; no multiple-selection source sample is present. No image schema is present.
- Option counts are variable (2, 3, 4, 5, or 9 per question); questions vary from 20 to 80. Do not hardcode a question or option count.
- No explicit stable assessment/question/option IDs, category, version, instructions, image references, requiredness or selection constraints were found in the recognized structure. Source positions should be stored zero-based as provenance only.
- Separate from the audited source contract, Admin-managed private images are supported for manually curated versions and use the signed runner media route. This does not imply image fields or URLs are accepted by the JSON importer.
- Source checksums are unique. Repeated question wording, if present, must remain intact and in its original position; never deduplicate clinical text.
- Question keys: `question`, `multi`, `options`; form keys: `title`, `questions`; root key: `forms`. No other schema was observed. Do not interpret text as scoring instructions.

| File | Form title | Questions | Options | Options per question |
|---|---|---:|---:|---|
| `New Text Document (16).json` | پرسشنامه غربالگری اختلالات یادگیری | 20 | 100 | 5 |
| `New Text Document (17).json` | آزمون تعارضات زناشویی | 54 | 270 | 5 |
| `New Text Document (18).json` | آزمون انتظار از ازدواج | 40 | 200 | 5 |
| `New Text Document (19).json` | آزمون سبک‌های دفاعی آندرز و همکاران (DSQ-40) | 40 | 360 | 9 |
| `New Text Document (20).json` | آزمون افسردگی کودکان (CDI) | 27 | 81 | 3 |
| `New Text Document (21).json` | آزمون بیش‌فعالی کانرز بزرگسال (CAARS) | 30 | 120 | 4 |
| `New Text Document (22).json` | آزمون بیش‌فعالی کانرز کودکان (فرم والدین) | 48 | 192 | 4 |
| `New Text Document (23).json` | آزمون اعتیاد به اینترنت یانگ | 21 | 105 | 5 |
| `New Text Document (24).json` | آزمون چیرگی مغزی ندهرمان (HBDI) | 60 | 120 | 2 |
| `New Text Document (25).json` | آزمون اضطراب زانک (SAS) | 20 | 80 | 4 |
| `New Text Document (26).json` | آزمون شخصیت خودشیفته (NPI-40) | 40 | 80 | 2 |
| `New Text Document (27).json` | آزمون وسواس فکری-عملی مادزلی (MOCI) | 30 | 60 | 2 |
| `New Text Document (28).json` | آزمون آسیب‌های روانی ناشی از جنگ | 80 | 320 | 4 |

Importer default: create an assessment draft with `single_choice` questions, preserve exact title/question/option strings, make no inference about `required`, selection bounds or clinical readiness, record checksum and source positions, and require explicit stable code/category/review before publish.
