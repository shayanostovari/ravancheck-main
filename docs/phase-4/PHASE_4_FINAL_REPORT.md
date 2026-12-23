# گزارش نهایی Phase 4 — مدیریت بانک ارزیابی

## نتیجه

گردش مدیریت ارزیابی در Django Admin تکمیل شد: مدیر مالک می‌تواند دسته بسازد، فایل legacy یا JSON v2 را پیش‌نمایش و تک/دسته‌ای وارد کند، برای هر فرم دسته و metadata تعیین کند، نسخهٔ draft بسازد، سؤال و گزینه را ویرایش کند و رسانه‌های عمومی/خصوصی را در مسیرهای جدا مدیریت کند. ورود تازه draft و غیرقابل‌اجرا باقی می‌ماند. هیچ تحلیل، نمره‌گذاری یا توصیهٔ بالینی اضافه نشده و engine بررسی یا متصل نشده است.

## تغییرهای تحویل‌شده

- `PHASE_4_SPEC.md` در ریشه ذخیره شد؛ SHA-256: `A9A450B894DA5537A86E4BBFE2695C535C7DC5C6F8E2E9307D09450D68373C94`.
- metadata ارزیابی تکمیل شد: عنوان‌ها، دسته، توضیح کوتاه/کامل، جامعهٔ هدف، مدت تقریبی، دستورالعمل مراجع، ترتیب، ویژه‌بودن و نمایش در کاتالوگ؛ SEO ساخت‌یافته حفظ شد.
- ورود تک/چند فایل JSON شامل preview بی‌نوشتن، نگاشت مستقل فرم، ساخت assessment یا draft version، شمارش، تأیید نهایی، duplicate و history تکمیل شد.
- قالب قدیمی و schema v2 شامل سه نوع سؤال، شناسه/جایگاه پایدار، قواعد انتخاب و رسانهٔ تصویری خصوصی پشتیبانی می‌شوند.
- migrationهای افزایشی `assessments.0009` و `assessments.0010` اعمال شدند.
- Public API و adapterهای frontend به metadata واقعی متصل شدند؛ نمایش عمومی از مجوز اجرای بالینی جداست و RTL حفظ شده است.
- راهنمای پنل، قرارداد JSON، نمونه‌ها، ماتریس قابلیت، گزارش داده، نتایج آزمون، چک‌لیست پذیرش و محدودیت‌ها در همین پوشه هستند.

## آزمون و راستی‌آزمایی

- Backend: ۱۶۲ آزمون موفق، ۴ مورد skip برای قابلیت‌های PostgreSQL در SQLite.
- Frontend: ۲۶۷ آزمون موفق در ۱۸ فایل.
- Django check و migration check موفق؛ TypeScript و build کلاینت/SSR موفق.
- آزمون‌های Admin/import/API شامل دسته، metadata، مدت، کاور عمومی، preview بدون نوشتن، تک/دسته‌ای، duplicate، rollback، legacy و v2، رسانهٔ خصوصی، نسخهٔ immutable و کاتالوگ اجرا شدند. سازگاری ۱۳ فایل legacy در DB آزمایشی اعتبارسنجی شد؛ هیچ فایلی دوباره وارد نشد.
- PostgreSQL میزبان و مرورگر زنده در این اجرا تأیید نشدند.

## صیانت داده

- backup خصوصی `backend/.local-private-backups/phase4-prechange-20261218-155813.sqlite3` قبل از تغییر ساخته و بررسی شد.
- integrity پایگاه فعال و backup پس از migration `ok` است. شمارهای assessment/version/question/option/patient/assignment ثابت مانده‌اند؛ جدول رسانهٔ خصوصی تازه خالی است.
- هر ۱۳ فایل JSON منبع پس از تغییر hash یکسان دارند. جزئیات در [گزارش صیانت داده](DATA_PRESERVATION_REPORT.md) آمده است.

## Admin metadata completion — 2026-12-23

The follow-up review found `scientific_metadata` was not editable in the assessment form or fieldset. Three owner-only Admin fields were added for source references, license metadata, and clinical-review metadata. Their shapes are validated and unknown legacy keys are preserved. Saving this metadata does not change publication or execution state and proves neither scientific validity nor usage rights.

Final focused results: assessment backend **33 passed, 1 SQLite skip for PostgreSQL row locking, 0 failed**, plus the public-metadata isolation test **1/1 passed**, using an in-memory database and temporary media; frontend catalog **20/20 passed**. Total: **34 passed, 1 skipped, 0 failed**. Details are in `../test-results.md`. Approved content must still come from the owner.

برای production، اسکن malware رسانه و پذیرش مرورگر/PostgreSQL در محیط مقصد لازم است. جزئیات در [محدودیت‌ها](REMAINING_LIMITATIONS.md) ثبت شده‌اند.
