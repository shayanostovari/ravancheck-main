# گزارش اجرای آزمون‌ها و شواهد جاری

زمان اجرا: ۱۷ دسامبر ۲۰۲۶، Asia/Tehran؛ workspace `D:\RavanCheck`.

| فرمان/آزمون | نتیجهٔ واقعی | تفسیر |
|---|---|---|
| `backend/.venv/Scripts/python.exe manage.py check` | exit 0؛ no issues | بررسی پیکربندی Django |
| `makemigrations --check --dry-run` | exit 0؛ No changes detected | تغییر مدل بدون migration پیدا نشد |
| `manage.py migrate --check` | exit 0 | migrationهای ثبت‌شده با تنظیمات جاری قابل بررسی بودند؛ migration اجرا نشد |
| `python -m pytest -q --tb=short` | exit 0؛ 116 passed, 4 skipped، 22.79s | ۴ مورد مختص PostgreSQL رد شدند |
| `bun run test` | exit 0؛ 262 passed، 18 files، 42.67s | suite frontend |
| `bun x tsc --noEmit` | exit 0 | typecheck |
| `bun run build` | exit 0 | client و SSR build؛ خروجی تولیدی در `.output` و `.wrangler` |
| `bun run lint` | exit 1؛ 580 errors و 40 warnings | تمام خطاها `prettier/prettier`؛ هشدارها `react-refresh/only-export-components` در 275 فایل |
| `python -m pip check` | exit 0؛ No broken requirements | سازگاری metadata پکیج‌ها، نه vulnerability scan |
| `pip-audit` | در دسترس نبود | advisory scan پایتون انجام نشد |
| SQLite `PRAGMA quick_check` در اتصال `mode=ro` | `ok` | فقط پایگاه محلی؛ PostgreSQL نیست |
| production `manage.py check --deploy` با env موقت | exit 0؛ no issues | DB متصل نشد؛ مقدار کلید موقت افشا/ذخیره نشد |

## سرویس و HTTP

Django runserver روی `127.0.0.1:8000` ready/log قابل مشاهده نداد؛ درخواست health با timeout محدود شکست خورد. Vite روی `127.0.0.1:8080` Ready اعلام کرد، اما درخواست HTTP loopback نیز timeout شد. هر دو فرایند متوقف شدند. در نتیجه سرویس در حال اجرا، URL پاسخگو و browser E2E تأیید نشده است. این شواهد علت قطعی محدودیت سیستم‌عامل/شبکه را مشخص نمی‌کنند.

## PostgreSQL و browser

PostgreSQL در اجرای جاری آزموده نشد؛ ۴ تست PG-only skipped هستند. گزارش تاریخی ۱۰۰ pass جاری محسوب نمی‌شود. تست browser E2E، accessibility و viewport انجام نشد چون HTTP پاسخ‌گو نبود. هیچ نتیجهٔ زنده از Admin/importer یا SSR HTML گزارش نمی‌شود.

تست‌ها از DB آزمایشی ایزوله استفاده کردند؛ هیچ migration روی پایگاه مالک یا تغییری روی source JSON انجام نشد.
