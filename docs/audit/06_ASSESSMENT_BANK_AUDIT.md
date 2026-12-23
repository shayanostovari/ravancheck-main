# ممیزی بانک ارزیابی و دادهٔ importer

## شمارش جاری

بررسی read-only فایل‌ها و SQLite موجود: ۱۳ فایل JSON، ۱۳ فرم، ۵۱۰ پرسش، ۲٬۰۸۸ گزینه؛ ۱۳ import record و ۱۳ version. هر ۱۳ فایل UTF-8 و معتبر طبق schema مورد انتظار parser بودند و hash هر فایل با رکورد import متناظر یکسان بود. هیچ فایل ورودی تغییر نکرد.

تمام ۱۳ assessment دارای `published=0` هستند؛ ۱۳ نسخه draft بوده، `is_clinically_executable=0` و `is_development_executable=0`. در نتیجه هیچ موردی در وضعیت جاری قابل assignment/runner نیست. این عدد «تعداد واردشده در گذشته» را نشان می‌دهد، نه تأیید بالینی.

## شکل و سازگاری محتوا

schema ورودی متنی است: `forms` شامل `title` و `questions`؛ هر پرسش متن، `multi` و آرایهٔ `options` دارد. فایل‌ها question ID، نوع صریح یا media/image ندارند و گزینه‌ها رشته‌اند. ۶۶ متن پرسش پس از trim و casefold تکراری‌اند؛ همهٔ پرسش‌ها `multi=false`. تکرار متن به‌تنهایی دلیل حذف یا ویرایش محتوای منبع نیست و مستلزم بررسی مالک/مرجع علمی است.

## محدودیت parser

Importer فعلی JSON متنی را می‌پذیرد و metadata/media/source IDs نامشهود را پشتیبانی نمی‌کند. Validation/import regressionها در آزمون backend پاس شدند؛ Admin browser journey جاری انجام نشده است. منبع، سؤال‌ها یا گزینه‌ها در این گزارش بازنشر نمی‌شوند. هیچ assessment علمی، تشخیصی یا درمانی تأیید نشده و هیچ scoring یا analysis engine بررسی/اجرا نشده است.

## پذیرش امن

برای اولین پذیرش UI از فایل synthetic یا کپی مجاز جدا از منابع اصلی استفاده کنید؛ ابتدا preview و شمارش را کنترل کنید و در محیط مالک قبل از confirm، backup بگیرید. Publishing/executable را فقط پس از مجوز صریح علمی و دسترسی نقش مجاز انجام دهید. اجرای end-to-end در وضعیت فعلی مانع دارد چون تمام نسخه‌ها غیرقابل اجرا هستند.
