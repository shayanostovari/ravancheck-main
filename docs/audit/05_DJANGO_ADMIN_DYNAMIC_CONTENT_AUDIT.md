# ممیزی Django Admin و محتوای پویا

## Admin

مدل‌های کاربری/نقش، کلینیک و عضویت، ارزیابی/نسخه/پرسش/گزینه، پلن و تخفیف/اشتراک/تراکنش، تیکت و تنظیمات عمومی در Admin ثبت شده‌اند. کنترل‌های اصلی در source و آزمون client بررسی شدند؛ باز کردن Admin در مرورگر به علت نبود HTTP محلی انجام نشد. در پیکربندی مشاهده‌شده، دسترسی مدل‌های Admin به superuser محدود است. حساب staff به‌تنهایی معادل مجوز مدل‌ها نیست.

## مدیریت محتوای عمومی

SiteSettings، navigation، announcement، PublicPage مبتنی بر JSON، FAQ، blog category/author/article، legal documents، editorialهای auth/dashboard و registration policy وجود دارند. محتوای عمومی فعلی در DB خالی است. Testimonials اختصاصی، کتابخانهٔ دارایی/تصویر و editor اختصاصی برای همهٔ section/banner/buttonها مشاهده نشد؛ بخشی از این محتوا نیازمند JSON خام است. وجود مدل/فرم به معنای انتشار یا SSR زنده نیست.

## Importer و workflow

Importer دارای اعتبارسنجی دسته‌ای، بررسی schema/UTF-8/duplicate keys/اندازه، preview/confirm، نسخه‌بندی و hash است. شواهد آزمون backend برای validation و versioning موجود است. مرور UI Admin زنده انجام نشد. ۱۳ فایل منبع موجود با ۱۳ import record و hash منطبق‌اند؛ ۱۳ ارزیابی و نسخه، ۵۱۰ پرسش و ۲٬۰۸۸ گزینه شمرده شد. همه draft و غیرقابل اجرا هستند. جزئیات در گزارش ۰۶ است.

## محدودیت‌های Admin

- هیچ workflow علمی برای تأیید/انتشار ارزیابی اثبات نشد؛ تمام فرم‌ها draft هستند.
- بخش‌هایی که JSON خام می‌خواهند باید با اعتبارسنجی و پیش‌نمایش Admin تکمیل شوند.
- هیچ asset library یا تست malware فایل اجرایی مشاهده نشد؛ attachment support فقط محدودیت نوع/امضا/حجم دارد.
- ثبت/test contact submission در مدل/Admin موجود است، اما تماس زنده آزمایش نشد.

## پذیرش لازم

در محیط محلی، با superuser توسعه وارد `/admin/` شوید، importer را باز کنید، فایل را ابتدا preview/validate کنید، category را انتخاب کنید و فقط در صورت تأیید مالک فایل مجاز، import را confirm کنید. برای داده‌های فعلی، قبل از هر تغییر در DB مالک backup و رضایت لازم است؛ audit خودش هیچ رکوردی را ایجاد یا ویرایش نکرده است.
