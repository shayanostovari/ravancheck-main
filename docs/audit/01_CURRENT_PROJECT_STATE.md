# وضعیت جاری پروژهٔ RavanCheck

**تاریخ ممیزی مستقل:** ۱۷ دسامبر ۲۰۲۶، Asia/Tehran. این گزارش وضعیت همین workspace را بیان می‌کند؛ اسناد قبلی تا وقتی دوباره اجرا نشده‌اند شواهد تاریخی‌اند.

## خلاصهٔ اجرایی

RavanCheck یک برنامهٔ تحت وب فارسی و راست‌به‌چپ با frontend React/TypeScript/TanStack Start و backend Django/DRF است. backend دارای حساب موبایلی، مالکیت بیمار، تخصیص ارزیابی و ذخیرهٔ پاسخ، اشتراک/تخفیف/کلینیک، پشتیبانی، محتوای عمومی و Django Admin است. منطق اجرا و مجوزها عمدتاً سمت Django است. مرورگر مستقیم از طریق Vite به Django proxy می‌شود و SSR نیز در build تولید می‌شود.

تست خودکارِ قابل‌اجرا سالم است: ۱۱۶ تست backend و ۲۶۲ تست frontend پاس شدند؛ TypeScript و build کلاینت و SSR موفق بود. `manage.py check`, بررسی migrationها و `pip check` نیز موفق شدند. اجرای کامل lint شکست خورد: ۵۸۰ خطای Prettier و ۴۰ هشدار Fast Refresh در ۲۷۵ فایل.

این نتیجه آماده‌بودن محلی از دید سورس و آزمون خودکار را نشان می‌دهد، نه یک سرویس محلی قابل‌استفاده: Vite روی `http://127.0.0.1:8080/` آماده‌شدن را اعلام کرد اما GET با timeout لغو شد؛ Django health در `http://127.0.0.1:8000/api/v1/health/` نیز پاسخ نداد. هیچ browser E2E انجام نشد. PostgreSQL برای تغییرات فعلی آزموده نشد و چهار تست مخصوص PostgreSQL در اجرای SQLite رد شدند.

**مرحله:** توسعهٔ B00–B12 در اسناد قبلی ادعا شده بود؛ این ممیزی مستقل تکمیل و محدودیت‌های پذیرش باقی است. staging امن یا تولید عمومی تأیید نمی‌شود. آزمون زندهٔ HTTP، PostgreSQL جاری، پنجره‌های مرورگری و تنظیمات زیرساختی هنوز لازم‌اند.

## چیزهایی که با شواهد جاری کار می‌کنند

- سیستم‌چک Django و سازگاری مدل‌ها با migrationها خطا نداشتند؛ SQLite فعلی با `PRAGMA quick_check=ok` سالم است.
- pytest روی پایگاه آزمون ایزوله: ۱۱۶ موفق، ۴ مورد PostgreSQL-only skipped. Vitest: ۲۶۲ موفق در ۱۸ فایل. `tsc --noEmit`, build و `pip check` موفق.
- در کد، احراز هویت OTP/رمز، APIهای مالک‌محور بیمار، فایل خصوصی، تخصیص/runner و پاسخ، اشتراک فردی/کلینیک، تخفیف، پشتیبانی و CMS وجود دارند؛ regressionهای backend و adapter پوشش می‌دهند.
- importer متن JSON را validate و preview می‌کند، با transaction و hash تکراری را تشخیص می‌دهد؛ Admin و management command از سرویس مشترک استفاده می‌کنند.
- فهرست فعلی SQLite دقیقاً ۱۳ ImportRecord با hash منطبق با هر ۱۳ فایل منبع دارد. هر ۱۳ نسخه draft و غیرقابل‌اجرا هستند.
- bundle اسکن‌شدهٔ همین build شامل رشته‌های مشخص adapterهای preview/source path/file name نبود؛ آزمون preview-mode نیز بخشی از suite است.
- production `check --deploy` با متغیرهای موقت و placeholder غیرمتصل PostgreSQL، کلید تصادفی موقتی و providerهای unavailable صفر هشدار داد. این فقط بررسی تنظیمات است، نه آزمون اتصال یا readiness.

## پیاده‌سازی‌شده اما تأییدنشده

- مراحل واقعی browser، session/CSRF از frontend، Admin مرورگری، SSR خام از HTTP، media proxy و همهٔ مسیرهای responsive به‌دلیل عدم پاسخ HTTP در این محیط تأیید نشده‌اند.
- اجرای PostgreSQL، locking هم‌زمانی جدید تخفیف/تمدید، و migrationهای جاری روی PostgreSQL مدرک تازه ندارند.
- setup محلی synthetic فقط در آزمون ایزوله گزارش شده است؛ در پایگاه مالک اجرا نشده و هیچ workflow پذیرشی روی دادهٔ فعلی آماده نیست.
- بخش‌های زیادی از public content و SEO دارای server loader و adapter هستند، اما HTML اولیهٔ واقعی از سرور جاری گرفته نشد.

## ناتمام یا محدودشده در کد

- نتایج ساخت‌یافتهٔ پایه در فهرست موجودند، اما endpointهای report detail، پاسخ‌ها، مقایسه و PDF بالینی تعریف نشده‌اند؛ adapterهای frontend fail-closed هستند.
- کلینیک summaryهای محدود read-only دارد؛ اسناد، اطلاعات تماس/جمعیت‌شناختی، پاسخ‌ها، report/PDF/comparison و عملیات mutation از مدیر کلینیک بسته‌اند.
- محتوای عمومی با مدل‌های مجزا و JSONField قابل ویرایش است، ولی برای testimonial، asset library و editorهای ساخت‌یافتهٔ homepage مدل‌های dedicated وجود ندارد؛ بخشی از کار نیازمند JSON دستی است.
- متن حقوقی، تنظیمات سایت، پلن‌ها و محتوای عمومی موجود در پایگاه فعلی صفر است؛ صفحات پویا برای نمایش محتوای مالک به records منتشرشده نیاز دارند.
- audit تازهٔ ESLint ۵۸۰ خطای قالب‌بندی و ۴۰ هشدار را یافت؛ lint gate سبز نیست.

## آمار جاری بدون دادهٔ شخصی

- SQLite محلی: ۲ حساب (یک platform superuser و یک psychologist)، یک دستهٔ ارزیابی، ۱۳ Assessment/AssessmentVersion/ImportRecord، ۵۱۰ پرسش و ۲٬۰۸۸ گزینه. هیچ patient، clinic، membership، plan، subscription، discount code، payment، assignment، ticket یا SiteSettings ثبت نشده است.
- ۱۳ منبع JSON UTF-8 معتبر؛ ۰ نامعتبر؛ ۱۳ فرم. تمام ۵۱۰ پرسش دارای `multi=false` و ۲٬۰۸۸ گزینه از نوع رشته‌اند. پرسش source id/type و فیلد تصویر ندارند. ۶۶ متن پرسش پس از trim و casefold تکرار شده‌اند؛ هیچ متن واقعی در گزارش بازنشر نمی‌شود.
- هیچ کدام از منابع منتشر یا assignable/executable نیستند. hash source و ImportRecord برابر است؛ این بررسی صحت علمی را اثبات نمی‌کند.

## معماری جاری

~~~mermaid
flowchart LR
  Browser[React + TanStack Start / RTL] -->|same-origin / Vite proxy| Django[Django + DRF + Django Admin]
  Django --> DB[(SQLite محلی / PostgreSQL مورد انتظار)]
  Django --> PrivateFS[private-media روی filesystem محلی]
  Django --> PublicFS[public media با route محدود]
  Django --> Outbox[notification outbox؛ بدون worker ارسال]
  Django -. تحلیل/نمره‌گذاری عمداً متصل نیست .-> Engine[موتور بیرونی خارج از محدوده]
~~~

Vite فقط `/api`, `/admin`, `/media/public` را به Django proxy می‌کند. frontend با TanStack file routes، React Query و Zod adapterها را دارد؛ fixtureها باید فقط در `import.meta.env.DEV` قابل‌بارگذاری باشند. backend شامل ده app است: accounts, assessments, assignments, content, core, notifications, organizations, patients, support و config.

## مسیر staging و تولید

- **اجرای محلی کد:** تنظیمات SQLite و دستورهای راه‌اندازی وجود دارد؛ همین میزبان به علت timeout socket قابل پذیرش مرورگری نیست.
- **Staging:** هنوز آمادهٔ تایید نیست تا PostgreSQL جاری، HTTP، HTTPS/proxy، session/CSRF، media، پشتیبان‌گیری و browser E2E روی محیط staging سنجیده شود.
- **تولید:** آماده نیست. legal/privacy/consent، assessment licensing/clinical review، WAF، malware scanning، storage/backup/retention، providerها، monitoring، data residency و rollback نیازمند تصمیم و زیرساخت‌اند.
- **میزبانی Netafraz:** سازگاری پلن خاص اثبات نشده؛ صفحهٔ رسمی میزبانی وب اطلاعات Linux/DirectAdmin و قابلیت‌های PHP/Perl/CGI را منتشر می‌کند اما در همان مشخصات از Django/ASGI/PostgreSQL چیزی نمی‌گوید. تا پاسخ فنی مکتوب ارائه‌دهنده، خرید پلن برای RavanCheck توصیه/تأیید نمی‌شود.

## یافته‌های پرخطر و موانع

- P1: اجرای جاری PostgreSQL و HTTP/browser ممکن نبود؛ چهار تست PG-only skipped و اتصال Vite-to-Django فاقد شواهد زنده است.
- P1: محدودسازی invalid runner token، OTP و contact در edge/proxy توزیع‌شده مستند نشده؛ rate limit درون‌برنامه جای WAF را نمی‌گیرد.
- P1: هیچ assessment منبعی علمی/بالینی تأیید یا executable نشده؛ تغییر آن بدون مجوز ممنوع.
- P2: malware scanning، storage پایدار و backup/restore عملیاتی وجود یا آزمون ندارد؛ قانونی و privacy منتشرشده در DB نیست.
- P2: local development outbox کد OTP را ۳۰۰ ثانیه در cache نگه می‌دارد. مسیر dev فقط در DEBUG و برای is_staff است، درحالی‌که Admin model policy بقیهٔ مدل‌ها superuser-only است؛ در شبکهٔ محلی محدود بماند.
- P2: ESLint با ۵۸۰ error / ۴۰ warning شکست می‌خورد. این ممیزی هیچ lint-formatting اصلاحی انجام نداد.
- PostgreSQL 100-pass، browser probes و completion criteria پیشین شواهد تاریخی‌اند؛ این گزارش آن‌ها را مدرک وضعیت جاری محسوب نمی‌کند.

## دسته‌بندی کلان تکمیل

ریزبندی هر دسته، شمارش requirement groupها و وضعیت‌ها در [02_FEATURE_COMPLETION_MATRIX.md](02_FEATURE_COMPLETION_MATRIX.md) است. در این بررسی ۲۸ معیار از ۴۰ با شواهد آزمون/داده تأیید شدند، ۱۰ معیار پیاده‌سازی‌شده اما تأییدنشده‌اند، و ۲ معیار جزئی‌اند. این آمار جایگزین readiness تولید نیست.

## منابع تکمیلی

گزارش جامع [12_MASTER_AUDIT_REPORT.md](12_MASTER_AUDIT_REPORT.md)، ماتریس [02_FEATURE_COMPLETION_MATRIX.md](02_FEATURE_COMPLETION_MATRIX.md)، امنیت [07_SECURITY_AND_PRIVACY_AUDIT.md](07_SECURITY_AND_PRIVACY_AUDIT.md)، تست‌ها [08_TEST_EXECUTION_REPORT.md](08_TEST_EXECUTION_REPORT.md) و راه roadmap [10_REMAINING_WORK_ROADMAP.md](10_REMAINING_WORK_ROADMAP.md).
