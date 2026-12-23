# ماتریس تکمیل ویژگی‌ها و معیارها

تاریخ شواهد: ۱۷ دسامبر ۲۰۲۶. واژهٔ «تأییدشده» در این جدول فقط به شواهد همین ممیزی (آزمون تازه، وضعیت read-only یا بررسی source) اشاره دارد؛ route داشتن به‌تنهایی به معنای کارکرد browser نیست.

## وضعیت ۴۰ معیار MASTER_SPEC

| # | معیار | وضعیت ممیزی | شاهد و کار باقی‌مانده |
|---:|---|---|---|
| 1 | اجرای Django با تنظیمات مستند | IMPLEMENTED_BUT_UNVERIFIED | `manage.py check` موفق است؛ `runserver` به پاسخ HTTP نرسید. روی host مجاز دوباره start/health شود. |
| 2 | معماری DB و قیدها | VERIFIED_COMPLETE (SQLite) | مدل‌ها و unique/FK، migration check و `PRAGMA quick_check=ok`; PostgreSQL جاری جداست. |
| 3 | migration محلی و وضعیت PostgreSQL | VERIFIED_COMPLETE (SQLite) | `makemigrations --check --dry-run` و `migrate --check` موفق؛ ۴ تست PG-only skipped. اجرای تازه PostgreSQL لازم است. |
| 4 | Admin و احراز مدیر امن | VERIFIED_COMPLETE (آزمون کد/کلاینت) | Admin model registry و importer/version regression در backend tests؛ مرور دستی زنده انجام نشد. |
| 5 | ثبت‌نام/ورود/بازیابی/خروج موبایلی | IMPLEMENTED_BUT_UNVERIFIED | auth backend و آزمون‌ها پاس؛ SMS فقط development/test adapter؛ browser flow و OTP زنده انجام نشد. |
| 6 | نقش، مالکیت و مجوز backend | VERIFIED_COMPLETE (تست API) | آزمون‌های 401/403 و مالکیت؛ clinic manager محدود و read-only؛ آزمون زندهٔ HTTP باقی است. |
| 7 | همهٔ محتوای ویرایشی public از Admin | PARTIALLY_IMPLEMENTED | SiteSettings/PublicPage/FAQ/Nav/Article/Legal موجود؛ testimonials/asset library و بعضی section editors dedicated نیستند و JSON خام لازم است. |
| 8 | Importer از Admin و management command | VERIFIED_COMPLETE (ایزوله) | importer مشترک، dry-run، preview/confirm، batch validation، tests؛ UI مرورگری باز نشد. |
| 9 | فرم‌های معتبر به‌صورت draft؛ رد invalid/duplicate | VERIFIED_COMPLETE | ۱۳/۱۳ source valid، ۱۳ import record با hash منطبق، draft؛ importer tests invalid/duplicate دارند. |
| 10 | نسخه، media و source mapping | VERIFIED_COMPLETE (متن موجود) | `source_position`, hash, version FK و آزمون clone؛ source فاقد id/image و source wording در DB حفظ شده است. |
| 11 | ویرایش سؤال/گزینه/تصویر و workflow نسخه | VERIFIED_COMPLETE (Admin test client) | clone نسخه و افزودن question/option در tests؛ file/browser interaction تأییدنشده. |
| 12 | ساخت/فهرست/ویرایش/history بیمار | IMPLEMENTED_BUT_UNVERIFIED | API و test code دارند؛ Browser و route-to-API واقعی در این محیط پاسخ نداد. |
| 13 | جداسازی بیمارها | VERIFIED_COMPLETE (تست) | patient APIs با queryset مالک؛ regression خارجی ID 404/deny. |
| 14 | بارگذاری و retrieval فایل مجاز | VERIFIED_COMPLETE (تست) | endpointهای owner-scoped و media validation؛ malware scanning و storage عملیاتی نیست. |
| 15 | assignment در synthetic | VERIFIED_COMPLETE (test DB) | فرمان acceptance و runner pipeline تست شده‌اند؛ روی DB مالک اجرا یا browser آزموده نشدند. |
| 16 | پیوند امن بدون حساب بیمار | VERIFIED_COMPLETE (API tests) | token hash-only، لینک absolute، runner مستقل از session، no-referrer/no-store؛ HTTP واقعی نه. |
| 17 | انقضا/ابطال | VERIFIED_COMPLETE (API tests) | state سمت Django و سناریوهای تست؛ browser stateها نه. |
| 18 | اعتبارسنجی/ثبت نهایی | VERIFIED_COMPLETE (API tests) | پاسخ‌های version-bound و گزینه‌های معتبر؛ تکرار خودکار بعد از نتیجه نامعلوم ممنوع. |
| 19 | پاسخ ساختاریافته و نسخه‌محور | VERIFIED_COMPLETE (API tests) | OneToOne submission و version FK/validation؛ دادهٔ فعلی هنوز submission ندارد. |
| 20 | atomic one-time و concurrency | IMPLEMENTED_BUT_UNVERIFIED | قید one-to-one و SQLite duplicate test؛ PostgreSQL concurrency جاری skipped، نتیجه قدیمی مدرک جاری نیست. |
| 21 | نمایش صادقانهٔ analysis unavailable | VERIFIED_COMPLETE (API/UI tests) | backend `analysisStatus=unavailable`; هیچ scoring/fake report ایجاد نمی‌شود. |
| 22 | اشتراک فردی و entitlement/renewal | VERIFIED_COMPLETE (SQLite tests) | active/pending/fail/early renewal/discount regressions پاس؛ provider واقعی وجود ندارد. |
| 23 | انقضا و دسترسی تاریخی | VERIFIED_COMPLETE (منطق/API test) | grace و pre-issued patient link آزموده شده؛ actual report/PDF endpoint وجود ندارد. |
| 24 | membership/seat در Admin | VERIFIED_COMPLETE (tests/source) | مالک سامانه Admin-authoritative، capacity/active membership مدل دارد؛ کلینیک فعلی خالی است. |
| 25 | کلینیک فقط زیر کنترل مالک | VERIFIED_COMPLETE (tests/source) | clinic subscription در Admin، clinic checkout/transactions عرضه نمی‌شود. |
| 26 | مدیر کلینیک read-only و محدود | VERIFIED_COMPLETE (API tests) | API scoped و عدم ارائهٔ حساس؛ routeهای گزارش/patient documents disabled. |
| 27 | checkout توسعه و تاریخچه تراکنش | VERIFIED_COMPLETE (test DB) | quote امضاشده، شبیه‌ساز development، transaction و idempotency؛ پول/درگاه واقعی نیست. |
| 28 | ticket و reply و مالکیت | VERIFIED_COMPLETE (API/Admin tests) | endpoints و attachment permissions در suite؛ browser testing ندارد. |
| 29 | پروفایل، امنیت حساب، لوگوی شخصی | IMPLEMENTED_BUT_UNVERIFIED | endpoint/model/adapter و AccountSettingsApiTests؛ clinic manager profile adapter عمداً unconnected است؛ E2E ندارد. |
| 30 | همهٔ routeهای داخل محدوده به Django وصل‌اند | PARTIALLY_IMPLEMENTED | ۵۸ route source؛ زیرساخت عمده متصل است، ولی report/answers/comparison/PDF و clinic sensitive routes fail closed/فاقد endpointند. |
| 31 | محتوای public در HTML اولیه SSR | IMPLEMENTED_BUT_UNVERIFIED | route loaders و server-side fetch در source؛ build شد، اما هیچ raw HTTP HTML دریافت نشد. |
| 32 | SEO متغیر در HTML اولیه | IMPLEMENTED_BUT_UNVERIFIED | SEO adapter/head loader و tests؛ domain/site data خالی، HTML خام جاری مشاهده نشد. |
| 33 | sitemap/canonical/robots/private restrictions | IMPLEMENTED_BUT_UNVERIFIED | source و Vitest tests؛ دامنهٔ واقعی تنظیم نشده و HTTP پاسخ‌گو نبود. |
| 34 | build و typecheck مستقل | VERIFIED_COMPLETE | `bun x tsc --noEmit` و `bun run build` در همین ممیزی exit 0. |
| 35 | نبود preview/fixture در production | VERIFIED_COMPLETE (محدود به شواهد آزمون) | Vitest preview boundaries پاس؛ bundle scan markerهای مشخص را نیافت؛ این تضمین کل محتوای bundle نیست. |
| 36 | backend tests | VERIFIED_COMPLETE (SQLite) | pytest تازه: 116 passed, 4 skipped, exit 0. |
| 37 | frontend tests | VERIFIED_COMPLETE | Vitest تازه: 262 passed / 18 files, exit 0. |
| 38 | security workflows و negative permission | IMPLEMENTED_BUT_UNVERIFIED | API tests و source controls وجود دارند؛ browser, PostgreSQL جاری, proxy/WAF, pen-test و malware scan نداریم. |
| 39 | راه‌اندازی محلی تکرارپذیر | IMPLEMENTED_BUT_UNVERIFIED | دستورهای PowerShell و SQLite موجود؛ همین میزبان GET را timeout کرد و مرورگر اجرا نشد. |
| 40 | ثبت محدودیت/موارد خارج محدوده | VERIFIED_COMPLETE | این audit ۱۳ گزارش و checklist ارائه می‌کند؛ prior docs دارای claims تاریخی/کهنه‌اند که در change log علامت‌گذاری می‌شوند. |

**جمع معیارها:** ۲۸ VERIFIED_COMPLETE؛ ۱۰ IMPLEMENTED_BUT_UNVERIFIED؛ ۲ PARTIALLY_IMPLEMENTED؛ سایر وضعیت‌ها برای این ۴۰ criterion استفاده نشدند. هیچ criteria بر اساس ادعای historical PostgreSQL/browser تأیید نشده است.

## نمرهٔ دسته‌های کلان A–S

مبنای شمارش: برای هر دسته، گروه‌های الزام زیر به‌عنوان inventory همین گزارش تعریف شده‌اند؛ هر گروه یک capability مستقل است. گروه‌های مشترک در دسته‌های مختلف فقط در همان دسته شمرده می‌شوند. «تأییدشده» نیازمند اجرای/دادهٔ جاری است؛ وجود source به‌تنهایی به unverified/partial می‌رود. این شمارش درصد محصول نیست.

| دسته | تعداد گروه نیاز | تأییدشده | پیاده‌سازی‌شده اما بی‌تأیید | جزئی | گمشده | موکول‌شده | مانع بیرونی |
|---|---:|---:|---:|---:|---:|---:|---:|
| A عمومی | ۷ | ۲ | ۳ | ۲ | ۰ | ۰ | HTTP/SSR |
| B روان‌شناس | ۸ | ۵ | ۲ | ۱ | ۰ | ۰ | browser |
| C کلینیک | ۵ | ۳ | ۱ | ۱ | ۰ | ۰ | browser/سیاست scope |
| D runner | ۷ | ۶ | ۱ | ۰ | ۰ | ۰ | مرورگر |
| E backend | ۶ | ۴ | ۲ | ۰ | ۰ | ۰ | server HTTP |
| F auth | ۶ | ۴ | ۲ | ۰ | ۰ | ۰ | SMS/browser |
| G database | ۵ | ۳ | ۱ | ۱ | ۰ | ۰ | PostgreSQL |
| H API integration | ۸ | ۵ | ۲ | ۱ | ۰ | ۰ | HTTP؛ report endpoints |
| I Admin/CMS | ۱۲ | ۶ | ۴ | ۲ | ۰ | ۰ | Admin browser |
| J assessment bank | ۷ | ۵ | ۱ | ۱ | ۰ | ۰ | مجوز علمی/JSON آینده |
| K subscription/payment | ۸ | ۶ | ۲ | ۰ | ۰ | ۰ | PostgreSQL/درگاه |
| L analysis engine | ۵ | ۰ | ۰ | ۰ | ۰ | ۵ | owner-deferred |
| M reports/PDF | ۵ | ۱ | ۱ | ۱ | ۰ | ۲ | engine/HTTP |
| N security/privacy | ۱۰ | ۶ | ۳ | ۱ | ۰ | ۰ | WAF, malware, policy |
| O automated tests | ۷ | ۶ | ۱ | ۰ | ۰ | ۰ | PostgreSQL lint |
| P browser E2E | ۶ | ۰ | ۱ | ۱ | ۰ | ۴ | loopback/browser |
| Q SSR/SEO | ۷ | ۲ | ۴ | ۱ | ۰ | ۰ | HTTP/domain |
| R deployment | ۸ | ۱ | ۳ | ۲ | ۰ | ۲ | provider/storage |
| S production readiness | ۸ | ۱ | ۴ | ۱ | ۰ | ۲ | governance/infrastructure |

گروه‌های دسته‌ای به تفکیک و موارد باقی‌مانده در گزارش‌های ۰۱، ۰۳ تا ۱۱ آمده‌اند. این scorecard برآورد مهندسی است و «درصد آمادگی» از آن استنتاج نمی‌شود.

## رجیستر feature و اولویت

| feature | وضعیت UI | backend/API | تست | اولویت و کار باقیمانده |
|---|---|---|---|---|
| سایت عمومی/CMS | صفحه‌ها/حالت‌های loading/error در source | API محتوا و Admin موجود | Vitest/backend؛ بدون HTTP | P1: اثبات Admin→DB→API→HTML |
| Auth | فرم‌های RTL | OTP/password/session/reset/profile | pytest و Vitest؛ بدون E2E | P1: browser journey و تضمین مالکیت code outbox |
| بیمار/اسناد | routeها/formها | CRUD/owner-scoped upload/download | pytest؛ بدون HTTP | P1: verify integration و storage policy |
| runner/assignment | flow و stateها | token/version/validation/submission | pytest | P1: browser + PG concurrency |
| result/report | honest unavailable | summary endpoint فقط؛ detail/answers/PDF نیست | adapter tests | P1/P2: engine contract جداگانه پس از مجوز؛ فعلاً عدم تولید گزارش |
| clinic | read-only screen | محدود به summary/list APIs | pytest + Vitest | P1: پذیرش UI و تعیین scope حساس؛ writeها ممنوع |
| plans/checkout | individual UI | quote/discount/dev-payment/transaction | pytest/Vitest | P1: PG race؛ P2: provider واقعی با مجوز جداگانه |
| support/account | forms/routes | API و Admin | pytest/Vitest | P1: HTTP/admin UI و workflow |
| production SSR/SEO | SSR build و loaders | dynamic public API | unit/build؛ بدون raw HTTP | P1: staging reverse-proxy/metadata verification |
| ops/security | config checks | production guards | check/tests؛ بدون scan/penetration | P0/P1: edge controls, backups, scanning قبل از deployment |

## فاصله‌های کشف‌شده نسبت به اسناد پیشین

- `docs/unresolved-decisions.md` هنوز ادعا می‌کند discount endpoint unavailable است؛ source جاری `apply_discount`, مدل DiscountCode/Redemption، endpoint و frontend adapter دارد. ادعای قدیمی دیگر درست نیست.
- اسناد قبلی دربارهٔ PostgreSQL 100 passed و browser/in-process probes تاریخی‌اند؛ برای اجرای ۱۷ دسامبر مدرک محسوب نمی‌شوند.
- `docs/current-task.md` و راهنمای پذیرش عدد حساب‌های قبلی را نشان می‌دهند؛ پایگاه جاری اکنون دو حساب (superuser و psychologist) دارد.
- گزارش قبلی 30/40 معیار verified است؛ ممیزی جاری مستقل آن را 28/40 بازشماری کرد.
