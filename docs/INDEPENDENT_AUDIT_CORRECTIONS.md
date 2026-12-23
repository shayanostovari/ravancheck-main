# گزارش اصلاحات ممیزی مستقل

تاریخ: ۱۰ دسامبر ۲۰۲۶ — فضای کار `D:\RavanCheck`

این سند ادامهٔ مستقیم وضعیت handoff قبلی است؛ فازهای B00–B12 از نو اجرا نشده‌اند. پایگاه SQLite موجود reset یا flush نشده و فایل‌های منبع ارزیابی تغییر نکرده‌اند. سرویس زنده یا provider خارجی استفاده نشده است.

## نتیجهٔ آزمون نهایی همین اصلاحات

- Backend روی SQLite: `116 passed, 4 skipped` با `pytest -q --tb=short`. چهار مورد به قابلیت‌های PostgreSQL وابسته‌اند.
- `manage.py check`: بدون ایراد.
- `manage.py makemigrations --check --dry-run`: `No changes detected`.
- مهاجرت‌های افزایشی assessment و organization روی SQLite موجود اعمال شدند؛ داده‌ها حفظ شدند.
- Frontend: `262 passed` در ۱۸ فایل؛ `bun x tsc --noEmit` موفق.
- Build کلاینت و SSR: موفق در اجرای نهایی قبل از افزودن صرفاً یک آزمون Vitest؛ کد runtime فرانت پس از build تغییر نکرد.
- PostgreSQL برای این اصلاحات قابل‌آزمایش نبود: تلاش قبلی میزبان برای bind به loopback با `Permission denied` متوقف شد؛ تکرار نشد. نتیجهٔ PostgreSQL قدیمی ۱۰۰ تست موفق، مربوط به پیش از این اصلاحات است و تأیید این تغییرات محسوب نمی‌شود.
- HTTP زنده و browser E2E: به‌علت timeout/محدودیت loopback تأیید نشده‌اند و دوباره امتحان نشدند.

## یافته‌ها و اصلاح‌ها

### ۱. entitlement اشتراک کلینیک برای روان‌شناس عضو

- **نقص و علت:** سرویس قبلی فقط `Subscription.owner=user` را می‌دید؛ اشتراک فعال کلینیک هرگز به روان‌شناس عضو entitlement نمی‌داد.
- **اصلاح:** `effective_entitlement` و `capabilities_for_user` مرجع واحد مجوزهای سمت Django شدند. اشتراک فردی فعال بر عضویت کلینیک اولویت دارد؛ عضویت غیرفعال، کلینیک غیرفعال، اشتراک منقضی یا چند عضویت فعال مبهم مجوز جدید نمی‌دهد. دورهٔ grace فقط مجوز نتیجهٔ قبلی/فایل تحلیل را نگه می‌دارد. مالکیت پرونده همچنان متعلق به روان‌شناس ایجادکننده است؛ مدیر کلینیک entitlement روان‌شناس نمی‌گیرد و API مدیریتی read-only باقی می‌ماند.
- **فایل‌ها:** `backend/organizations/services.py`, `backend/organizations/views.py`, `backend/patients/views.py`, `backend/assignments/views.py`.
- **آزمون:** چهار روان‌شناس مجزا زیر اشتراک کلینیک، چند عضویت مبهم، عضویت/کلینیک غیرفعال، انقضا و grace؛ آزمون‌های `organizations/tests.py` و `ClinicReadOnlyApiTests`.
- **نتیجه/محدودیت:** آزمون API/سرویس SQLite موفق. رفتار قفل هم‌زمان entitlement روی PostgreSQL برای این تغییر در این محیط تأیید نشده است.

### ۲. انتخاب اشتراک و چرخهٔ تمدید

- **نقص و علت:** جدیدترین رکورد بر اساس `created_at` انتخاب می‌شد؛ checkout معلق اشتراک فعال را می‌پوشاند. تاریخ شروع آینده هم می‌توانست اشتباهاً grace بگیرد. پرداخت تازه یا اقدام Admin می‌توانست دورهٔ پرداخت‌شدهٔ قبلی را قطع کند.
- **اصلاح:** انتخابگر، اشتراک فعال معتبر را مستقل از pending/failed/cancelled پیدا می‌کند؛ اشتراک زمان‌بندی‌شده `none` است و grace پیش از تاریخ پایان ندارد. پرداخت موفق زودهنگام از انتهای دورهٔ فعال موجود شروع می‌شود. اقدام Admin نیز حساب/کلینیک را قفل می‌کند و تمدید را پس از بیشینهٔ دورهٔ پرداخت‌شده زمان‌بندی می‌کند. API overview کلینیک نیز رکورد pending تازه را جایگزین entitlement فعال نمی‌کند.
- **فایل‌ها:** `backend/organizations/services.py`, `backend/organizations/views.py`, `backend/organizations/admin.py`.
- **آزمون:** pending جدید در کنار active فردی/کلینیکی؛ تاریخ آینده؛ checkout شکست‌خورده؛ تمدید پرداختی و تمدید Admin پس از انتهای دوره؛ `organizations/tests.py`.
- **نتیجه/محدودیت:** SQLite موفق. رفتار هم‌زمان تمدید/پرداخت روی PostgreSQL نیازمند اجرای دوباره روی میزبان دارای PostgreSQL است. سیاست هم‌پوشانی دادهٔ قدیمی محافظه‌کارانه است: entitlement با شروع دیرتر انتخاب می‌شود.

### ۳. کاتالوگ عمومی و تعداد سؤال نسخهٔ جاری

- **نقص و علت:** رکورد منتشرشده همیشه `available=true` می‌داد و شمارش سؤال‌ها چند نسخهٔ منتشرشده را جمع می‌کرد.
- **اصلاح:** دیده‌شدن عمومی از قابلیت اجرا جدا شد؛ `available` و `executionEligible` از دروازهٔ نسخه می‌آیند، `analysisReady` همیشه false است، و `questionCount` فقط از جدیدترین نسخهٔ منتشرشده محاسبه می‌شود. دادهٔ مصنوعی فقط در development مجاز است؛ ۱۳ assessment واردشده همچنان غیرقابل‌اجرا باقی می‌مانند.
- **فایل‌ها:** `backend/content/views.py`, `backend/assessments/models.py`, `frontend/src/services/workspace-api.ts` (از قبل `available` را به‌عنوان قابلیت اجرا مصرف می‌کرد؛ UI تغییر طراحی نداشت).
- **آزمون:** دو نسخهٔ منتشرشده با تعداد سؤال متفاوت؛ کاتالوگ نسخهٔ جاری و مقدار unavailable؛ `content/tests.py`.
- **نتیجه/محدودیت:** SQLite موفق؛ نمایش زندهٔ کاتالوگ از طریق proxy هنوز به علت محدودیت HTTP میزبان اثبات نشده است.

### ۴. آزمون مصنوعی و runner توسعه

- **نقص و علت:** راه مطمئن و تکرارپذیر برای ساخت دادهٔ synthetic وجود نداشت؛ مجوز بالینی هم نباید برای آزمون محلی دور زده شود.
- **اصلاح:** فرمان `setup_local_acceptance` به‌صورت صریح فقط در `DEBUG` و با `ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION` اجرا می‌شود. حساب‌ها بدون رمز قابل‌ورود ساخته می‌شوند، نقش/هویت حساب موجود تغییر نمی‌کند، planها پنهان و غیرقابل‌خرید می‌مانند، دادهٔ فرم با عنوان غیر‌بالینی ساخته می‌شود، و marker جداگانهٔ assessment/version فقط برای فرم `synthetic-acceptance-*` در development پذیرفته می‌شود. در production حتی flag فعال نیز کافی نیست. کد، نسخهٔ منتشرشده/قابل‌اجرا را در بر می‌گیرد؛ نسخه‌های واردشده دست‌نخورده‌اند.
- **فایل‌ها:** `backend/assessments/management/commands/setup_local_acceptance.py`, `backend/assessments/models.py`, `backend/assignments/models.py`, `backend/assignments/views.py`, `backend/content/views.py`, `backend/config/settings/base.py`, `backend/config/settings/development.py`, مهاجرت assessments `0007`.
- **آزمون:** اجرای دو‌بارهٔ فرمان در test DB، ایجاد یک تخصیص، GET runner بدون حساب بیمار، ثبت پاسخ، replay بدون submission دوم؛ رد اجرای فرمان خارج DEBUG؛ رد استفادهٔ مجدد از حسابی که marker مصنوعی ندارد؛ `assignments/tests.py`.
- **نتیجه/محدودیت:** آزمون کامل API در test DB موفق؛ فرمان روی پایگاه SQLite مالک اجرا نشده است، چون شمارهٔ synthetic از مالک دریافت نشده و به حساب موجود نباید متصل شود.

### ۵. proxy رسانهٔ عمومی

- **نقص و علت:** Vite فقط `/api` و `/admin` را proxy می‌کرد؛ URLهای Django زیر `/media/public/` در dev frontend route نمی‌شدند.
- **اصلاح:** فقط prefix `/media/public` به proxy Vite افزوده شد؛ private media ریشهٔ `/media/` عمومی یا proxy نشده است. خود Django همچنان فقط `MEDIA_ROOT/public`، پسوندهای مجاز و مسیر canonical را سرو می‌کند.
- **فایل‌ها:** `frontend/vite.config.ts`, `backend/content/views.py`.
- **آزمون:** تست‌های Django مسیر public image/PDF، traversal و جلوگیری از دسترسی به `patients/private/`؛ build frontend موفق.
- **نتیجه/محدودیت:** مرز Django تأیید خودکار شده؛ درخواست واقعی مرورگر از Vite به Django به دلیل loopback timeout تأیید نشده است.

### ۶. CSRF در setup محلی

- **نقص و علت:** نمونهٔ env فقط پورت 5173 را داشت، در حالی که Vite روی این workspace پورت 8080 اعلام کرده بود.
- **اصلاح:** `.env.example` originهای دقیق `localhost:8080` و `127.0.0.1:8080` را دارد؛ development همین دو origin دقیق را اضافه می‌کند. CSRF فعال است؛ wildcard یا خاموش‌کردن middleware اضافه نشده است.
- **فایل‌ها:** `backend/.env.example`, `backend/config/settings/development.py`, `backend/patients/tests.py`.
- **آزمون:** Django `Client(enforce_csrf_checks=True)` با Host `127.0.0.1:8000`: Origin 8080 و token معتبر موفق، Origin 5173 نامجاز رد می‌شود.
- **نتیجه/محدودیت:** آزمون CSRF مبتنی بر test client موفق؛ cookie/session واقعی از Vite proxy به علت HTTP میزبان اجرا/تأیید نشده است.

### ۷. کد تخفیف و redemption

- **نقص و علت:** رابط تخفیف وجود داشت اما adapter تولیدی پاسخ unavailable می‌داد و backend مبلغ تخفیف را همیشه خالی می‌ساخت.
- **اصلاح:** مدل Adminمحور کد یکتا، درصد/مبلغ ثابت، بازهٔ اعتبار، طرح‌های فردی مجاز، سقف مصرف؛ quote امضاشده و وابسته به کاربر/طرح؛ مبلغ صحیح integer؛ snapshot مبلغ پایه/تخفیف/پرداختی و کد روی transaction؛ redemption یکتا برای هر کد/حساب، در transaction پرداخت موفق و زیر قفل رکورد کد. clinic plan رد می‌شود. API فرانت‌اند به endpoint Django وصل شد.
- **فایل‌ها:** `backend/organizations/models.py`, `backend/organizations/admin.py`, `backend/organizations/views.py`, `backend/organizations/urls.py`, migrations `0004` و `0005`, `frontend/src/services/subscription-api.ts`, آزمون‌های organizations و `frontend/src/test/subscription.test.ts`.
- **آزمون:** تخفیف ۲۰٪، مبلغ پایه/نهایی snapshot، redemption یکتا و callback تکراری؛ طرح نامجاز؛ adapter فرانت‌اند POST می‌زند و quote امضاشده را parse می‌کند.
- **نتیجه/محدودیت:** SQLite API و frontend tests موفق. قفل/رقابت سقف مصرف در PostgreSQL پس از این اصلاحات آزموده نشده است. سیاست فعلی: هر کد برای هر حساب فقط یک بار، خالی‌بودن eligible plans یعنی همهٔ طرح‌های فردی `discount_eligible`، گردکردن درصد به پایین، مبلغ ثابت از قیمت بیشتر نمی‌شود؛ تصمیم‌های تجاری دیگری در `docs/unresolved-decisions.md` ثبت شوند.

### ۸. پیوند ارزیابی بیمار

- **نقص و علت:** در نبود `PUBLIC_SITE_URL`، پاسخ تخصیص مسیر نسبی `/assessment/...` می‌داد و برای اشتراک‌گذاری کافی نبود.
- **اصلاح:** لینک absolute ساخته می‌شود؛ در development، فقط Origin دقیقاً trusted (8080) استفاده می‌شود، سپس `PUBLIC_SITE_URL` یا origin معتبر Django fallback است. token فقط hash در DB دارد و listing آن را بازسازی نمی‌کند؛ هیچ لینک موجود خودکار باطل نمی‌شود.
- **فایل‌ها:** `backend/assignments/views.py`, `backend/assignments/tests.py`.
- **آزمون:** absolute URL با Origin محلی trusted، hash-only، عدم بازسازی در listing، و کارکرد لینک صادرشده پس از پایان اشتراک مالک.
- **نتیجه/محدودیت:** Django test-client موفق؛ تحویل URL در مرورگر/میزبان واقعی تأیید نشده. بازیابی بعدی توکن بدون متن خام ممکن نیست؛ جایگزینی آگاهانهٔ لینک pending با ابطال قبلی، تغییر محصول جداگانه است.

### ۹. Admin نسخه، سؤال و گزینه

- **نقص و علت:** نسخهٔ جدید از Admin قابل‌افزودن نبود؛ جایگاه مبدأ read-only برای سؤال/گزینهٔ تازه مقدار خودکار نداشت.
- **اصلاح:** action مالک‌محور «ساخت نسخهٔ پیش‌نویس بعدی» نسخه/سؤال/گزینه را بدون تغییر نسخهٔ قبلی clone می‌کند و source IDs/positions را نگه می‌دارد. فرم‌ست‌ها برای آیتم تازه source position/order بعدی را اختصاص می‌دهند. نسخهٔ منتشرشده/بازنشسته همچنان immutable است؛ تصاویر به path ذخیره‌شده ارجاع دارند و فایل قبلی حذف یا بازنویسی نمی‌شود.
- **فایل‌ها:** `backend/assessments/admin.py`, `backend/assessments/tests.py`.
- **آزمون:** Django Admin test client action، بررسی نسخهٔ قبلی، clone، حفظ جایگاه‌های مبدأ، نمایش و ذخیرهٔ سؤال و گزینهٔ تازه در فرم‌ست‌های همان Admin.
- **نتیجه/محدودیت:** آزمون Admin/test-client موفق؛ بازبینی دستی مرورگر Admin انجام نشده است. انتشار برای کاتالوگ هنوز مجوز بالینی نمی‌دهد.

### ۱۰. مهاجرت‌ها، handoff و پذیرش

- **اصلاح:** مهاجرت افزایشی `assessments.0007` و `organizations.0004–0005` روی SQLite موجود اعمال شد. شمارش دادهٔ موجود پس از migration: ۱۳ import/form/version، ۵۱۰ سؤال، ۲٬۰۸۸ گزینه، صفر `is_clinically_executable` و صفر `is_development_executable`. setup و run commands در `docs/development-setup.md` و راهنمای فارسی در `docs/MANUAL_ACCEPTANCE_TESTS.md` ثبت می‌شوند.
- **نتیجه/محدودیت:** `check`, migration check و کل suite SQLite موفق‌اند. ۴ مورد PostgreSQL-only ردشدند؛ PostgreSQL جدید در این میزبان قابل bind نیست. سرویس backend/frontend در این workspace پاسخ HTTP ندادند؛ مرورگر E2E و integration proxy تأیید نشده‌اند.

## مسائل باز

- اجرای همین migration/test set روی PostgreSQL پس از این تغییرات و بررسی رقابت redemption/renewal.
- اجرای backend/frontend و درخواست health/API/media از HTTP محلی در میزبانی که loopback را محدود نکند؛ سپس آزمون دستی browser طبق `docs/MANUAL_ACCEPTANCE_TESTS.md`.
- اجرای `setup_local_acceptance` در DB مالک فقط با شماره‌های synthetic تازه و مورد تأیید مالک؛ اجرای آن در این نوبت عمداً انجام نشد.
- distributed rate limiting/WAF، malware scan، policy/legal approval، live providers و production deployment هنوز خارج از آماده‌بودن محلی‌اند.
