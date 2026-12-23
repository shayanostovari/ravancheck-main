# گزارش فاز ۱ — یکپارچه‌سازی واقعی و پذیرش محلی RavanCheck

**تاریخ بررسی:** ۱۷ دسامبر ۲۰۲۶، Asia/Tehran  
**ریشهٔ پروژه:** `D:\RavanCheck`  
**دامنه:** بررسی و آماده‌سازی محلی فاز ۱؛ بدون شروع فاز ۲، deployment یا اتصال سرویس زنده.

## Supplemental verification after B10–B12 (2026-12-23)

This addendum updates the historical 2026-12-17 evidence without changing its original results. Later local work has since completed real browser/API integration and local Node SSR checks:

- B10 synthetic browser acceptance covered registration/login/logout, profile, patient create/edit, assignment and non-clinical submission/result availability, support, session refresh/direct routes, and cross-owner/clinic role boundaries. See the B10 section in `docs/test-results.md` for exact cases and results.
- B11 used a stable local Django listener and disposable PostgreSQL data with the production Node SSR artifact. Raw HTTP verified public content and route-specific SEO, noindex/robots/sitemap behavior, authenticated dashboard hydration and hard refresh; dashboard patient data was absent from unauthenticated initial HTML. See the B11 section in `docs/test-results.md`.
- Latest automated evidence: disposable PostgreSQL backend **170/170**, frontend **282/282**, TypeScript/build, Django system check and migration consistency pass. The later B12 SQLite-only suite recorded **166 passed / 4 PostgreSQL-only skipped**.
- Phase 1 build safety was subsequently improved: default frontend build scripts now set `NITRO_PRESET=node-server` and fail closed if the shared SSR output is in use. The process-safety suite passed 5/5; full Vitest 282/282 and TypeScript passed. A non-writing preflight detected the owner-restored Node SSR process and refused to replace its artifact; the production build was intentionally not run.
- The new wrapper itself has not yet produced a fresh artifact because the running Node process correctly blocks writes. The prior explicit Node-server build evidence remains valid for that earlier build, not for the wrapper change.
- Current B12 manual acceptance remains open and is not inferred complete from this Phase 1 update: full keyboard/screen-reader review, in-app API failure recovery, and a repeatable performance baseline remain pending. The owner-reported local Node SSR restoration is newer than the stale-runtime incident documented in B12; no B12 audit or runtime restart is performed by this addendum.
- The assessment catalog fixture exclusion and missing editorial CMS seed are documented separately. No clinical content, prices, legal copy, scoring or public seed data were invented.

## خلاصهٔ وضعیت

تنظیمات preview در فایل محیط توسعه خاموش شد، از SQLite قبل از تغییرات داده‌ای نسخهٔ پشتیبان خصوصی تهیه شد و فرمان موجود `setup_local_acceptance` داده‌های synthetic را ساخت. وضعیت پایگاه با اتصال read-only بازشماری شد. regressionهای منتخب backend و frontend، بررسی TypeScript و build کلاینت/SSR اجرا شدند.

موفقیت خودکار لایه‌های Django و frontend تأیید شده است؛ اما چون درخواست HTTP از sandbox به loopback timeout شد و دسترسی برنامه‌ای به تب‌های Chrome نیز timeout داد، یکپارچگی زندهٔ HTTP بین مرورگر → TanStack Start → Django را نمی‌توان تأییدشده اعلام کرد. مرورگر in-app صفحهٔ authenticated Django Admin را نمایش داد، ولی این مشاهده به‌تنهایی مسیر dashboard یا API را اثبات نمی‌کند.

این نتیجه **آمادگی توسعهٔ محلی با دادهٔ آزمایشی** است، نه پذیرش کامل end-to-end و نه آمادگی تولید.

## تأیید تغییرات موجود و ایمنی داده

- `frontend/.env.development` اکنون `VITE_PREVIEW_MODE`, `VITE_USE_MOCK_DATA`, `VITE_DASHBOARD_PREVIEW`, `VITE_CLINIC_PREVIEW`, `VITE_RUNNER_PREVIEW` و `VITE_AUTH_PREVIEW` را روی `false` دارد؛ تنها فایل‌های env موجود `.env.development` و `.env.example` هستند. متغیر override هم‌نام در Process/User/Machine محیط فعلی پیدا نشد. Vite برای بارگذاری env جدید باید restart شود.
- پیش از اجرای setup، از `backend/db.sqlite3` با SQLite online backup نسخهٔ خصوصی گرفته شد: `backend/.local-private-backups/db.sqlite3-before-phase1-20261217.sqlite3`. `PRAGMA quick_check` روی backup برابر `ok` بود. پوشه در `backend/.gitignore` نادیده گرفته می‌شود. هیچ reset/flush یا migration روی دادهٔ مالک انجام نشد.
- هیچ فایل منبع ارزیابی تغییر نکرد. شمار موجودی اصلی: ۱۳ واردسازی کامل، ۱۳ assessment/نسخه، ۵۱۰ پرسش و ۲٬۰۸۸ گزینه.
- هیچ password برای حساب‌های مصنوعی ساخته یا در گزارش ذخیره نشده است. حساب‌های موجود پیش از setup دست‌نخورده‌اند.

## دادهٔ پذیرش مصنوعی در SQLite

بازشماری read-only و بررسی ORM نشان داد:

| نوع داده | وضعیت فعلی |
|---|---:|
| حساب synthetic روان‌شناس | ۱، فعال |
| حساب synthetic مدیر کلینیک | ۱، فعال |
| حساب synthetic روان‌شناس عضو کلینیک | ۴، فعال |
| بیمار مصنوعی متعلق به روان‌شناس پذیرش | ۱ |
| subscription فردی/کلینیکی synthetic | ۲، هر دو active و plan هر دو مخفی و unavailable |
| عضویت روان‌شناس در کلینیک synthetic | ۴، فعال |
| assessment فنی غیر‌بالینی جدا از corpus واردشده | ۱ |
| پرسش/گزینهٔ assessment فنی | ۳ / ۶ |
| assignment/submission در پایگاه مالک | ۰ / ۰ |

ارزیابی فنی در category مخفی است؛ خود assessment برای اجرای محلی منتشر و `is_development_executable` شده، فقط به‌دلیل `DEBUG` و نشانگر fixture. این فرم صرفاً متون/گزینه‌های نمایشی دارد و scoring، تحلیل یا نتیجهٔ بالینی تولید نمی‌کند. هر ۱۳ نسخهٔ واردشده همچنان `draft` و غیرقابل اجرا هستند. مجموع جدول‌ها اکنون شامل ۱۴ assessment، ۱۴ نسخه، ۵۱۳ پرسش و ۲٬۰۹۴ گزینه است؛ ۶ گزینهٔ اضافه متعلق به fixture فنی است.

## نتایج آزمون واقعی همین اجرا

| بخش | نتیجه | فرمان/شاهد |
|---|---|---|
| Django check | موفق، بدون issue | `manage.py check` با تنظیم development |
| Backend regressionهای حساب، بیمار، assignment/runner، سازمان و CMS | **۷۷ passed، ۳ skipped، exit 0** | `.venv/Scripts/python.exe -m pytest accounts/tests.py patients/tests.py assignments/tests.py organizations/tests.py content/tests.py -q --tb=short`؛ DB آزمون ایزولهٔ pytest/SQLite |
| Frontend regression هدفمند | **۱۶۹ passed در ۹ فایل، exit 0** | Vitest برای preview mode، auth، runner، clinic، dashboard API، dynamic/public content و subscription |
| TypeScript | موفق، exit 0 | `bun x tsc --noEmit` |
| Build کلاینت و SSR | موفق، exit 0 | `bun run build` با flagهای preview خاموش؛ تنها پیام اطلاع‌رسانی `vite-tsconfig-paths` داشت |
| SQLite یکپارچگی و backup | موفق | `PRAGMA quick_check=ok` برای DB فعلی و backup؛ اندازهٔ backup 1,495,040 بایت و SHA-256 برابر `ad60434e371cb0385496b526892918e2f061b04c011e80a4c4fbc4c5e30a8ff2` |
| وضعیت migration SQLite | موفق | `manage.py migrate --check` و `makemigrations --check --dry-run`؛ هیچ migration اجرا نشد و model drift یافت نشد |
| PostgreSQL | در این فاز اجرا نشد | ۳ آزمون PostgreSQL-only در SQLite رد شدند. محدودیت bind به loopback از ممیزی پیشین ثبت شده؛ تلاش تکراری انجام نشد. نتایج تاریخی PostgreSQL قدیمی‌اند و برای کد فعلی تأیید محسوب نمی‌شوند. |
| lint کامل | این فاز اجرا نشد | ممیزی پیشین آن را به‌علت خطاهای formatting موجود قرمز ثبت کرده است؛ در این فاز کد frontend تغییر نکرد. |

یک اجرای مقدماتی pytest با تحمیل `DJANGO_SETTINGS_MODULE=config.settings.development`، ۱۰ تست OTP را به‌علت پاسخ `503` شکست داد. این تست‌ها نیازمند `config.settings.test` با SMS provider آزمایشی هستند؛ اجرای بعدی با تنظیم درست ۷۷ پاس شد. تنظیم development عمداً SMS provider درون‌حافظه‌ای محلی دارد؛ هیچ سرویس پیامکی متصل نشد.

## پوشش رفتارها و مرز شواهد

### آزموده‌شده در backend test database

- OTP/ورود و ساخت session، ثبت‌نام با context تأییدشده، بازیابی رمز و رد OTP منقضی/تکراری.
- ایجاد/ویرایش بیمار و جداسازی مالک؛ منع دسترسی مدیر کلینیک به پروندهٔ مستقل روان‌شناس.
- idempotency و collision refusal فرمان fixture؛ ایجاد assignment فنی، تولید token یکتا/یک‌باره بدون ذخیرهٔ خام، completion، نگه‌داری پاسخ‌ها و رد submit تکراری.
- subscription entitlement، پایان اعتبار و حفظ/سلب قابلیت‌ها؛ entitlement کلینیک بدون انتقال مالکیت پرونده.
- دسترسی مدیر کلینیک فقط خواندنی/حذف‌اطلاعاتی و منع دسترسی روان‌شناس به aggregate یا directory کلینیک.
- ویرایش CMS در Django Admin test client و مشاهدهٔ مقدار منتشرشده در API عمومی؛ قرارداد مصرف dynamic content در frontend tests.

### تأیید زنده یا DB مالک نشده

- پاسخ واقعی HTTP از Vite proxy به Django و payloadهای API در مرورگر.
- ورود/ثبت‌نام مرورگری با حساب روان‌شناس مصنوعی، ساخت assignment در DB مالک و طی کردن runner واقعی از لینک.
- اثبات تغییر CMS در Admin همان پایگاه و مشاهدهٔ تغییر در homepage مرورگر.
- PostgreSQL جاری، migrationهای آن و رفتار قفل همزمانی.

بنابراین موارد گروه اول فقط **در تست ایزوله** تأییدند. هیچ assignment واقعی در DB مالک ایجاد نشده و token/link واقعی‌ای برای گزارش وجود ندارد.

## شواهد مرورگر و HTTP

- صفحهٔ `http://127.0.0.1:8000/admin/` در in-app browser به‌صورت صفحهٔ Django Admin واردشده مشاهده شد؛ اطلاعات هویتی نشست در این گزارش ذکر نمی‌شود.
- درخواست‌های Python به `127.0.0.1:8000` از sandbox timeout شدند. خواندن state پنجرهٔ Chrome نیز timeout شد و از تکرار همان عملیات صرف‌نظر شد.
- به همین علت پاسخ health/API از shell sandbox و رسیدن route به frontend/server proxy در این اجرا تأیید نشدند. به تکیه بر عنوان تب‌ها یا build، HTTP موفق ادعا نمی‌شود.
- پس از تغییر `.env.development`، سرور Vite موجود باید restart شود تا flagهای جدید اعمال شوند. تست و build تازه از فایل با flagهای خاموش استفاده کردند، اما env داخل process زندهٔ مالک از sandbox قابل خواندن نیست.

## وضعیت PostgreSQL و migration

پایگاه عملیاتی محلی این فاز SQLite است. `quick_check` موفق بود و migration اجرا یا دستکاری نشد. سه تست PostgreSQL-only در اجرای SQLite skipped شدند. طبق شواهد ممیزی قبلی، سرویس PostgreSQL نصب بوده ولی host اجازهٔ bind به loopback نداده است؛ اکنون آن تلاش را تکرار نکردیم. اجرای migration/concurrency با یک cluster disposable و bind مجاز، پیش‌نیاز رفع این محدودیت است. پایگاه اصلی موجود را به PostgreSQL تغییر ندهید برای این پذیرش.

## آماده‌سازی مرورگر مالک

### راه‌اندازی

در PowerShell پنجرهٔ اول:

```powershell
cd D:\RavanCheck\backend
$env:DJANGO_SETTINGS_MODULE = 'config.settings.development'
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

در پنجرهٔ دوم، Vite را پس از خاموش‌شدن flagها از نو اجرا کنید:

```powershell
cd D:\RavanCheck\frontend
$env:DJANGO_ORIGIN = 'http://127.0.0.1:8000'
bun run dev -- --host 127.0.0.1
```

URL frontend را فقط از خط `Local:` که Vite در همان terminal چاپ می‌کند بردارید؛ این گزارش port frontend پاسخ‌گو را از sandbox تأیید نکرده است. health backend: `http://127.0.0.1:8000/api/v1/health/`؛ Admin: `http://127.0.0.1:8000/admin/`. برای توقف هر دو process در پنجرهٔ خودشان `Ctrl+C` بزنید؛ برای restart همان دو فرمان را دوباره اجرا کنید. SQLite موجود استفاده می‌شود؛ `migrate`/reset در این فاز لازم نیست.

### رمز development و OTP

اکانت‌های synthetic بدون password هستند. برای فهرست محلی نقش/شماره‌های synthetic، در پنجرهٔ backend:

```powershell
.\.venv\Scripts\python.exe manage.py shell -c "from accounts.models import User; print(*User.objects.filter(last_name='مصنوعی').values_list('mobile','role'), sep='\n')"
```

برای حسابی که خودتان انتخاب می‌کنید، password یکتای توسعه را به‌شکل تعاملی تنظیم کنید؛ password در command line یا سند ثبت نشود:

```powershell
.\.venv\Scripts\python.exe manage.py changepassword <شماره-حساب-مصنوعی>
```

OTP محلی با provider **درون‌فرایندی development** در cache موقت ۵ دقیقه‌ای می‌ماند؛ SMS ارسال نمی‌شود. بعد از درخواست OTP از فرم، شناسهٔ `challengeId` را از پاسخ همان درخواست ببینید. در همان مرورگر که Admin آن backend را وارد کرده، درخواست محافظت‌شدهٔ `GET /api/v1/auth/dev/otp/<challengeId>/` کد را فقط برای `IsAdminUser` در `DEBUG` می‌دهد. این مسیر برای development است؛ آن را در production فعال نکنید. پاسخ dev OTP را به دیگران نفرستید.

### آزمون واقعی API در مرورگر

1. ابتدا صفحهٔ Admin را باز کنید و در زبانه‌ای دیگر صفحهٔ frontend چاپ‌شده توسط Vite را باز کنید.
2. در DevTools → Network، گزینهٔ Preserve log را روشن کنید؛ homepage را reload کنید. درخواست به `/api/v1/public/content/` باید در همان browser profile برگردد. تأیید کنید که صفحهٔ «بدون محتوای CMS» همان پاسخ واقعی API را منعکس می‌کند؛ fixture preview ظاهر نشود.
3. Admin → «مدیریت محتوای سایت» را باز کنید. محتوای **فقط synthetic و آشکارا توسعه‌ای** را اضافه/ویرایش کنید و در همین محیط محلی منتشر کنید؛ سپس homepage را reload و همان تغییر را ببینید. دادهٔ واقعی/کپی تبلیغاتی واقعی وارد نکنید.
4. از `/register` فقط با مشخصات synthetic ثبت‌نام کنید؛ OTP محلی را با روش بالا دریافت کنید. تأیید ثبت‌نام نباید خودکار کاربر را وارد کند. سپس `/login` را با همان حساب آزمایش کنید و در صورت نیاز Password Recovery را با همین OTP development انجام دهید. در Network باید endpointهای `/api/v1/auth/*` و `/api/v1/dashboard/overview/` یا APIهای مربوطه پاسخ JSON واقعی داشته باشند. 401/403/503 را به‌عنوان موفقیت تلقی نکنید.
5. بیمار مصنوعی موجود را از فهرست dashboard باز کنید؛ برای جلوگیری از duplicate، دوباره fixture command اجرا نکنید. فرم ارجاع باید فقط assessment محلی «فرم فنی غیر بالینی پذیرش محلی» را اجازه دهد. ۱۳ assessment اصلی باید در دسترس runner قرار نگیرند.
6. ایجاد یک assignment تست، لینک tokenدار را یک بار نمایش می‌دهد. آن را فقط در پنجرهٔ توسعه نگه دارید، باز کنید و به هر ۳ سؤال گزینهٔ synthetic بدهید. پس از ارسال، پاسخ‌های ثبت‌شده/وضعیت نهایی باید دیده شوند و ارسال دوباره رد شود. این کار یک assignment/submission مصنوعی جدید در DB مالک می‌نویسد؛ فقط در صورتی انجام دهید که برای پذیرش خودتان آن write را می‌خواهید.
7. با مدیر کلینیک وارد شوید و aggregateهای مجاز را ببینید. تلاش برای patient CRUD، خواندن پرونده/پاسخ فردی یا اقدام بالینی باید 403/404 شود. در حساب روان‌شناس عضو، فقط دادهٔ متعلق به همان حساب باید دیده شود؛ عضویت کلینیک مالکیت پرونده‌ها را منتقل نمی‌کند.
8. در آزمون renewal/checkout، فقط simulator توسعه را استفاده کنید؛ transaction خارجی یا پرداخت واقعی انجام ندهید. subscriptionهای fixture مخفی و unavailable برای فروش عمومی هستند.

## محدودیت‌ها و موارد خارج از دامنه

- موتور تحلیل روان‌شناختی عمداً متصل نیست؛ هیچ score، diagnosis، توصیه یا نتیجهٔ ساختگی ارائه نمی‌شود.
- ۱۳ ارزیابی منبع نیازمند تأیید بالینی/مجوزی‌اند و عمداً draft/غیرفعال باقی مانده‌اند.
- SMS و gateway پرداخت واقعی وصل نیستند؛ تنها OTP development محلی و مسیر checkout آزمایشی وجود دارد.
- PostgreSQL جاری، proxy HTTP و browser E2E کامل نیازمند اجرای محلی خارج از sandbox هستند.
- محدودسازی abuse در edge/WAF، malware scanning فایل، تصمیم‌های retention/licensing/consent و تنظیمات domain/production بیرون از این فازند.

## نتیجه

فاز ۱ در حد امن و قابل انجام از workspace تکمیل شد: preview خاموش، DB backup گرفته‌شده، fixtureهای واضح synthetic آماده، regressionهای هدفمند سبز و build/types موفق. بخش‌های owner-browser و PostgreSQL که به دسترسی loopback/host نیاز دارند **باز و تأییدنشده** می‌مانند. راهنمای مرحله‌ای در این سند را از Windows PowerShell و مرورگر واقعی اجرا کنید؛ شکست HTTP یا auth را گزارش کنید و آن را موفق ثبت نکنید.
