# ممیزی routeها و رابط frontend

تاریخ: ۱۷ دسامبر ۲۰۲۶. این گزارش بررسی source، آزمون‌ها و build را از مشاهدهٔ زندهٔ مرورگر تفکیک می‌کند.

## دامنه و نتیجه

- ۵۸ route component مبتنی بر TanStack Router شمارش شد. Build تولید client و SSR با موفقیت پایان یافت و typecheck و ۲۶۲ آزمون frontend پاس شدند.
- مسیرها در گروه‌های عمومی (خانه، درباره، تماس، فهرست/جزئیات ارزیابی، پلن‌ها، ورود/ثبت‌نام/بازیابی، قوانین، وبلاگ، robots و sitemap)، پنل روان‌شناس (داشبورد، ارزیابی، بیمار، assignment، نتیجه، اشتراک/پرداخت، پشتیبانی و تنظیمات)، پنل کلینیک (داشبورد و فهرست‌های محدود بیمار/روان‌شناس، assignment، نتیجه، اشتراک، پشتیبانی و تنظیمات) و `/assessment/$token` قرار می‌گیرند.
- سرویس‌های API در source موجودند: auth، account، dashboard، workspace، results، subscription، support، clinic، runner، public و editorial. این شواهد اتصال واقعی شبکه نیست.
- `frontend/AGENTS.md` رعایت شده؛ در این audit هیچ فایل frontend یا fixture تغییر نکرد.

## قابلیت‌ها و محدودیت‌ها

SSR loaders برای محتوای عمومی، editorial، مقاله و فهرست ارزیابی به backend متکی‌اند. صفحه‌های خصوصی حالت‌های auth/denied/empty در کد دارند؛ پاسخ خام HTML از سرور اجراشده دریافت نشد. API نتایج فقط خلاصهٔ فهرست را فراهم می‌کند؛ جزئیات گزارش، پاسخ‌ها، مقایسه و PDF در adapter به‌صورت fail-closed باقی می‌مانند. مسیرهای حساس کلینیک نیز endpoint/adapter کامل ندارند. این رفتار نباید با دادهٔ نمایشی یا گزارش بالینی جایگزین شود.

صفحات ورود، ثبت‌نام، فراموشی رمز، داشبورد فردی، بیمار، runner، پرداخت توسعه، تیکت، تنظیمات و صفحات کلینیک از نظر source و آزمون‌های unit/component بررسی شدند، اما هیچ journey مرورگری یا route-to-API زنده قابل تأیید نیست. Public content فعلی در DB خالی است؛ بنابراین ظاهر نهایی محتوا از build به‌تنهایی قابل نتیجه‌گیری نیست.

## Build و کیفیت

`bun run build` و `bun x tsc --noEmit` موفق. `bun run test`: ۲۶۲ passed در ۱۸ فایل. `bun run lint` شکست خورد: ۵۸۰ خطای `prettier/prettier` و ۴۰ هشدار `react-refresh/only-export-components` در ۲۷۵ فایل. خطاها در این ممیزی اصلاح نشدند تا دامنهٔ audit به تغییر سورس تبدیل نشود.

## موارد لازم برای پذیرش مالک

پس از رفع دسترسی loopback، صفحهٔ خانه و SSR HTML، مسیر auth، dashboard روان‌شناس، ایجاد بیمار، ساخت assignment، تکمیل runner و نتیجهٔ «تحلیل در دسترس نیست» را در browser آزمایش کنید. report detail/answers/PDF را تا زمان طراحی مجاز و پیاده‌سازی API نباید به‌عنوان قابلیت موجود معرفی کرد. با viewport موبایل/تبلت نیز layout، focus و خطاهای فرم دستی بررسی شوند؛ آزمون accessibility در این ممیزی اجرا نشد.
