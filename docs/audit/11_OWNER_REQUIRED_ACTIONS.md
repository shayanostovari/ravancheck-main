# تصمیم‌ها و اقدامات موردنیاز مالک

## برای پذیرش محلی

- فراهم کردن host/sandbox که loopback HTTP را مجاز می‌کند یا اعلام تنظیمات مجاز؛ در محیط ممیزی GET به Django/Vite timeout شد.
- انتخاب backend محلی PostgreSQL یا SQLite برای توسعه و تأیید اینکه پایگاه موجود هرگز reset نشود.
- تعیین حساب‌های development مجاز و ایجاد آن‌ها فقط با نام/ایمیل synthetic؛ کاربر audit هیچ حسابی ایجاد نکرد.
- تأمین assessment JSON synthetic/مجاز برای Admin UI test و مجوز صریح import؛ ۱۳ assessment موجود draft و غیرقابل اجرا هستند.

## پیش از staging/production

- تأیید دامنه، میزبان، مسیر deployment و پشتیبانی مکتوب ارائه‌دهنده از Django، PostgreSQL و Node SSR.
- تصمیم retention/deletion، data residency، backup encryption/restore، media private storage و دسترسی پشتیبانی.
- تصمیم مالک دربارهٔ محتوای عمومی و راهبرد SEO/canonical.
- تعیین نیاز دقیق گزارش‌ها و clinic permissions؛ endpointهای report detail/answers/comparison/PDF وجود ندارند.
- انتخاب سرویس واقعی SMS/payment فقط پس از security/privacy review و مجوز صریح؛ این audit provider را متصل نمی‌کند.
- تأمین ارزیابی علمی و مرجع اعتبارسنجی برای هر انتشار آینده. هیچ ارزیابی فعلی با معیار علمی تأیید نشده.
- برنامهٔ تست نفوذ مجاز، dependency scan، monitor/alerting، incident response و malware scanning.

## موکول‌شده/خارج از محدوده

موتور تحلیل روان‌شناختی، scoring، diagnosis، توصیه و گزارش بالینی عمداً موکول است. در این audit نه بررسی و نه اتصال داده است. هیچ‌یک از این تصمیم‌ها blocker نوشتن گزارش ممیزی نبودند.
