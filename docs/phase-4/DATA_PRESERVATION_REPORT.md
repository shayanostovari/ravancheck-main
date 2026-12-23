# گزارش صیانت داده Phase 4

## نسخهٔ پشتیبان و integrity

پیش از تغییر در `backend/.local-private-backups/phase4-prechange-20261218-155813.sqlite3` نسخهٔ پشتیبان خصوصی ساخته شد. `PRAGMA quick_check` برای backup و پایگاه فعال قبل migration برابر `ok` بود؛ پس از migration هر دو دوباره `ok` شدند. migrationها فقط `assessments.0009` و `assessments.0010` بودند و به شکل افزایشی اعمال شدند.

## شمارنده‌ها

| جدول/داده | پیش از تغییر | پس از migration |
|---|---:|---:|
| ارزیابی | 14 | 14 |
| دسته | 2 | 2 |
| نسخه | 14 | 14 |
| سابقهٔ import | 13 | 13 |
| سؤال | 513 | 513 |
| گزینه | 2,094 | 2,094 |
| assignment | 1 | 1 |
| بیمار | 1 | 1 |
| دارایی خصوصی جدید | — | 0 |

شمار رکورد تمام جدول‌های قبلی، به‌جز جداول سیستمی migration، برابر ماند. `django_content_type` و `auth_permission` به‌ترتیب ۱ و ۴ ردیف به‌دلیل مدل/مجوز جدید افزایش یافتند. هیچ source JSON دوباره وارد نشد.

## Hash فایل‌های منبع

SHA-256 ثبت‌شده پیش از تغییر و بازخوانی‌شده پس از migration:

| فایل | SHA-256 |
|---|---|
| `New Text Document (16).json` | `593F058CBE62C90474916EEA48F83452C26461D3597A8D21587B8E2E1DE17B93` |
| `New Text Document (17).json` | `8B3B807ED6486665F06A98A7CD53E4B77376613AB89676150620671A066D55D2` |
| `New Text Document (18).json` | `73C4D7D2EEB23659534CE8FCD8BC2D13214897FD149117780C5D7AAA7AF6A30C` |
| `New Text Document (19).json` | `C01D0393038383C962C3B3E6ABDB32C4EC87F3C9A5C41B46C6B687A1B4BCD529` |
| `New Text Document (20).json` | `0E69DFE560D589DB28670E5EA0089F4D1A563F90C27254F7D2B8BC86394DCDA6` |
| `New Text Document (21).json` | `74225005CCA8119CD6C168F539E0C4B7DF8430B9E160A818C4A9EEC9CB513131` |
| `New Text Document (22).json` | `F082BFE0EEF1591FCA364F9D74DD0117A5E5469FF7334B6C211BDD2576A747F1` |
| `New Text Document (23).json` | `2B640FB18AE18677F71F8B9BDC45743ACD3DBB392C6E64EA9DE0E511FFAB2AD9` |
| `New Text Document (24).json` | `C02D10FFFD8CB12A063E22522F920A526DAACD5D0D0C6DE9694F5AC4C4C7796F` |
| `New Text Document (25).json` | `8A1F17CD83B1E61FF5FFC271A730C1A3B454808E950E1EC3405AD5831702367B` |
| `New Text Document (26).json` | `51C2516998399BA020BC60A5FEF399E247ADABFC6C83BE31A331E984A093C9E7` |
| `New Text Document (27).json` | `AC3BF5AE32661A7C57E9FB04548E54E0EE11F025607CA378A4287DC590CFBC5A` |
| `New Text Document (28).json` | `2BF1F91205BDB626F32060F4A79317D905F87885D19D17AC21D373E51C8D06A7` |

مسیر فایل‌ها `assessment_sources/` است. فایل‌ها تغییر نکردند. این گزارش شناسهٔ بیمار یا محتوای فردی را منتشر نمی‌کند.
