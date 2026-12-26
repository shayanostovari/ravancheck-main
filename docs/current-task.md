# وضعیت جاری پذیرش مالک

## Checkpoint — Phase 1 technical completion and next step — 2026-12-23

- The local Phase 1 catalog-management system is complete; the Admin source/license/clinical-review metadata gap was fixed and covered by focused tests.
- Current records identify no further independent code-only product phase. B12 still needs manual API/network-recovery and accessibility acceptance; assessment content, rights and clinical validation, business policy, real providers, and production operations require owner input or an external service.
- This checkpoint does not complete the overall goal or close B12. No clinical, payment, SMS, or unapproved content capability was enabled.

## Phase 1 — source and scientific-review metadata in Django Admin — 2026-12-23

- Confirmed gap: `Assessment.scientific_metadata` was not editable in the Admin form or fieldsets.
- The owner-only Admin now exposes a source-reference list and separate licensing and clinical-review JSON objects, validates their shapes, and preserves unknown legacy keys. These fields do not change publication or clinical execution state.
- Focused results: assessment/Admin and public-isolation backend tests **34 passed, 1 skipped, 0 failed** with an in-memory DB and temporary media; frontend catalog **20/20 passed**. The skip is PostgreSQL row-lock concurrency on SQLite.
- No migration, persistent database, existing media, or live service was changed. Complete real content and rights/clinical approval remain owner inputs.

## Phase 1 acceptance matrix reconciliation — 2026-12-23

- Updated acceptance criteria 7 and 31–33 with later B10/B11 local Django-backed SSR evidence, including public HTML, metadata, noindex/robots/sitemap and private response behavior. Updated rows 36–37 to the latest recorded backend/frontend suite counts (PostgreSQL 170/170; frontend 282/282) and retained the later SQLite result (166 pass / 4 PostgreSQL-only skips).
- Added a dated addendum to the original Phase 1 report; its 2026-12-17 limitations remain as historical evidence. This documentation reconciliation did not repeat B12 checks or run tests.
- Phase 1 foundation checks were run with `DJANGO_SETTINGS_MODULE=config.settings.test` and database URL variables empty: `manage.py check` passed with no issues; `makemigrations --check --dry-run` reported no changes. No migration or database write was performed.
- Owner reports the local Node SSR artifact was restored. Remaining B12 manual criteria remain pending and were not treated as pass.

## Phase 1 Node SSR build safety — 2026-12-23

- Updated `vite.config.ts` to honor `NITRO_PRESET` and retained compatibility with the earlier `RAVANCHECK_NITRO_PRESET` variable. `bun run build` and `build:dev` now go through a cross-platform wrapper that sets `NITRO_PRESET=node-server` and refuses to overwrite an `.output/server/index.mjs` in use by a Node process.
- Added five process-detection/parsing regression tests and wired them into `bun run test`. Full Vitest remains 282/282; Node guard tests passed 5/5; `tsc --noEmit` passed; changed files passed `node --check`.
- `bun run build --preflight-only` safely refused to proceed because Node SSR PID 7996 is using the current output. No build was started and no artifact was replaced. This confirms the protection on the owner-restored live process without re-running B12 acceptance.

## Owner update — local Node SSR restored (2026-12-23)

- The owner reports the local Node SSR environment was restored. Root cause: a default build replaced the `node-server` artifact with a Cloudflare module artifact while an SSR process used the shared output.
- Future local SSR builds must explicitly set `NITRO_PRESET=node-server` and must not overwrite an artifact used by a running process.
- Per owner instruction, this restoration is recorded as owner-reported; no repeat B12 audit or process/runtime verification was performed. Remaining B12 keyboard/assistive-technology, API error/recovery, session/cache and performance acceptance items remain pending.

## Checkpoint and next action — 2026-12-23

- The requested local Phase 1 build-safety work is implemented and its automated checks passed. The owner-restored `.output` was protected from replacement; the non-writing preflight detected a Node process reference and did not launch a build. This is not an SSR health check.
- B00–B11 have prior local implementation evidence in the roadmap. Do not restart or re-audit them. B12 remains open only for the already-recorded owner/browser acceptance items; they are pending and were not repeated here.
- Remaining customer-readiness backlog items depend on approved clinical/licensed content, legal/privacy terms, business policy, provider selection, or operational/security ownership. No further independent code-only product phase is currently unblocked by the recorded requirements. Resume with B12 manual acceptance when the owner is ready, or with a separately approved backlog item when its required decisions/materials are available.
- No VPS, deployment, persistent database, container, image, volume, Git commit, or Git push was touched.

## Phase 0 focused network check — 2026-12-23

- Against the owner-running local app, login loaded and the browser observed `GET /api/v1/public/content/` and `GET /api/v1/auth/context/` returning HTTP 200.
- A controlled browser offline reload produced `ERR_INTERNET_DISCONNECTED`. After resetting the tab's emulated network online, a fresh localhost tab loaded the homepage. Browser Use blocked navigation from the original internal error page; same-tab and application-level retry/recovery remain pending.
- Ran a production `node-server` client+SSR build in isolated `D:\RavanCheck\.local-build-isolated-phase1`; build exited 0 and produced `.output/server/index.mjs` without writing the active `frontend/.output`. The environment rejected cleanup of the temporary clone, which remains for owner review.
- This was limited to the pending outage check and isolated build; no other B12 criteria were re-audited.

## اصلاح محدود asset برند و آزمون‌های رگرسیون B12، ۲۳ دسامبر ۲۰۲۶

- 404 تأییدشدهٔ لوگو به ارجاع JSON به مسیر موقت `__l5e/assets-v1` مربوط بود. manifest اکنون از favicon واقعی و محلی `/favicon.png` استفاده می‌کند (۵۸۰۲ بایت، `image/png`). runner نیز در صورت شکست تصویر به نشان متنی خنثی می‌رود؛ حفاظت fixture، API، مجوز، CSRF و احراز هویت تغییری نکردند.
- آزمون regression asset به `phase10.test.ts` اضافه/اصلاح شد؛ suite کامل frontend **282/282** در ۱۹ فایل پاس شد. `tsc --noEmit` محلی، build تولیدی client+SSR، Django `check` و `makemigrations --check --dry-run` همگی موفق شدند. `GET /favicon.png` از listener موجود `127.0.0.1:8080` پاسخ 200 با `image/png` و ۵۸۰۲ بایت داد.
- lint هدفمند فایل‌های تغییرکرده خطا نداشت و یک هشدار موجود Fast Refresh نشان داد. lint کامل مخزن ناموفق است: ۶۷۴ خطای قالب‌بندی و ۴۰ هشدار در سطح پروژه؛ برای پرهیز از قالب‌بندی گستردهٔ نامرتبط، فقط دو فایل هدف lint شدند.
- تست مرورگر در حالت شبکهٔ عادی یک جست‌وجوی کاملاً synthetic به `/api/v1/patients/?page=1&sort=recent&search=nonexistent-b12-check` فرستاد؛ پاسخ 200 و empty state «مراجعی با این مشخصات پیدا نشد» نمایش داده شد. تلاش Offline بعدی request شکست‌خورده ایجاد نکرد؛ No throttling تأیید و نشست مرورگر حفظ شد. این مورد خطای API را پاس نمی‌کند.
- **وضعیت تاریخی پیش از بازیابی مالک:** build تولیدی هنگام اجرای Node SSR روی پورت 8082، همان `frontend/.output` را جایگزین کرد. صفحهٔ مرورگر پس از بارگذاری مجدد خطای chunk نشان داد؛ Node قدیمی PID 18468 زنده بود و یک chunk قدیمی از پاسخ مستقیم 404 گرفت. Django روی 8000 و proxy روی 8080 زنده ماندند و تغییری در DB نشد. تلاش ابزار برای راه‌اندازی مجدد فقط Node اجرا نشد؛ هیچ processی در آن تلاش stop نشد. مالک بعداً بازیابی Node SSR را گزارش کرد؛ دستور نیاز به restart فقط مربوط به وضعیت آن زمان بود و اکنون به‌عنوان اقدام لازم ثبت نمی‌شود.
- backend source تغییر نکرد؛ برای regression، کل suite با SQLite درون‌حافظه‌ای و متغیرهای DB خالی اجرا شد: **166 پاس، 4 PostgreSQL-only skip**. چهار مورد در اجرای قبلی PostgreSQL دورریختنی **170/170** پاس شده‌اند. دیتابیس توسعه و listener مرورگر restart نشدند.
- B12 همچنان باز است: پیمایش کامل صفحه‌کلید/فناوری کمکی، خطا و بازیابی API درون برنامه و latency baseline تکرارپذیر هنوز اثبات نشده‌اند. خالی‌بودن کاتالوگ fixture و CMS همان دلایل قبلی را دارد و هیچ داده یا فیلتر امنیتی تغییر نکرد.

## B12 runtime recheck — 2026-12-23

- Read-only process inspection confirms Node PID 18468 is still executing `frontend/.output/server/index.mjs` and listening on `127.0.0.1:8082`; the local proxy remains on 8080 and Django on 8000. Current `.output/public/assets` contains new hashed chunks, while Chrome still requests chunks from the prior manifest. A representative old chunk request returned HTTP 500 through both 8080 and 8082.
- The real Chrome page is currently stuck at the authenticated account loading state; DevTools Network shows repeated 500 responses for old JS/CSS chunks. This is a stale running Node artifact/runtime mismatch, not a confirmed application API defect. No service was restarted and no DB or account data was changed.
- A fresh read-only GET to `/api/v1/public/content/` returned HTTP 200 with zero homepage sections, assessments, categories, plans, and header/footer navigation. The synthetic assessment remains intentionally excluded by its hidden category and non-DEBUG fixture filter. No CMS seed or publication change was applied.
- A separate read-only ORM check against the local development SQLite database (`backend/db.sqlite3`) confirmed `SiteSettings=0`, `PublicPage=0` (including published pages), visible navigation items `0`, and visible FAQs `0`. It found 14 assessments total / 1 published, and 2 categories total / 1 visible. No data rows were changed. The single published item is consistent with the marked hidden-category acceptance fixture; the 13 imported rows remain outside the public catalog.
- B12 remains open. مالک بازیابی Node SSR را گزارش کرده است؛ build preflight بعدی فقط وجود PID 7996 با ارجاع به artifact را تشخیص داد و سلامت HTTP/SSR را بررسی نکرد. بنابراین هیچ ادعای runtime تازه‌ای ثبت نمی‌شود. پیمایش کامل صفحه‌کلید/فناوری کمکی، خطا و بازیابی API درون برنامه و latency baseline تکرارپذیر همچنان pending هستند.

## تکمیل بررسی داده‌های خالی B12، ۲۳ دسامبر ۲۰۲۶

- از مرورگر واقعی و endpoint همان محیط `http://127.0.0.1:8080` دوباره بررسی شد. `GET /api/v1/public/content/` پاسخ HTTP 200 با صفر بخش خانه، آزمون، دسته، طرح و پیوند ناوبری سربرگ/پابرگ داد. داشبورد پس از بازگرداندن DevTools به `No throttling` و بارگذاری مستقیم `/dashboard` همچنان با یک بیمار synthetic و اشتراک ۹۰روزه پاسخ داد؛ محیط دستی باز و در دسترس مالک ماند.
- علت فنی بانک خالی، مجوز روان‌شناس یا وضعیت انتشار نسخه نیست: فرمان پذیرش، Assessment را `published=True` و نسخه را `PUBLISHED` و فقط برای توسعه قابل اجرا می‌سازد، اما آن را به دستهٔ `visible=False` وصل می‌کند. API عمومی علاوه‌بر فیلتر دستهٔ قابل مشاهده، fixture را در `DEBUG=False` صریحاً حذف می‌کند. UI بانک و انتخاب آزمون از همان کاتالوگ عمومی می‌خوانند؛ این جداسازی برای حفاظت fixture مورد انتظار است و هیچ فیلتر امنیتی یا مجوزی تغییر نکرد.
- علت صفحهٔ خانه و منوهای خالی نبود رکورد editorial در پایگاه disposable است. `setup_local_acceptance` فقط دادهٔ workspace مصنوعی می‌سازد و seed محتوای عمومی اجرا نمی‌کند. SSR/API سالم‌اند و محتوای تأییدشده‌ای برای seed در این پذیرش ارائه نشده؛ متن، قیمت، ادعای بالینی یا لوگوی ساختگی افزوده نشد.
- یک تلاش جست‌وجوی آفلاین در مرورگر، درخواست ناموفق قابل انتساب به API یا حالت خطای رابط را ثبت نکرد؛ بنابراین نه نقص API و نه موفقیت recovery درون‌برنامه‌ای از آن نتیجه گرفته نمی‌شود. پس از بازگرداندن شبکه، بارگذاری مجدد داشبورد موفق بود. ابزار کنترل بومی در این نوبت focus را به صفحهٔ Chrome رساند و آزمون کامل ترتیب صفحه‌کلید از خود صفحه انجام نشد.
- هیچ کد محصولی تغییر نکرد. آزمون‌های کد در این نوبت اجرا نشدند؛ شمار آخرین اجرای مستند همچنان backend PostgreSQL برابر ۱۷۰/۱۷۰ و frontend برابر ۲۸۲/۲۸۲ است. B12 باز می‌ماند تا مرور کامل صفحه‌کلید/فناوری کمکی و آزمون خطای API در خود برنامه انجام شود.

## هدف کلی تکمیل محصول

- طرح اصلی فازهای ۰ تا ۱۵ مرور شد. وضعیت جامع، آزمون‌ها، موانع و مسیر بعدی در [گزارش تکمیل محصول](RAVANCHECK_PRODUCT_COMPLETION_REPORT.md) ثبت شده است. این گزارش B12 را باز نگه می‌دارد و مجوز انتشار یا استفادهٔ بالینی محسوب نمی‌شود.

## B12 — پیگیری پذیرش دستی، ۲۲ دسامبر ۲۰۲۶

- مرورگر واقعی در محیط isolated محلی `http://127.0.0.1:8080` بررسی شد. ورود رمزدار حساب مصنوعی مالک، داشبورد و کارت‌های بیمار/اشتراک نمایش داده شدند؛ مسیر مستقیم بانک ارزیابی و refresh حساب دوم روان‌شناس نیز باز شد و حساب دوم هیچ بیمار نداشت. خروج و صفحهٔ منع دسترسی روان‌شناس برای `/clinic` تأیید شد.
- مدیر کلینیک مصنوعی وارد `/clinic` و فهرست `/clinic/patients` شد؛ چون بیمار مصنوعی متعلق به روان‌شناس مستقل است، فهرست کلینیک به‌درستی خالی ماند. هیچ دادهٔ بیمار بین نقش‌ها افشا نشد.
- Tab در پوستهٔ داشبورد outline قابل مشاهده داشت. فرم ورود برچسب‌های فارسی را نشان داد و ارسال خالی خطای فیلدی قرمز برای شماره و رمز نمایش داد.
- پاسخ واقعی `/api/v1/public/content/` نشان داد `homepage.sections`, `assessments`, `categories`, `plans`, و هر دو منو خالی‌اند. علت صفحهٔ اصلی نبود محتوای CMS seed شده در دیتابیس دورریختنی است، نه شکست SSR؛ اجرای پذیرش فقط fixtureهای workspace را ایجاد کرده و CMS editorials را seed نکرده است.
- فرمان پذیرش ارزیابی synthetic را در دستهٔ مخفی می‌سازد و مسیر عمومی در تنظیمات غیر-DEBUG staging رکوردهای fixture را فیلتر می‌کند. این حفاظت عمدی است؛ fixture protection باز نشده و نقص قطعی نرم‌افزار احراز نشد. برای نمایش موارد واقعی باید محتوای مجاز توسط Admin منتشر شود.
- باقی‌مانده: آزمون viewport تبلت با اندازهٔ مشخص، آزمون دستی شکست شبکه و مشاهدهٔ کامل ترتیب Tab روی همهٔ فرم‌ها/صفحات در این اجرا انجام نشد. B12 باز می‌ماند.

## B12 — آزمون قطع و بازیابی شبکه در مرورگر، ۲۲ دسامبر ۲۰۲۶

- با Network conditions در DevTools روی Offline، بارگذاری مجدد `/dashboard` به خطای مرورگر `ERR_INTERNET_DISCONNECTED` رسید؛ در این مسیر سند برنامه دریافت نشد، پس این مشاهده اثبات‌کنندهٔ پیام خطای درون‌برنامه‌ای نیست.
- پس از برگرداندن شبکه به `No throttling` و reload، داشبورد حساب synthetic با یک بیمار و اشتراک ۹۰روزه دوباره رندر شد؛ درخواست‌ها تکمیل و session مرورگر باقی ماند. DevTools برای این بارگذاری یک نمونهٔ `DOMContentLoaded: 28.78s` و `Load: 29.18s`/`Finish: 31.11s` و ۱٫۴۷ MB انتقال ثبت کرد. این نمونه benchmark یا p95 نیست و برای نسبت‌دادن کندی به برنامه کافی نیست.
- آزمون شبکهٔ سراسری مرورگر قطع/بازیابی را تأیید کرد؛ خطای API در همان session به‌شکل پیام UI، بازیابی خودکار بدون reload، تبلت اندازه‌گیری‌شده و پیمایش کامل صفحه‌کلید هنوز بررسی نشده‌اند. B12 باز می‌ماند.

## B12 — viewport تبلت و مسیر مستقیم، ۲۳ دسامبر ۲۰۲۶

- با شبیه‌ساز Chrome روی iPad Mini با viewport برابر ۷۶۸×۱۰۲۴ پیکسل، داشبورد و فهرست مراجع در RTL بازبینی شدند؛ چیدمان قابل استفاده بود و شکست آشکار یا پیمایش افقی در قاب دیده نشد. این مشاهده جای بررسی کامل همهٔ صفحه‌ها و زوم/دسترس‌پذیری را نمی‌گیرد.
- مسیر مستقیم `/dashboard/patients` دادهٔ synthetic همان روان‌شناس را نشان داد. پس از برگرداندن شبکه به `No throttling`، بارگذاری مجدد `/dashboard` موفق شد و نشست و داشبورد حفظ شدند. حالت شبیه‌سازی دستگاه نیز خاموش و مرورگر به داشبورد برگشت.
- در تلاش محدود برای خطای API، جست‌وجوی synthetic `xyz` در حالت Offline متن ورودی را در URL/فیلد نشان داد اما ردیف قبلی تا hard refresh باقی ماند؛ پس از بازیابی شبکه و hard refresh، حالت خالی جست‌وجو نمایش داده شد. درخواست شکست‌خوردهٔ قابل‌نسبت‌دادن به API یا پیام خطای درون‌برنامه‌ای ثبت نشد، بنابراین نقص قطعی یا قبولی error state اثبات نشده است. تنها خطای Console یک 404 برای `ravancheck-logo.jpg` در مسیر محلی `__l5e/assets-v1` بود و ارتباطش با API تأیید نشد.
- تلاش جداگانه برای پیمایش منوی حساب نشان داد رویدادهای `Tab`/جهت از ابزار به نوار آدرس می‌رسند، نه صفحهٔ برنامه؛ منوی بازشده بسته شد و آزمون کامل کیبورد از این اجرا پاس محسوب نمی‌شود.
- باقی‌مانده: پیمایش کامل کیبورد در چند صفحه و فرم، خطا/بازیابی واقعی API درون برنامه، مرور assistive technology و baseline تکرارپذیر p95. B12 باز می‌ماند.

## B12 — اعتبارسنجی نهایی یکپارچه‌سازی، امنیت و دسترس‌پذیری (در انتظار پذیرش دستی)

- PostgreSQL دورریختنی با tmpfs و دادهٔ synthetic: suite نهایی **170/170**؛ رگرسیون انقضای نشست واقعی Django نیز جداگانه پاس شد. احراز هویت HTTP محلی بعد از تعیین رمز موقت فقط برای حساب مصنوعی تازه‌ساخته‌شده، session/profile/patients/dashboard را 200 و logout را موفق کرد؛ نشست بعد از خروج anonymous شد.
- Vitest نهایی **282/282** در 19 فایل، TypeScript موفق، build مستقل client+SSR موفق، `manage.py check` بدون ایراد، migration check بدون تغییر و `check --deploy` با محیط production آزمایشی بدون هشدار.
- SSR تولیدی Node در listener پایدار Django و PostgreSQL دورریختنی smoke شد: home/about/contact/pricing/assessments/login/dashboard همگی 200، robots.txt مسدودکنندهٔ crawl، sitemap غیرفعال و noindex فعال. دو session synthetic جداگانه dashboard را 200 با `no-store` گرفتند؛ مالک یک patient دید، حساب دوم صفر دید، و هیچ‌یک patient payload را در HTML SSR نگرفتند.
- آزمون‌های backend همهٔ مرزهای موجود برای مالکیت پرونده/assignment/result، دسترسی کلینیک، APIهای ناشناس، CSRF، private media و Django Admin را پوشش دادند؛ امتیازدهی/تفسیر/PDF، SMS و پرداخت واقعی وصل یا فعال نشدند.
- تغییرهای این مرحله: timeout آزمون ضد-fixture از 5 به 30 ثانیه؛ آزمون رگرسیون انقضای نشست در backend. هیچ migration یا کد محصولی لازم نشد.
- **باقی‌مانده برای بستن B12:** RTL دسکتاپ/موبایل را مالک تأیید کرده؛ viewport تبلت iPad Mini با عرض ۷۶۸ و hard refresh/مسیر مستقیم مراجع نیز در پیگیری محلی بررسی شدند. focus و اعتبارسنجی ورود و مرزهای دوحسابی/نقش‌ها شواهد قبلی دارند؛ قطع/بازیابی مرورگر با reload موفق بود. پیمایش کامل صفحه‌کلید، خطای API درون‌برنامه‌ای، مرور assistive technology و baseline رسمی p95 هنوز بازند. اجرای اولیهٔ HTTP با artifact قدیمی دیگر بازتولید نشد.
- **وضعیت:** بیشتر آزمون‌های خودکار و API محلی پاس‌اند، اما B12 بسته نشده است. هیچ VPS، پایگاه ماندگار، DNS یا دادهٔ واقعی تغییر نکرد.

## B11 — SSR، SEO و build تولیدی (بسته‌شدهٔ محلی، ۲۳ دسامبر ۲۰۲۶)

- علت گیرکردن ظاهری refresh داشبورد روی origin موقت 8081، `gcTime: 0` برای query داشبورد بود: loader پاسخ واقعی را در Query cache می‌گذاشت اما داده بلافاصله garbage-collect می‌شد و component هنگام hydration دوباره API را می‌خواند. حذف این تنظیم باعث شد refresh سخت مرورگر با نشست واقعی، پاسخ‌های 200 و داشبورد کامل تمام شود.
- درخواست‌های Django/public/sitemap اکنون AbortSignal زمان‌دار دارند؛ خطا یا قطع API به دادهٔ ساختگی تبدیل نمی‌شود. آزمون زمان‌سنج cancellation را پوشش می‌دهد. درخواست SSR داخلی به Django همچنان `X-Forwarded-Proto: https` و redirect fail-closed دارد.
- HTTP واقعی با PostgreSQL یک‌بارمصرف و محتوای CMS مصنوعی: خانه/درباره/تماس/تعرفه/فهرست ارزیابی 200؛ `/assessments/` با 307 به `/assessments` canonical می‌رود؛ login و dashboard 200 و noindex هستند؛ `/robots.txt` crawl را کاملاً می‌بندد؛ sitemap در preview 404 است؛ privacy/terms منتشرنشده 404 می‌مانند.
- HTML اولیهٔ داشبورد حالت `ssr:false` و noindex/no-store دارد؛ هیچ نام/دادهٔ synthetic patient یا جزئیات حساب در SSR اولیه نیست. پس از ورود، داده از API Django با session دریافت شد. hard refresh و direct URL نشست را حفظ کردند.
- Suite کامل frontend: 282/282؛ آزمون‌های متمرکز SSR/API/SEO: 46/46؛ TypeScript موفق. build مستقل default (client+SSR) و `RAVANCHECK_NITRO_PRESET=node-server` هر دو موفق؛ build با تمام mock flags خاموش بود و جستجوی bundleهای JS/MJS برای نام fixtureها، شناسهٔ synthetic user و متن synthetic patient هیچ تطبیقی نداشت.
- تکمیل B12: Node SSR artifact در اجرای بعدی با listener پایدار Django و PostgreSQL دورریختنی پاسخ داد؛ routeهای public و auth/dashboard بررسی شدند و HTML اولیهٔ dashboard دادهٔ patient نداشت.
- صفحه‌های privacy/terms محتوای منتشرشده ندارند؛ 404 بودن فعلی عمدی و fail-closed است. لوگوی تأییدنشده در synthetic CMS 404 می‌دهد و UI از fallback متنی استفاده می‌کند.
- **وضعیت:** معیارهای B11 درخواست‌شده با SSR محلی، مرورگر، metadata/noindex، timeout/error tests و buildها تکمیل شدند. هیچ VPS، DNS، indexing عمومی، دادهٔ بیمار واقعی، scoring/clinical interpretation/PDF، SMS یا پرداخت تغییر/فعال نشد. مرحلهٔ بعدی roadmap، B12 است.

## B10 — یکپارچه‌سازی API و رفع نقص محلی

- نقشهٔ همهٔ routeهای فرانت‌اند به endpointهای واقعی Django در `docs/api-integration-plan.md` اضافه شد. صفحات غیرفعال بالینی، PDF، امتیازدهی و قابلیت‌های حساس کلینیک همچنان fail-closed هستند.
- نقص تأییدشدهٔ API کلینیک اصلاح شد: هفت endpoint ناشناس اکنون JSON 401 می‌دهند؛ کاربر احراز‌شده با نقش نامجاز همچنان 403 می‌گیرد. آزمون رگرسیون برای هر هفت مسیر اضافه شد.
- **پذیرش نهایی این اجرا:** کل suite روی PostgreSQL یک‌بارمصرف محلی 169/169 پاس شد؛ SQLite suite 165 پاس و 4 مورد PostgreSQL-only skip. پایگاه توسعهٔ SQLite پایدار تغییر نکرد. ثبت‌نام چندبخشی در مرورگر نقص واقعی داشت: `acceptedDocuments` در multipart به JSON string تبدیل می‌شود؛ backend اکنون آن را parse می‌کند و الزام پذیرش نسخه‌های منتشرشده حفظ شده است. آزمون مرورگر ثبت‌نام پس از اصلاح موفق شد.
- **مرورگر واقعی با دادهٔ مصنوعی:** ثبت‌نام/ورود/خروج، پروفایل، ساخت و ویرایش پرونده، ارجاع و ارسال پاسخ فنی غیر‌بالینی، نمایش نتیجه بدون نمره/تفسیر، داشبورد و تیکت/پاسخ پشتیبانی در اجرای قبلی همین B10 تأیید شدند. refresh نشست نیز روی origin استاندارد موفق بود. در اجرای نهایی روی origin موقت 8081، APIهای session/dashboard پاسخ 200 دادند اما پس از hard refresh رابط روی spinner ماند؛ این محدودیت محیط origin جایگزین است و برای محصول به‌عنوان نقص تأییدشده ثبت نشده است.
- **حریم داده و نقش:** مرورگر با روان‌شناس A پروندهٔ مصنوعی روان‌شناس B را با 404 دید؛ فهرست ارجاع A، ارجاع B را برنگرداند؛ جزئیات نتیجهٔ B نیز 404 بود. endpoint کلینیک برای روان‌شناس مستقل 403 داد. آزمون‌های backend role boundary و CSRF همچنان فعال‌اند؛ POST بدون CSRF در محیط قبلی 403 بود. آزمون APIهای clinic ناشناس در نسخهٔ محلی فعلی 401 است؛ نسخهٔ قدیمی VPS قبلاً برای همین درخواست‌ها 403 داده بود، پس deployment check آتی باید version-aware باشد.
- قابلیت‌های ناتمامِ scoring، clinical interpretation، PDF، SMS و payment وصل یا فعال نشدند. هیچ VPS، دادهٔ واقعی بیمار، منبع ارزیابی، volume پایدار یا سرویس production تغییر نکرد.
- **وضعیت:** معیارهای باقی‌ماندهٔ B10 با دادهٔ synthetic و runtime محلی بسته شد؛ caveat پورت جایگزین و اختلاف 401/403 نسخه‌ای مستند است. مرحلهٔ بعدی roadmap، B11 است.

## Phase 5D — checkpoint پس از rollback خصوصی

- مالک گزارش کرد پس از rollback چهار سرویس healthy و PostgreSQL/volume حفظ شده‌اند. بررسی root گواهی و کلید معتبر، SANها صحیح، کلید `600 root:root` است.
- Cause کاندیدا در پیکربندی مشخص شد: HTTPS redirect روی Django با healthcheck HTTP فاقد `X-Forwarded-Proto` ناسازگار بود. Healthcheck اصلاح شد تا Host و `X-Forwarded-Proto: https` بفرستد.
- مسیر SSR داخلی نیز header امن را نمی‌فرستاد. SSR اکنون فقط در درخواست server-side به `DJANGO_ORIGIN`، همان header را اضافه می‌کند؛ مرورگر تغییر نمی‌کند. آزمون هدفمند public API: 7/7 پاس؛ Compose config parse پاس.
- اصلاح SSR نیازمند image جدید فقط برای frontend است؛ backend image موجود reuse می‌شود. هیچ image جدید build/export، فایل جدید transfer، سرویس فعال یا پورت VPS در این milestone تغییر نکرد.
- ادامه فقط پس از build/export frontend هدفمند، انتقال/تطبیق hash، و اجرای candidate check ایزوله پیش از activation مجاز است. candidate check باید backend health را HTTP 200 بدون redirect و SSR را از مسیر API داخلی بررسی کند.
- اجرای candidate activation به گفتهٔ مالک تا security gate رسید: Backend healthy، TLS/Nginx معتبر، bindها loopback-only و پنج مسیر عمومی‌نما بدون Basic Auth برابر 401 شدند. مسیرهای `/media/` عمداً با `return 404` مسدودند، حتی پس از Basic Auth؛ assertion اصلاح شد تا رسانهٔ خصوصی را 404 بخواهد. rollback گزارش شد و بازبینی سلامت پس از آن در فرمان بعدی انجام می‌شود.
- آخرین failure فقط از probe نهایی TLS بود که فایل میزبان `/etc/letsencrypt/live/...` را با کاربر deploy می‌خواند. بررسی آن با `openssl s_client` روی `127.0.0.1:18443` جایگزین شد؛ زنجیره و SANها از گواهی ارائه‌شدهٔ Nginx اعتبارسنجی می‌شوند. health gate اکنون هر سه سرویس برنامه را healthy می‌خواهد.
- مالک بعداً موفقیت activation و آزمون‌های نهایی را گزارش کرد: هر چهار سرویس healthy، DB/volume بدون تغییر، زنجیره/SAN معتبر، unauth 401، homepage احراز‌شده 200، private media 404 و HTTP redirect 308. مرحلهٔ فعلی فقط browser acceptance روی تونل SSH و HTTPS origin واقعی است؛ public 80/443 و renewal هنوز تغییر داده نشده‌اند.

## Public informational preview — آماده‌سازی محلی و blocker

- طرح Nginx allowlist محلی در `deploy/nginx/staging-public-preview.conf` آماده شد: homepage، about/contact/pricing/privacy/terms/blog، catalog metadata، assets و فقط GET/HEAD از endpointهای public CMS و public media بدون Basic Auth؛ همهٔ مسیرهای دیگر Basic Auth دارند. `/assessment/<token>`, login, registration, dashboards, clinic, Admin, write/contact-submit و APIهای خصوصی خارج allowlist می‌مانند. noindex حفظ است.
- Overlay محلی `compose.public-preview.yaml` فقط listenerهای Nginx روی 80/443 اضافه می‌کند و کانفیگ allowlist را mount می‌کند؛ merge parse شد و DB/backend/frontend بدون host ports هستند.
- هیچ remote action انجام نشد. شرط مالک دربارهٔ تأیید مستقل ED25519 host fingerprint از Liara/کانال مورداعتماد هنوز برآورده نشده و پیش از گسترش staging trust، انتشار اینترنتی را مسدود می‌کند. Renewal نهایی باید webroot و Nginx reload hook باشد؛ اسکریپت قدیمی root activation برای این مرحله اجرا نشود.

## Phase 5D — دامنه و HTTPS (۲۰۲۶-۱۲-۱۹)

- DNS در زمان بررسی به‌روز تأیید شد: `ravancheck.ir A → 62.60.191.124` و `www.ravancheck.ir CNAME → ravancheck.ir`؛ نام www نیز به همان A resolve شد. هیچ بررسی یا تغییری روی `ravancheck.com` انجام نشد.
- SSH با `StrictHostKeyChecking=yes` و `ForwardAgent=no` به میزبان پین‌شده رسید، اما احراز هویت رد شد (`Permission denied (publickey,password)`). `ssh-add -l` نیز در محیط اجرا به‌علت نداشتن دسترسی به agent شکست خورد. بنابراین نشست مجاز برای تهیهٔ backup کانفیگ VPS، تغییر فایروال/Nginx یا بازآفرینی backend در دسترس نبود.
- آزمون شبکه از میزبان اجرا به IP VPS برای TCP/80 و TCP/443 هر دو ناموفق بود. صدور/تمدید Let’s Encrypt و هر بررسی زندهٔ دامنه، Admin، login/dashboard/API/static/media انجام نشده و نباید موفق فرض شود.
- هیچ تغییر راه‌دور، backup جدید، build، rebuild، انتقال فایل، بازکردن پورت، تغییر DNS، یا تغییر DB/users/volumes انجام نشد. درگاه SSH دست‌نخورده است. گزارش و گام تحویل: `docs/phase-5/PHASE_5D_DOMAIN_HTTPS_REPORT.md`.
- برای ادامه، مالک باید نشست SSH غیرتعاملیِ مجاز را در همین محیط برقرار کند (بدون ارسال کلید خصوصی یا رمز). پس از آن ابتدا backup کانفیگ و وضعیت firewall تهیه شود؛ سپس طرح HTTPS احراز‌شده اجرا و مرحله‌به‌مرحله از روی endpoint واقعی بررسی شود.
- تلاش بعدی پس از اعلام مالک: Windows OpenSSH با `BatchMode=yes`, `StrictHostKeyChecking=yes`, `ForwardAgent=no` و کاربر `ravancheck-deploy` همچنان `Permission denied (publickey,password)` داد؛ `ssh-add -l` در این فرایند `Error connecting to agent: Permission denied` داد و سرویس `ssh-agent` از همین محیط قابل مشاهده نبود. گزارش Phase 5D این شاهد جدید را ثبت کرده است؛ هیچ تغییر راه‌دور انجام نشد.
- مالک خروجی read-only واقعی VPS را الصاق کرد. میزبان Ubuntu 24.04 است؛ چهار سرویس healthy، volumeها سالم و پورت‌های اپ/DB host-published نیستند؛ Certbot نصب نیست. UFW به‌خاطر نبود sudo در deploy user نامعلوم ماند. تنظیم‌ها و اسکریپت‌های محلی Phase 5D آماده شدند؛ Compose parse و بررسی settings مصنوعی موفق بود. هنوز image build، انتقال، root action یا تغییر VPS انجام نشده است. گزارش جزئی: `docs/phase-5/PHASE_5D_DOMAIN_HTTPS_REPORT.md`.
- مالک backup را موفق گزارش کرد: DB رمزگذاری‌شده `ravancheck-staging-db-20261220T174411Z.tar.gz.age` و تنظیمات در `phase5d-config-20261220T174411Z`. hash/restore مستقلاً بررسی نشده. مرحلهٔ فعلی فقط root preflight خواندنی UFW است؛ هیچ rule تغییر نمی‌کند.
- مالک root preflight را گزارش کرد: UFW فعال و default inbound deny؛ فقط SSH 38222 برای v4/v6 مجاز؛ 80/443 rule/listener ندارند؛ DOCKER-USER خالی؛ Certbot نصب نیست. گام بعد نصب host Certbot/htpasswd و ساخت Basic Auth است (root لازم؛ هنوز firewall بدون تغییر). خروجی کامل در گزارش Phase 5D ثبت شد.
- root preparation موفق گزارش شد: `bash -n` پاس، Certbot 2.9.0 و Basic Auth `staging-owner` آماده؛ `.secrets` با 0700 و htpasswd با 0444 root:root؛ Nginx UID 101 read-only read موفق. UFW هنوز فقط SSH/38222 دارد. Kernel upgrade معوق است؛ Docker restart/reboot انجام نمی‌شود. گام کنونی صدور cert فقط با HTTP-01 standalone و پورت 80 است.
- مالک صدور cert را موفق گزارش کرد: SANهای apex و www، انقضا 2027-03-20؛ TCP/80 موقت بسته شد، TCP/443 بسته ماند، SSH حفظ شد. Candidate Nginx برای webroot renewal و Compose با listenerهای loopback-only تنظیم شد؛ parse موفق، هنوز deploy/build نشده. Kernel upgrade معوق است؛ reboot/Docker restart نمی‌شود.
- Build frontend اولیه با Docker Hub 403 شکست خورد. مرجع موفق Phase 5C از ECR mirror با همان Node 26.15.1 استفاده می‌کند؛ Dockerfile به همان مرجع تنظیم شد. backend ساخته‌شده reuse می‌شود. اسکریپت‌های build/export و upload/load جدا شدند و هر دو PowerShell parse plus Compose parse موفق‌اند. TAR هنوز وجود ندارد و هیچ upload/load اجرا نشده.

## تکمیل محتوای اولیهٔ staging — ۱۹ دسامبر ۲۰۲۶

- محتوای CMS عمومی به‌صورت seed اتمیک و create-only در PostgreSQL VPS درج شد: ۱ تنظیم سایت، ۱ اعلان staging، ۸ پیوند ناوبری، ۴ صفحهٔ خانه/درباره/تعرفه/تماس و ۴ FAQ. اجرای دوم seed صفر رکورد تازه ساخت و رکوردهای seedشده را بدون تغییر نگه داشت.
- پشتیبان رمزگذاری‌شدهٔ تازه پیش از seed: `/opt/ravancheck-staging/.backups/ravancheck-staging-db-20261219T225353Z.tar.gz.age`. این فایل dump فقط DB است؛ restore همین artifact در این کار دوباره انجام نشد. هیچ reset یا overwrite انجام نشد؛ در پایان ۴ حساب موجود حفظ شدند و شمار بیمار صفر بود.
- متن‌ها با برچسب staging ذخیره شده‌اند. قیمت/طرح خرید، تماس واقعی، ادعای بالینی، آمار، testimonial یا رسانهٔ تأییدنشده افزوده نشد. لوگو/تصاویر با جای‌نگهدار UI نمایش داده می‌شوند؛ دستهٔ آزمون و رسانهٔ عمومی تأییدشده‌ای موجود نبود.
- API/SSR زنده: صفحهٔ خانه ۲۰۰ با ۵ بخش؛ ناوبری سربرگ ۵ و پابرگ ۳؛ صفحهٔ درباره ۵ بخش؛ تعرفه ۴ FAQ و صفر طرح؛ تماس بدون ایمیل/تلفن/فرم. صفحهٔ تماس API اصلاح شد تا `intro` موردنیاز Frontend را ارائه کند. تغییرات ساختاری از Django Admin قابل ویرایش‌اند.
- مرورگر خصوصی پس از بازسازی فقط دو image هدفمند: سربرگ و منوی موبایل بدون سرریز در viewport برابر ۳۹۰×۸۴۴؛ FAQ تعرفه و صفحهٔ تماس بارگذاری شدند؛ SSR دسکتاپ نیز ۲۰۰. URL خصوصی: `http://127.0.0.1:18080/` از SSH tunnel.
- آزمون‌های این milestone و محدودیت timeout در `docs/test-results.md` و گزارش Phase 5C ثبت شده‌اند. ساختار UI تغییر نکرد؛ API mocks غیرفعال ماندند. گزارش: `docs/phase-5/PHASE_5C_REPORT.md`.

## وضعیت پایهٔ Phase 5C پیش از seed — ۱۹ دسامبر ۲۰۲۶

- محتوای زندهٔ API و پایگاه بررسی شد: API و SSR هر دو ۲۰۰ هستند، اما بخش‌های خانه، منو، طرح، دسته و لوگو تهی‌اند. SSR فهرست خالی بخش‌ها را رندر می‌کند؛ نقص از نبود محتوای مصوب است، نه از خرابی API/SSR.
- از SQLite محلی هیچ تنظیم/صفحه/ناوبری/رسانهٔ عمومیِ مصوبی برای انتقال وجود نداشت. دسته‌های بازبینی‌نشده و طرح/دسته‌های آزمایشی مخفی منتشر یا منتقل نشدند؛ لوگوی کامل مصوب نیز در workspace موجود نیست. هیچ رکورد موجود بازنویسی یا پایگاه reset نشد.
- پشتیبان فقط DB با age v1.4.0 رمز شد؛ کلید خصوصی با ACL محلی نگه داشته شد. بازیابی روی PostgreSQL موقت محلی موفق بود (۵۴ migration) و کانتینر/volume موقت پاک شد. پشتیبان پیش از ساخت fixture و پیش از هر واردسازی ساخته شد.
- سه حساب مصنوعی (روان‌شناس مستقل، مدیر کلینیک، روان‌شناس عضو) و یک کلینیک با یک عضو ساخته شد؛ هیچ بیمار، اشتراک، ارزیابی، assignment یا superuser ساخته نشد. رمزهای آزمایشی فقط در فایل محلیِ age رمز‌شده هستند.
- از تونل خصوصی: ورود رمزدار هر سه حساب ۲۰۰، session هر سه متمایز، POST بدون CSRF برابر ۴۰۳، داشبورد روان‌شناس و کلینیک ۲۰۰، دسترسی بین نقش‌ها ۴۰۳ و خواندن روان‌شناس خارج از کلینیک ۴۰۴ بود. چهار سرویس Compose healthy هستند.
- گزارش کامل: `docs/phase-5/PHASE_5C_REPORT.md`. دسترسی مرورگر همچنان `http://127.0.0.1:18080/` از SSH tunnel است. ثبت‌نام، SMS، پرداخت و analysis خاموش/وصل‌نشده باقی ماندند. تأیید مستقل Liara همچنان deferred است.
- برای ساخت superuser با password خصوصی، فرمان تعاملی در گزارش Phase 5C آمده است. آزمون کامل PostgreSQL هنوز سه خطای `connection is closed` قبلی را دارد و در این کار دوباره اجرا نشد.

## وضعیت Phase 5 — ۱۹ دسامبر ۲۰۲۶

- استقرار خصوصی روی VPS Liara انجام شد. مالک برای همین staging استثنای محدود تأیید میزبان را مجاز کرد؛ fingerprint پین‌شدهٔ `SHA256:++zQDjqLut0gjB7/goz1yDWMNLVsXeX4qEnLRmXNFyY` استفاده شد و `StrictHostKeyChecking=yes` و `ForwardAgent=no` حفظ شدند. تأیید مستقل Liara همچنان deferred است و پیش از production اجباری می‌ماند.
- Docker Engine/Compose، UFW، Fail2ban و به‌روزرسانی خودکار امنیتی نصب شدند؛ فقط درگاه SSH `38222` در فایروال ورودی مجاز است. کاربر محدود `ravancheck-deploy` و دسترسی Docker آن با نشست SSH جداگانه بررسی شدند؛ دسترسی Docker معادل root است.
- imageهای آمادهٔ amd64 بارگذاری شدند. اسکن انتقال هیچ دادهٔ بیمار، assessment source، secret فایل‌محور یا کلید خصوصی نیافت. PostgreSQL تازه و خالی migrate شد، ۱۷۵ فایل static گردآوری شد و PostgreSQL، Django، TanStack SSR و Nginx همگی healthy هستند. API سلامت و SSR در مرورگر پاسخ ۲۰۰ دادند؛ robots ۲۰۰ و رسانهٔ بیمار خصوصی ۴۰۴ است.
- ثبت‌نام عمومی `false`، SMS و پرداخت `unavailable` هستند؛ analysis متصل نشده و دادهٔ واقعی وارد نشده است. پورت‌های DB، backend و frontend روی میزبان منتشر نیستند. Nginx فقط برای تونل خصوصی استفاده می‌شود؛ URL مرورگر پس از بازکردن تونل: `http://127.0.0.1:18080/`. به‌دلیل شبکهٔ Docker داخلی، تونل باید به IP داخلی جاری Nginx (`172.18.0.5` هنگام استقرار) متصل شود؛ فرمان پویا در `docs/phase-5/DEPLOYMENT_RUNBOOK_FA.md` است.
- مصرف لحظه‌ای سرویس‌ها حدود ۲۲۵ MiB از سقف مجموع ۱۱۵۲ MiB بود؛ RAM قابل‌دسترس میزبان ۱٫۱ GiB، swap مصرف‌شده ۲۵۶ MiB و فضای دیسک آزاد ۱۱ GiB بود. این یک نمونهٔ لحظه‌ای است و آزمون بار نیست.
- آخرین آزمون‌های کد بدون اجرای مجدد حفظ شدند: backend برابر ۱۶۶ موفق/۴ PostgreSQL-only skip، frontend برابر ۲۶۷ موفق در ۱۸ فایل، TypeScript/Django/migration check موفق؛ اجرای کامل PostgreSQL همچنان با ۳ خطای `connection is closed` تمام شده است. یک علت از سه مورد مشخص است و دو مورد هنوز تشخیص داده نشده‌اند.
- در نقطهٔ تحویل اولیه، backup/restore و حساب پذیرش هنوز آماده نبودند؛ وضعیت جدید و نتایج تأییدشده در به‌روزرسانی Phase 5C بالای این صفحه ثبت شده‌اند. هیچ superuser ساخته نشده است؛ لوگوی کامل مصوب نیز همچنان موجود نیست.
- گزارش نهایی، آزمون‌ها، زیرساخت و منابع در `docs/phase-5/` به‌روزرسانی شدند. در `PHASE_5_SPEC.md` تأیید مستقل میزبان برای staging به‌عنوان deferred ثبت شده است.

## تحویل Phase 4 — ۱۸ دسامبر ۲۰۲۶

- مشخصات کامل الصاق‌شده در `PHASE_4_SPEC.md` ذخیره و hash آن بررسی شد.
- مدیریت ساخت‌یافتهٔ دسته، metadata، کاور عمومی، JSON legacy/v2، ورود تک/دسته‌ای و per-form، نسخهٔ draft، سؤال/گزینه و رسانهٔ تصویری خصوصی در Django Admin تکمیل شد. کاتالوگ از مجوز اجرای بالینی جداست.
- migrationهای افزایشی `assessments.0009` و `0010` اعمال شدند. backup خصوصی پیش از تغییر ساخته شد؛ integrity پایگاه و backup `ok` و شمار رکوردهای قدیمی ثابت ماند. هر ۱۳ hash فایل منبع مطابق است.
- آزمون نهایی: backend ۱۶۲ موفق/۴ PostgreSQL-only skip؛ frontend ۲۶۷ موفق در ۱۸ فایل؛ Django check، migration check، TypeScript و build موفق.
- گزارش‌ها و راهنمای فارسی در `docs/phase-4/` هستند. PostgreSQL میزبان و پذیرش مرورگر زنده در این اجرا تأیید نشدند.
- هیچ منبع assessment دوباره import نشد؛ analysis engine، scoring، تشخیص و توصیهٔ بالینی بررسی/پیاده‌سازی/اتصال نشدند.

## تحویل Phase 3 — ۱۸ دسامبر ۲۰۲۶

- مشخصات از متن الصاق‌شدهٔ مالک خوانده شد؛ `PHASE_3_SPEC.md` در workspace موجود نبود.
- مسیرهای واقعی Django برای جزئیات نتیجه، پاسخ‌های ثبت‌شده، رسانهٔ خصوصی پاسخ و تاریخچهٔ مقایسه اضافه و به داشبورد متصل شدند. پاسخ‌ها به نسخهٔ دقیق تخصیص محدودند؛ تصاویر گزینه فقط برای گزینهٔ انتخاب‌شده تحویل می‌شوند.
- گزارش/نمره/تفسیر بالینی ساخته نمی‌شود. نتیجهٔ موجود فرادادهٔ واقعی ارسال را نشان می‌دهد و تحلیل را صریحاً unavailable اعلام می‌کند. همهٔ مقایسه‌ها تا تأیید سازگاری علمی غیرقابل‌مقایسه هستند.
- مجوزهای Django مرجع باقی ماندند: پاسخ خام فقط با اشتراک فعال؛ دورهٔ تاریخی صرفاً فرادادهٔ مجاز؛ گزارش، پاسخ و مقایسهٔ کلینیک غیرفعال.
- پایگاه محلی تغییر نکرد: backup خصوصی integrity `ok`، هر ۵۳ شمار رکورد جدول با پایگاه جاری برابر، migration جدیدی نیاز نیست.
- آزمون نهایی: backend ۱۵۱ پاس/۴ skip؛ frontend ۲۶۷ پاس در ۱۸ فایل؛ TypeScript، build و Django/migration checks موفق. startup/stop درون یک invocation تأیید شد؛ مرورگر زنده و PostgreSQL میزبان تأیید نشدند.
- گزارش‌های فاز در `docs/phase-3/` ثبت شدند. آزمون مرورگری و PostgreSQL زنده انجام نشدند.

## تحویل Phase 2 — ۱۸ دسامبر ۲۰۲۶

- مشخصات اجرایی از متن الصاق‌شده خوانده شد؛ `PHASE_2_SPEC.md` جداگانه در workspace نبود.
- فرم‌های ساخت‌یافتهٔ Django Admin برای خانه/درباره/تماس/SEO، ناوبری/اعلان، مقاله، داشبورد، احراز هویت، برند/ساعات کاری، حقوقی و طرح‌ها تکمیل شدند. APIها و طراحی RTL حفظ شدند.
- پنج migration افزایشی اعمال شدند؛ backup خصوصی SQLite پیش از تغییر گرفته شد؛ integrity قبل/بعد `ok`، شمار ارزیابی/نسخه/پرسش/گزینه ثابت و ۱۳ hash منبع ارزیابی مطابق است. دادهٔ بیمار یا source JSON تغییر نکرد.
- آزمون نهایی: backend ۱۴۵ پاس و ۴ PostgreSQL-only skip؛ frontend ۲۶۵ پاس در ۱۸ فایل؛ Django check، migration check، TypeScript و build موفق.
- کتابخانهٔ رسانهٔ عمومی با جست‌وجو، ردیابی ارجاع، metadata و حذف/تعویض ایمن اضافه شد؛ منوهای والد/زیرمنو در API و رابط گروه‌بندی شدند.
- PostgreSQL میزبان و SSR/browser live در این میزبان قابل تأیید نبودند. محدودیت‌ها و مراحل باقیماندهٔ محیط مالک در `docs/phase-2/REMAINING_LIMITATIONS.md` آمده‌اند.
- گزارش نهایی و همهٔ مدارک تحویل در `docs/phase-2/` هستند. ریشه workspace Git repository نیست؛ `git status` در دسترس نبود.

## فاز ۱ یکپارچه‌سازی و پذیرش محلی — ۱۷ دسامبر ۲۰۲۶

- preview/mock در `frontend/.env.development` خاموش است؛ برای اثرگذاری روی process موجود باید فرانت‌اند restart شود.
- پیش از ایجاد دادهٔ مصنوعی، نسخهٔ پشتیبان خصوصی SQLite با `quick_check=ok` تهیه شد. `setup_local_acceptance` پس از بررسی عدم برخورد حساب‌ها اجرا شد.
- وضعیت read-only اکنون: ۱۳ assessment واردشده/نسخه و ۵۱۰ سؤال/۲٬۰۸۸ گزینهٔ منبع؛ یک assessment فنی غیر‌بالینی جدا با ۳ سؤال/۶ گزینه؛ یک بیمار مصنوعی؛ یک psychologist و یک clinic manager به‌علاوهٔ چهار عضو روان‌شناس؛ دو subscription مصنوعی فعال و مخفی؛ چهار عضویت کلینیک. هیچ assignment/submission در پایگاه محلی ثبت نشده.
- آزمون‌های یکپارچهٔ backend: ۷۷ پاس و ۳ مورد PostgreSQL-only ردشده در SQLite. آزمون‌های frontend هدفمند: ۱۶۹ پاس. TypeScript و client/SSR build موفق. اجرای قبلی backend تحت settings توسعه ۱۰ شکست OTP داشت؛ علت، provider توسعه در برابر provider مخصوص تست بود و اجرای مجدد با settings تست موفق شد.
- مرورگر CUA صفحهٔ Django Admin احراز‌شده را خواند. فراخوانی از sandbox به loopback timeout شد و خواندن تب‌های Chrome با timeout ابزار متوقف شد؛ بنابراین درخواست HTTP زندهٔ endpoint عمومی، proxy واقعی frontend، و گردش مرورگری روان‌شناس/کلینیک تأییدشده نیست.
- آزمون خودکار مسیر Admin → محتوای عمومی و مسیر کامل assignment/runner/پاسخ/ارسال تکراری در DB آزمون موفق است؛ این مدرک، آزمون زندهٔ اتصال frontend به Django نیست.
- گزارش نهایی: `docs/PHASE_1_INTEGRATION_ACCEPTANCE.md`. جزئیات نتایج در `docs/test-results.md` و محدودیت‌ها در `docs/known-issues.md` ثبت شده است.

## اصلاح CSRF ورود Django Admin — ۱۷ دسامبر ۲۰۲۶

- علت: سیاست سراسری `SECURE_REFERRER_POLICY="no-referrer"` روی native HTML form POST می‌تواند `Origin: null` بسازد؛ Django این origin را رد می‌کند. trusted کردن null ناامن و غیرمجاز است.
- اصلاح: middleware محدود به `/admin/` با `Referrer-Policy: same-origin` اضافه شد. سیاست جهانی `no-referrer`، CSRF middleware، cookieها، production settings و no-referrer runner حفظ شده‌اند. `CSRF_TRUSTED_ORIGINS` تغییر نکرد.
- تست هدفمند: ۷/۷ پاس؛ same-origin login معتبر موفق؛ نبود token، `Origin: null` و origin مهاجم 403؛ headerهای Admin/runner بررسی شدند.
- مرورگر واقعی پس از restart یک GET تازه و uncached به login گرفت: HTTP 200، اما header زنده `no-referrer` باقی مانده است. test client checkout و سورس middleware `same-origin` می‌دهند؛ پس process/checkout زنده یا upstream header با workspace متفاوت است. هیچ credentialی ارسال نشد. دستور تشخیصی read-only در `docs/admin-login-csrf-fix.md` ثبت شده است.
- مالک با PowerShell نیز اختلاف را مستقلاً تأیید کرد: GET شبکه‌ای به `127.0.0.1:8000` برابر HTTP 200 با `no-referrer` و سرور WSGIServer است؛ listener PID گزارش‌شده 20656. Test client همان shell `same-origin` برمی‌گرداند. گام بعد: تطبیق PID/path و اجرای runserver با `--noreload`، سپس GET تازه؛ رکوردها و credentials دست‌نخورده‌اند.
- ریشهٔ اختلاف process تأیید شد: PID 20656 از Python سراسری `C:\Users\ostsh\AppData\Local\Programs\Python\Python312\python.exe` (شروع 16:36) listener پورت 8000 است، نه venv پروژه. همین process قدیمی header `no-referrer` می‌دهد. توقف graceful، تأیید آزادشدن پورت و سپس اجرای venv با `--noreload` لازم است.
- هیچ migration، تغییر رکورد، تغییر حساب، یا فعال‌سازی ارزیابی انجام نشد.

## عیب‌یابی راه‌اندازی محلی — ۱۷ دسامبر ۲۰۲۶

- Runtimeهای Python/Bun/Node، venv، dependencies، `.env` و SQLite موجود بررسی شدند؛ backend `manage.py check` پاس شد. تنظیم development از SQLite موجود استفاده می‌کند و PostgreSQL برای اجرای محلی پیش‌فرض لازم نیست.
- اتصال DB با Django به‌صورت read-only تأیید شد: SQLite، `SELECT 1` برابر 1. هیچ migration یا تغییر داده انجام نشد.
- اسکریپت‌های `scripts/start-local.ps1` و `scripts/stop-local.ps1` و راهنمای `docs/local-startup-troubleshooting.md` اضافه شدند؛ start در یک invocation پاسخ HTTP واقعی از Django health، frontend home، proxy health و Admin login گرفت. آزمون CSRF نشان داد GET توکن cookie می‌سازد و POST بدون توکن 403 می‌شود.
- سرویس از مرورگر مالک قابل‌دسترسی نماند: invocation بعدی connection refused داشت و مرورگر `ERR_CONNECTION_REFUSED` داد. sandbox برای هر فرمان `%TEMP%` و محدودهٔ فرایند جدا دارد؛ پس شروع از این محیط نمی‌تواند process پایدارِ قابل دسترس browser مالک ایجاد کند. اکنون listener تأییدشده‌ای فعال نیست.
- اقدام مالک: اجرای `Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass` و سپس `D:\RavanCheck\scripts\start-local.ps1` در PowerShell عادی ویندوز، خارج از Codex sandbox. راهنما در `docs/local-startup-troubleshooting.md` است.
- هیچ migration/reset، ایجاد حساب، تغییر رکورد، تغییر source، فعال‌سازی assessment یا اتصال بیرونی انجام نشد.

## checkpoint ممیزی مستقل — ۱۷ دسامبر ۲۰۲۶

- گزارش جامع ممیزی و ۱۳ گزارش موضوعی در `docs/audit/` تکمیل شد. این checkpoint مستقل، ادعاهای تاریخی زیر را در مورد شواهد جاری supersede می‌کند.
- وضعیت ۴۰ معیار در audit: ۲۸ تأییدشده با قید نوع شواهد، ۱۰ پیاده‌سازی‌شده اما بی‌تأیید، ۲ جزئی. جزئیات `docs/audit/02_FEATURE_COMPLETION_MATRIX.md` است؛ این درصد آمادگی تولید نیست.
- آزمون جاری: backend 116 passed/4 skipped؛ frontend 262 passed/18 files؛ typecheck/build و Django/migration checks موفق؛ lint با 580 error و 40 warning شکست خورد.
- PostgreSQL جاری اجرا/تأیید نشد؛ ۴ تست PG-only skipped. سابقهٔ 100 پاس مربوط به پیش از این audit/corrections است. Browser E2E و HTTP محلی تأیید نشدند؛ GETهای Django/Vite timeout شدند و فرایندها متوقفند.
- شمارش read-only: 2 حساب (1 platform superuser، 1 psychologist)، 13 assessment/import/version، 510 پرسش، 2,088 گزینه؛ همهٔ نسخه‌ها draft و غیرقابل اجرا. patient/clinic/membership/subscription/assignment/ticket/public content صفر.
- هیچ source، assessment JSON یا رکورد پایگاه موجود تغییر نکرد؛ فقط test DB ایزوله استفاده شد. Build خروجی `.output` و `.wrangler` را تولید کرد.
- گزارش مرجع: `docs/audit/12_MASTER_AUDIT_REPORT.md`; اقدام بعدی صرفاً پذیرش مالک در hostی است که HTTP و PostgreSQL مجاز دارد، نه شروع roadmap توسعهٔ جدید.

- تاریخ آخرین بررسی: 2026-12-10 (Asia/Shanghai).
- Goal توسعهٔ B00–B12 بسته شده است؛ این checkpoint مربوط به handoff و پذیرش مالک است و نقشه‌راه توسعه را از نو شروع نمی‌کند.
- گزارش نهایی: `docs/FINAL_HANDOFF_REPORT.md`. راهنمای پذیرش دستی: `docs/MANUAL_ACCEPTANCE_TESTS.md`.
- checkpoint جدید پس از اصلاح ممیزی مستقل: 30 معیار تأییدشده و 10 پیاده‌سازی‌شده اما تأییدنشده؛ جدول کامل در `docs/FINAL_HANDOFF_REPORT.md` و `docs/implementation-progress.md`.
- آخرین آزمون‌ها پس از اصلاحات: SQLite backend 116 passed / 4 PostgreSQL-only skipped؛ frontend 262 passed از 18 فایل؛ TypeScript و client/SSR build موفق؛ `manage.py check` بدون ایراد؛ `makemigrations --check --dry-run` بدون migration جاافتاده.
- پایگاه فعال محلی: SQLite موجود، migration شده و دست‌نخورده. شمارش داده‌ها: یک روان‌شناس عادی، صفر superuser/staff، صفر بیمار/کلینیک/عضویت/plan/subscription/assignment/ticket، 13 import record/form/version draft، 510 سؤال، 2,088 گزینه، صفر نسخهٔ executable.
- منابع ارزیابی: 13 فایل واردشده/13 نسخه draft، 510 سؤال، 2,088 گزینه، zero clinical/development executable در پایگاه مالک. هیچ source JSON تغییر نکرد. migrationهای assessments.0007 و organizations.0004–0005 افزایشی و روی SQLite اعمال شدند.
- `.env` محلی تازه با secret تصادفی development و `DATABASE_URL` خالی ساخته شده است؛ سرویس‌های خارجی تنظیم نشده‌اند.
- وضعیت سرویس فعلی: هیچ process/listener فعال برای PostgreSQL/Django/Vite باقی نمانده. Vite آدرس `http://127.0.0.1:8080/` را اعلام کرد اما GET timeout شد. درخواست health به `http://127.0.0.1:8000/api/v1/health/` نیز timeout شد. هر دو فرایند متوقف شدند. PostgreSQL 18.4 هنگام bind به `127.0.0.1:5432` با `Permission denied` متوقف شد؛ هیچ سرویس/URL پاسخگو تأیید نشد.
- یک مسیر خوشهٔ جدید و محلی `backend/.local-postgres-dev` مقداردهی اولیه شد اما server بالا نیامد و هیچ دادهٔ برنامه‌ای وارد آن نشد. آن را DB فعال فرض نکنید؛ هیچ دیتابیس موجود یا فایل assessment دست‌کاری نشده است.
- دادهٔ synthetic از فرمان جدید `setup_local_acceptance` فقط در test DB ساخته و runner آن آزموده شد؛ این فرمان در پایگاه مالک اجرا نشده است. در پایگاه فعلی مدیر سامانه، بیمار، clinic و version اجرایی development وجود ندارد. فرمان نیازمند شماره‌های synthetic تازه است، رمز پیش‌فرض ندارد و خارج DEBUG رد می‌شود.
- آزمون مرورگری E2E اجرا/تأیید نشده؛ میزبان loopback/browser را timeout/deny می‌کند. در یک میزبان دارای مجوز socket، راهنمای شروع سرویس‌ها و بررسی HTTP را دنبال کنید و نتیجهٔ واقعی را به test-results.md اضافه کنید.
- محدودیت‌ها/نیازهای مالک: Terms/Privacy معتبر؛ نسخهٔ synthetic و مجاز برای runner؛ WAF/proxy؛ canonical origin؛ DB میزبان؛ اسکن بدافزار/ذخیره‌سازی؛ providerها و تصمیم‌های privacy/licensing. موتور تحلیل، scoring، تشخیص و خروجی بالینی خارج از محدوده‌اند.

## نتیجهٔ اصلاحات ممیزی مستقل — آخرین checkpoint

- ۱۰ یافته در `docs/INDEPENDENT_AUDIT_CORRECTIONS.md` با علت، اصلاح، آزمون و محدودیت ثبت شدند: clinic entitlement، lifecycle/renewal، کاتالوگ/count، setup synthetic، public-media proxy، CSRF 8080، discount code/redemption، لینک absolute، Admin question/version workflow و verification.
- regression نهایی SQLite: 116 passed، 4 skipped؛ PostgreSQL جدید به همان محدودیت loopback bind قبلی برخورد می‌کند و بازتلاش نشده. PostgreSQL قدیمی 100-pass پیش از اصلاحات است.
- فرانت‌اند: 262 passed، typecheck و build موفق. هیچ browser E2E یا HTTP integration جدیدی ادعا نشده؛ socket/loopback این میزبان پیش‌تر timeout شده بود.
- Remaining owner action: در میزبان محلی دارای loopback، مهاجرت/health/Admin/frontend را طبق `docs/development-setup.md` اجرا کنید؛ سپس با شمارهٔ synthetic تازه `setup_local_acceptance` را اجرا و MA-01–MA-22 را دنبال کنید.
## Phase 5D public preview — owner approval and deployment checkpoint

The owner reports that the ED25519 fingerprint was independently verified through the authenticated Liara console and matches the pinned key. This owner-reported verification supersedes the earlier pending status for the limited preview; Codex did not access the provider console directly.

The Nginx public allowlist, Compose overlay, root publication script, and rollback script are prepared. Only informational pages and read-only CMS routes allow GET/HEAD without Basic Auth. Other routes retain Basic Auth, private media returns 404, and noindex remains enabled. Existing SSL is reused; renewal is configured for webroot validation and an Nginx reload hook.

Scripts: `scripts/phase5d-root-publish-public-preview.sh` and `scripts/phase5d-root-rollback-public-preview.sh`. No remote command was run from Codex and the VPS has not yet been publicly changed by this checkpoint. The local Compose merge passed. Windows `bash.exe` could not start in this sandbox, so the owner must normalize line endings and run `bash -n` on the VPS before root execution. External HTTPS and live status remain pending.

## Phase 5D publication rollback follow-up

The owner reports that initial publication reached the successful homepage probe, then timed out on the next loop iteration: `https://ravancheck.ir/about` (10-second curl cap). Automatic rollback completed; snapshot path reported by the owner: `/opt/ravancheck-staging/.backups/phase5d-public-preview-20261221T011133Z`.

A targeted isolated test is prepared. It first checks rollback health, UFW, SSH 38222 and loopback-only bindings, then runs a separate Nginx container on loopback ports 18082/18444 against the existing private Docker network and read-only static volume. It checks informational pages, public CMS routes, frontend JS/CSS, protected routes, private media, HTTP redirect and ACME webroot without reopening public ports or changing the database. Each probe logs URL and curl timing; failure prints Nginx/frontend/backend logs and a resource snapshot. No cause has yet been established and no retry of public activation is authorized by this checkpoint.

## Private candidate startup race follow-up

The owner reports the isolated candidate's first HTTPS request failed with curl exit 7/HTTP 000 immediately after startup. This indicates the probe could not connect at that instant; it does not explain the earlier `/about` timeout. The private-check script now records Docker `HostConfig.PortBindings` and `docker port` mappings, prints the host listener snapshot, waits through a bounded readiness loop on Nginx's local `/robots.txt`, and tests `/about` first with the unchanged 10-second route timeout. No public activation was attempted.

## Candidate Docker network correction

The owner reports `HostConfig.PortBindings` for loopback 18082/18444 but `NetworkSettings.Ports` null, so Docker did not install active bindings and the immediate curl exit 7 was a candidate networking failure, before HTTP/TLS or SSR. Local inspection showed the test overlay attached its Nginx candidate only to the existing `ravancheck-staging_private` network; the working Nginx service uses both `ravancheck-staging_private` and `ravancheck-staging_edge`. The private-test overlay now attaches to both existing networks, retains loopback-only host mappings, and asserts both network attachments plus `docker port` mappings before readiness.

A separate authenticated diagnostic is prepared for `/about` through the working loopback HTTPS endpoint on port 18443. Curl prompts locally for the Basic Auth password; it is not embedded in commands. No password is stored or sent in chat. Public deployment remains stopped pending successful private checks.

## SSR internal HTTPS redirect fix — local checkpoint

Code tracing confirmed the app-level defect: the staging Compose config enables Django SSL redirect and trusts `X-Forwarded-Proto`; SSR calls use `DJANGO_ORIGIN=http://backend:8000`. The homepage `requestPublicContent` already marked its internal call HTTPS, but Editorial requests through `djangoRequest` and server-side sitemap fetches did not. Node fetch follows redirects by default, so Django could redirect those internal HTTP requests to TLS on the HTTP-only `backend:8000` listener and leave the outer SSR request waiting. No SSR route calls the public RavanCheck domain for these CMS reads.

Fixed shared internal SSR transport to send `X-Forwarded-Proto: https` and fail closed on unexpected redirects; applied the same contract to sitemap requests. All editorials and legal pages share the fixed transport. Local verification: TypeScript pass; targeted frontend 34/34 tests pass; production node-server build pass. Direct actual VPS verification remains pending deployment of the candidate frontend image; no VPS services/config/data changed.

Registry access timed out while resolving the ECR Node base. The existing local Linux/amd64 frontend runtime image was used as the base for an offline candidate carrying the successfully built SSR output. Candidate tag `ravancheck/frontend:phase5d-ssr-https-forwarded-proto`, image ID `sha256:94efaf713cd0774701508b8435151328f2dd45ca0e7e73fdffb22c84a3afdb1c`; archive `.image-export/ravancheck-phase5d-ssr-https-forwarded-proto.tar`, SHA256 `3e4a356dde2b1142bc3c48987e96f4f7e963348fdea690fbdc15668f4443d5a1`. Node server entry syntax check inside the image passed. No transfer or VPS activation occurred.

## Public allowlist corrected for staged CMS availability

The owner reported `/privacy` returned 404 in the last private route run. The actual staging seed creates PublicPage rows for home, about, pricing and contact; it creates no blog PublicPage and no LegalDocument rows. Django's public legal view returns 404 without a published document, and sitemap includes those routes only when the corresponding CMS rows are published. To keep public exposure default-deny, the public Nginx allowlist now omits `/privacy`, `/terms`, `/blog[/...]`, and blog/articles/legal API paths. The combined private test expects those paths to retain Basic Auth (401).

The private route checker now records all route/method mismatches and continues through the full list, then reports every failure together. It covers the seeded public pages and their public CMS APIs, favicon/assets, sitemap, public media/private media behavior, protected application paths and write methods. No frontend image or existing service is restarted by the test. Local Compose config parse passed; VPS test remains pending owner execution.

## Phase 5D public preview route corrections (2026-12-21)

- Private and publication checks now treat `/assessments/` as a canonicalization check: record `Location`, require HTTP 307 to the same-host `/assessments`, then require the canonical destination to return 200.
- `/sitemap.xml` is explicitly disabled with 404 in the noindex preview. The public sitemap API is no longer allowlisted and remains behind Basic Auth; unpublished legal/blog routes likewise remain protected.
- ACME webroot parent directories are explicitly 0755 and challenge files 0644. Both checks verify Nginx worker UID 101 can read the mounted challenge file before requesting it over HTTP.
- Updated private and public deployment scripts plus the candidate Nginx config. Local `bash -n` could not run because the Windows bash launcher was inaccessible in this environment. No files have been uploaded, no VPS test has run, and no public deployment was attempted. The next owner step is the supplied strict-host-key PowerShell transfer and private-test block.

## Phase 5D database guard correction (2026-12-21)

- The failed run emitted only a combined guard message; the pre/post values were not logged. The post-rollback ID and uptime establish the current database is intact, but do not reveal which pre/post comparison operand differed during the failed run.
- Publication Compose calls now use explicit project `ravancheck-staging`. Database IDs are resolved through Docker inspect to canonical lowercase 64-character IDs, and the Compose project label is checked. Mount signatures compare sorted stable fields (type, name, source, destination, read/write, propagation) instead of raw JSON serialization.
- Guard remains mandatory. On mismatch, script prints both IDs, project names, and complete canonical mount signatures before rollback. No local or remote publication/test was run after this change; remote `bash -n` is a hard gate in the owner command.

## Public preview Basic Auth popup — targeted frontend fix (2026-12-21)

- TanStack Router 1.170.42's effective default preload mode is `intent`; `getRouter()` had not overridden it. Public CMS navigation can include routes outside the public Nginx allowlist, so hover/focus route preloads can issue a protected document or loader API request and receive Nginx Basic Auth `401` with `WWW-Authenticate`.
- `getRouter()` now sets `defaultPreload: false`, so links load only after navigation. Nginx and all Basic Auth rules remain unchanged; the session endpoint remains protected. This avoids exposing session/account data to unauthenticated callers.
- Targeted app-routing test passed 4/4; production frontend build passed. Built image `ravancheck/frontend:phase5d-public-prefetchfix` from the exact existing Node 26.15.1 runtime image and newly built output; the previous frontend/rollback tags were preserved. Archive SHA-256 is recorded beside the image archive.
- The first registry-based Docker build could not resolve ECR metadata (TLS handshake timeout). The local cached runtime image path succeeded.
- Real public Chrome Network verification is still pending: this execution environment cannot reach `ravancheck.ir` (connection timeout) and Chrome automation capture timed out. The exact URL seen in the owner's browser cannot be claimed. Owner-assisted deployment and a no-auth browser check are required to complete live verification.

## Local sync after owner-reported public activation

The owner reports that the public preview is active on the VPS and that both the public site and Django Admin login were verified in a real browser. This local checkpoint did not deploy or contact the VPS.

- `deploy/nginx/staging-public-preview.conf` now matches the reported live edge behavior: no server-level Basic Auth, `proxy_hide_header Referrer-Policy`, and `Referrer-Policy: same-origin`. HTTPS, noindex, Django authentication/CSRF/authorization, and private-media 404 remain in place.
- Public Compose configurations no longer mount the obsolete htpasswd file. The base private staging Compose and `deploy/nginx/staging.conf` retain it for the private-mode rollback path.
- Route checks now expect public/Admin login entry to load, dashboard pages to redirect to login, protected dashboard APIs to return Django 401 without `WWW-Authenticate`, health/session endpoints to respond normally, and unpublished routes/private media to remain unavailable.
- Failed publication remains fail-closed and restores the private Basic Auth configuration. The standalone rollback script requires `RESTORE_PRIVATE_BASIC_AUTH=YES` to make that effect explicit.
- Owner-reported browser results are not independently reproduced here. Public frontend shells must continue to rely on Django/session authorization before showing sensitive content.

## Rollback policy review — public configuration must stay public

- Automatic publisher rollback now snapshots the active public Nginx config, public Compose overlay, renewal config, timer state, and reload hook before changing anything. It restores those public files and reapplies Nginx using the public Compose overlay. It never removes the public config or invokes private `staging.conf`.
- The updater now requires an already active public config and rejects Basic Auth directives or htpasswd mounts in either the current public files or candidate files. It does not add or delete UFW rules; ports 80/443 must already be allowed.
- Manual private rollback requires `RESTORE_PRIVATE_BASIC_AUTH=YES`, a real interactive terminal, and the typed phrase `RESTORE PUBLIC TO PRIVATE BASIC AUTH`. Automatic rollback cannot pass that gate.
- The private candidate check now verifies the current public service and ports and checks for any `WWW-Authenticate` response while retaining Django API 401 and private-media denial assertions.
- Local regression suite: 7/7 pass. Bash syntax and all three relevant Compose renders pass. No VPS, database, volume, image, or service was changed.

## Phase 5D deployment safety corrections — local only

- Publisher signals now exit through the transaction cleanup path; the public release pointer switches atomically on Linux, and the same exclusive lock rejects concurrent updates. Candidate Compose and effective Nginx configuration are validated before activation. Live Nginx identity, certificate mount, ports, effective `nginx -T`, and the database container/mount signature are checked before and after the operation.
- Snapshots now checksum the public release, private emergency configuration, Certbot renewal file, timer state, hook state, and previous release target. Automatic rollback restores the previous public release and only reports success after Nginx health, HTTPS 200, absence of `WWW-Authenticate`, and all required security headers are verified. Explicit emergency private rollback is separately gated, lock-protected, checks the Basic Auth challenge, and leaves UFW rules untouched.
- Added local failure-injection tests for HUP/SSH interruption handling, candidate validation and Compose mismatch, reload and rollback failures, incomplete snapshots, concurrency, and database identity/mount mismatch. The test harness uses an on-disk pointer adapter on Windows because Windows cannot atomically replace directory junctions; this adapter is outside the production helper, and the Linux symlink replacement path is separately asserted.
- Verification: 21/21 local regression tests passed; `bash -n` passed for the publisher, emergency rollback, private checker, and transaction helper. Compose `config --quiet` passed for staging, staging plus public preview, and isolated private test using `.env.staging.example`.
- No VPS connection, remote command, public deployment, Docker build/run, image/container/database/volume change, or firewall change occurred. Actual Nginx candidate parsing, live service health/HTTP/header checks, Docker mount identity, and UFW behavior still require an owner-authorized VPS run.

## Phase 5D transaction hardening — prepared for isolated validation

- Live activation and rollback now force-recreate only Nginx (`--force-recreate --no-build --no-deps nginx`), require a changed Nginx container ID, compare Docker's actual bind source and mounted-file SHA256 to the target release, and compare the extracted `nginx -T` default.conf SHA256 to the target bytes.
- Version 2 snapshots now record Certbot timer ActiveState, enabled and masked markers, unit-file state and mask scope. Restoration verifies the exact supported state. Older snapshots remain in place; emergency rollback of a legacy snapshot requires an additional explicit acknowledgement because enabled/masked history was never recorded.
- A version 3 durable transaction journal is fsynced before activation and updated through rollback. It includes the database container ID and mount-signature digest. On a later invocation, an interrupted public transaction is recovered and verified before any new update; `PHASE5D_RECOVERY_ONLY=YES` stops after recovery.
- Lock directories are published atomically with owner identity (PID, boot ID and process start ticks). A dead owner's lock is quarantined, never deleted; a live owner is never displaced. An incomplete lock/reaper marker remains fail-closed for manual inspection.
- The isolated private checker handles HUP, records its candidate/canary cleanup journal and lock, recovers an interrupted candidate on its next run, and verifies the candidate mount and effective configuration fingerprints. Backup retention is indefinite and no automatic pruning is present.
- Recovery-only mode now fails closed if no public transaction journal exists, so it cannot print a false recovery-success message. The isolated VPS procedure describes this owner-approved recovery path and stop conditions in `docs/phase-5/PHASE_5D_ISOLATED_VPS_VALIDATION.md`; it does not include public publication.
- Final local verification: 30/30 regression/failure-injection tests, 4/4 Bash syntax checks, and 3/3 Compose parse checks passed. Tests are local simulations; actual Docker/Nginx mount, timer, HTTPS and rollback runtime checks remain for the isolated VPS stage.

## Isolated VPS runner final review

- Added `scripts/phase5d-root-isolated-validation.sh`. It uses a unique lowercase Compose project and unique work directory, never writes existing candidate or live config, and only brings down its own project.
- The same capture functions validate the original and post-cleanup HTTPS snapshots over identical routes, while the final service/database/volume/firewall comparison runs after candidate cleanup. HTTP ACME body and redirect assertions are separate from HTTPS header assertions; the runner explicitly does not claim a Django CSRF test from Nginx method handling.
- Image ID, actual loopback-only bindings, required read-only mounts, mounted checksum, effective Nginx config, and active Basic Auth are checked. `auth_basic off` and a legacy unused htpasswd mount are reported separately.
- Local validation: 37/37 regression and mocked failure-injection tests passed; `bash -n` passed. No VPS command was run, so Phase 5D remains pending owner-run isolated validation.

## Phase 5D isolated VPS validation — closed milestone

The owner reports the actual isolated VPS run completed with `PHASE5D_ISOLATED_VALIDATION_PASSED`: 37/37 local regression tests and 17/17 candidate HTTPS route checks passed; candidate Nginx image/configuration, loopback-only ports, read-only mounts, no active Basic Auth, ACME challenge and HTTP redirect were verified. Live service identities/health, database identity/mounts, volumes, firewall and public HTTPS responses remained unchanged, and the isolated candidate was cleaned up.

The existing live public configuration was not changed. The separately tested local candidate was not deployed. This milestone does not claim complete authenticated application/browser security testing or Django CSRF runtime verification. Phase 5D isolated validation is closed; the next unfinished product phase in the backend roadmap is B10 (API reconciliation and defect repair), partially complete. See `docs/backend-roadmap.md`, `docs/api-integration-plan.md` and `docs/audit/10_REMAINING_WORK_ROADMAP.md` for evidence and outstanding work.

## Release a65751a backup restore blocker — 2026-12-23

- The pre-existing backup recipient was `age-pq`; no matching local identity was found. The available ED25519 SSH identity is not an age identity. Existing encrypted snapshots were preserved.
- Installed official age v1.4.0, generated a new local post-quantum identity under `%LOCALAPPDATA%\RavanCheck\age\` with an ACL limited to the owner, SYSTEM, and Administrators, and passed a harmless local encrypt/decrypt round trip. Only its public recipient was transferred to the VPS.
- Created `/opt/ravancheck-staging/.backups/ravancheck-release-a65751a-new-recipient-20261223T194322Z` with eight encrypted archives covering the database, four storage volumes, configuration/secrets, TLS, and rollback images. Local SHA256 verification passed for all ten manifest entries. The old recipient is retained inside the new snapshot; the prior snapshot also remains intact.
- The PowerShell 5.1 restore script now verifies Docker inspect JSON labels, a network-isolated PostgreSQL 16 container, restricted tmpfs, and absence of persistent volume/bind mounts. Restore passed with 54 migrations and zero invalid indexes. Temporary plaintext and the disposable container were removed; no restore volume was created.
- Live service container IDs, PostgreSQL volume `ravancheck-staging_pgdata`, and HTTPS home response remained unchanged/healthy. No release activation, service restart, database write, SSL change, firewall change, or Git operation occurred.
- This closes the restore blocker for the new recipient backup only. The older encrypted backup remains preserved but cannot be decrypted unless its original private identity is recovered. Release a65751a was not activated.

## انتشار نهایی preview-a65751a — ۲۰۲۶-۱۲-۲۶

وضعیت «نسخه فعال نشده» در ثبت ۲۳ دسامبر تاریخی است و با نتیجهٔ این بخش جایگزین می‌شود. commit فعال‌شده روی VPS دقیقاً `a65751add1e0f1d317af2ec97a228c9c8b99d152` است؛ این ثبت به commit مستندات بعدی اشاره نمی‌کند.

- Backend فعال: `ravancheck/backend:release-a65751a`، شناسهٔ image برابر `sha256:a7c593dbc1e62f19f991161baf53fb5b84effaf23cdbdb7e4e8bf4dfda152351`. Frontend فعال: `ravancheck/frontend:release-a65751a`، شناسهٔ image برابر `sha256:a82771263d7e87bf382a6d3008c50417863bf9954af6fd1a37ac4118310724c4`. هر دو `linux/amd64` و دارای revision همان commit هستند.
- پشتیبان رمز‌شدهٔ تازه در `/opt/ravancheck-staging/.backups/ravancheck-release-a65751a-final-20261226T075947Z-cd036226e5a0` تهیه شد. هر ۱۱ ورودی `SHA256SUMS` تطبیق داشت. dump در PostgreSQL 16 دورریختنی بازیابی شد و فهرست ۵۴ migration با snapshot برابر بود. آرشیو فیزیکی PostgreSQL با `pg_verifybackup` و آرشیوهای volume، تنظیمات، TLS و imageهای قبلی از نظر رمزگشایی/ساختار بررسی شدند. کلید خصوصی محلی باقی ماند؛ بکاپ‌های قبلی حذف نشدند.
- هیچ migration اجرا نشد. `collectstatic --noinput` اجرا شد؛ در اجرای موفق نهایی ۱۷۵ فایل بدون تغییر بودند. دیتابیس همان container `efb7904ada9573d1a5ad820064e65ea8051d8e8be3afbdfc68180dbaa64f8c12` و volume پایدار `ravancheck-staging_pgdata` را حفظ کرد. هر پنج volume، Nginx، SSL و UFW حفظ شدند.
- Smoke test موفق: apex و `www`، خانه، about، contact، pricing، login، dashboard، assessments، Django Admin login و CSS آن `200`; health API `200`; APIهای patients و dashboard بدون نشست `401`; private media `404`; HTTP به HTTPS `308`. TLS معتبر، هدرهای امنیتی و `noindex` تأیید شدند و `WWW-Authenticate` وجود نداشت. چهار سرویس پس از پایان healthy بودند.
- در یک تلاش واسط، مقایسهٔ خام ترتیب mountهای Docker false-positive داد و rollback خودکار انجام شد؛ آرایهٔ mountها نرمال شد و تلاش بعدی با موفقیت پایان یافت. پایش بیرونی در تلاش موفق دو پنجرهٔ پاسخ‌ندادن حدود ۵٫۹ و ۸٫۸ ثانیه ثبت کرد؛ در rollback قبلی نیز حدود ۵٫۷ و ۱۲٫۵ ثانیه مشاهده شد. بنابراین انتشار بدون قطعی نبود.
- آزمون مرورگری احرازشده با اعتبارنامهٔ واقعی پس از انتشار انجام نشد؛ پذیرش مرورگر candidate با حساب‌های مصنوعی پیش‌تر موفق بود. نسخهٔ فعال VPS فقط همان commit بالا است؛ تغییرات مستندات و ابزارهای محلی این ثبت هنوز منتشر نشده‌اند.
