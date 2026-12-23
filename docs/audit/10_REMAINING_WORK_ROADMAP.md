# کارهای باقی‌مانده بر پایهٔ اولویت و وابستگی

این فهرست پیشنهاد audit است؛ هیچ فاز توسعه‌ای در این گزارش آغاز نشده است.

## P0 — پیش از پذیرش کاربردی محلی

1. رفع/تشخیص محدودیت loopback و بالا آوردن Django، PostgreSQL یا SQLite development، و TanStack Start؛ ثبت URL و health واقعی.
2. مرور مرورگری Admin و importer با فایل synthetic؛ هیچ assessment فعلی executable نیست.
3. اجرای مسیر auth → ساخت بیمار synthetic → assignment → runner → ذخیرهٔ پاسخ؛ نتیجه باید فقط «تحلیل در دسترس نیست» باشد.
4. بررسی dashboard، subscription development و clinic read-only با حساب‌های جداگانه و مجوزها.

## P1 — پیش از staging قابل اتکا

1. PostgreSQL تازه: migrate از DB خالی، migration check، تمام تست‌های PG-only، unique/concurrency/transaction و backup restore.
2. تکمیل و تصمیم دربارهٔ endpointهای report detail/answers/comparison/PDF و clinic capabilityهای غایب؛ بدون ساخت تحلیل بالینی.
3. سنجش browser integration، mobile viewport، SSR HTML، canonical/sitemap/robots و public content از DB تا HTML.
4. تعیین storage خصوصی، antivirus/malware scanning، notification worker، retention/deletion، logging بدون PII و incident response.
5. رفع lint 580 خطای formatting به‌صورت batch مصوب؛ اجرای `pip-audit` و JS advisory scan.

## P2 — فقط با تصمیم مالک/مجوز مجزا

- محتوای عمومی واقعی و asset library، جزئیات editorهای Admin، testimonials و sectionهای اختصاصی.
- هر موتور تحلیل، scoring یا نتیجهٔ بالینی خارج از این audit و نیازمند scope، مرجع علمی و اعتبارسنجی مستقل است.
- SMS و payment provider واقعی، hosting/deployment، اقامت داده، و هر اتصال بیرونی.

## وابستگی‌ها

مالک محتوا و سیاست محصول → تصمیم برای schema/editor؛ مالک علمی → تأیید ارزیابی و workflow؛ زیرساخت/ارائه‌دهنده → PostgreSQL، TLS، Node/Python و backup؛ مالک امنیت/حریم خصوصی → retention، malware scan و incident response. هیچ‌یک به‌جای مالک تصمیم‌گیری نمی‌شود.
