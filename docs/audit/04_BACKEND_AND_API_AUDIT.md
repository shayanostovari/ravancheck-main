# ممیزی Django backend و API

تاریخ شواهد: ۱۷ دسامبر ۲۰۲۶.

## معماری و آزمون

Django 5.2.20، DRF 3.16.1 و ده اپ کاربردی accounts، assessments، assignments، content، core، notifications، organizations، patients، support و config مشاهده شد. `manage.py check`، migration drift check و `migrate --check` موفق شدند. pytest جاری: ۱۱۶ passed، ۴ skipped، exit 0؛ چهار مورد PostgreSQL-only در backend آزموده نشدند. هیچ migration یا داده‌ای تغییر نکرد.

## API و مجوز

APIها در دامنه‌های session/auth، profile، public content، assessment catalog، patient و document، assignment/runner، subscription و development payment، support و clinic summary/list پیاده شده‌اند. بر مبنای کد و آزمون‌ها، دسترسی‌های بیمار owner-scoped، مدیریت platform در اختیار Admin و clinic manager عمدتاً read-only است. عدم قطعیت capability باید deny شود. این نتیجه جایگزین بررسی HTTP زنده یا PostgreSQL نیست.

نتایج فعلی محدود است: `GET /api/v1/results/` فقط خلاصهٔ فهرست را می‌دهد. detail، answers، comparison و PDF endpoint ندارند و adapter عمداً خطا/عدم دسترسی برمی‌گرداند. Clinic API هم detailهای حساس یا account profile write را کامل متصل نمی‌کند. این‌ها شکاف‌های پیاده‌سازی‌اند، نه blocker محیطی.

## داده و عملیات

SQLite پروژه با `mode=ro` بررسی شد و `PRAGMA quick_check=ok` داد. جدول migration دارای ۴۷ ردیف است. تست‌ها از پایگاه آزمایشگاهی ایزوله استفاده کردند. PostgreSQL جاری بالا نیامد/تأیید نشد؛ چهار تست مرتبط skip شدند. سرویس محلی Django نیز در probe محدود پاسخ HTTP نداد. در نتیجه migration behavior، قیدهای concurrency و transactionهای واقعی PostgreSQL تأیید نشده‌اند.

`pip check` موفق است. `pip-audit` نصب/در دسترس نبود؛ اسکن advisory وابستگی اجرا نشده. صف notification در کد وجود دارد، اما worker پس‌زمینهٔ عملیاتی مشاهده نشد. پشتیبان‌گیری/بازیابی عملیاتی، malware scanning و سیاست نگهداری هنوز شواهد اجرایی ندارند.

## یافته‌ها

1. مهم: نبود endpoint گزارش/پاسخ/PDF و clinic sensitive routes، مصرف بعضی صفحات را کامل نمی‌کند.
2. مهم برای production: PostgreSQL و concurrency جاری آزمایش نشده‌اند.
3. عملیاتی: worker اعلان، backups/restore و scanning شواهد ندارند.
4. وضعیت محیط: health endpoint در این اجرا پاسخ نداده است؛ این گزارش علت محیطی را قطعی نمی‌کند.

هیچ engine تحلیل روان‌شناختی بررسی یا تغییر داده نشد.
