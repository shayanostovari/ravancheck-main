# نتایج آزمون Phase 4

## نتیجهٔ آزمون

| فرمان/آزمون | نتیجه |
|---|---|
| `manage.py test --settings=config.settings.test --verbosity 1` | ۱۶۲ موفق، ۴ skip؛ کل suite موفق |
| تست هدفمند assessment/import/content | ۴۸ اجرا؛ ۴۷ موفق، ۱ skip؛ کل suite موفق |
| `manage.py check --settings=config.settings.test` | بدون ایراد |
| `manage.py makemigrations --check --dry-run --settings=config.settings.test` | `No changes detected` |
| `bun run test` | ۲۶۷ موفق در ۱۸ فایل |
| `bun x tsc --noEmit` | موفق |
| `bun run build` | build کلاینت و SSR موفق |
| migrationهای فعال `0009`, `0010` | اعمال شدند؛ integrity پس از آن ok |

چهار skip در suite کامل برای رفتارهای وابسته به PostgreSQL هستند؛ SQLite میزبان PostgreSQL نیست. هشدارهای Forbidden/Conflict/Not Found در خروجی backend از آزمون‌های منفی مورد انتظار بودند و suite با موفقیت پایان یافت.

تست‌ها شامل category Admin و حفاظت حذف/کد پایدار، metadata و مدت، کاور و کتابخانهٔ عمومی، preview بدون نوشتن، ورود single/batch، تنظیم per-form، create در برابر draft version، تشخیص hash duplicate، رد JSON نامعتبر، rollback، legacy corpus ۱۳تایی، v2 و سه نوع سؤال، شناسه‌های پایدار، قواعد انتخاب، media asset خصوصی، immutable version، انتشار/eligibility و انتقال metadata از Admin به API عمومی هستند. Frontend tests adapter، DTO و rendering کاتالوگ را با fixture پوشش می‌دهند.

## محدودیت شواهد محیطی

- PostgreSQL میزبان/production در این اجرا راه‌اندازی یا آزموده نشد؛ چهار تست backend وابسته به PostgreSQL skip شدند.
- مرورگر زنده و پذیرش دستی UI در این اجرا انجام نشد. Django test client و Vitest، HTTP واقعی مرورگر را اثبات نمی‌کنند.
- build، API contract و آزمون‌های adapter تأیید شدند؛ تحویل تصویر از deployment/proxy مقصد باید جداگانه بررسی شود.
