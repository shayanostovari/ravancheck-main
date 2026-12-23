# چک‌لیست پذیرش دستی Phase 5

## انجام‌شده برای staging خصوصی

- [x] اثرانگشت موجود در `known_hosts` با مجوز محدود مالک برای staging خصوصی استفاده شد؛ `StrictHostKeyChecking=yes` و `ForwardAgent=no` حفظ شدند. تأیید مستقل Liara انجام نشده و برای production اجباری است.
- [x] audit زندهٔ OS، معماری، CPU/RAM/swap/disk، پورت‌ها، SSH، firewall، سرویس‌ها، Docker و Compose ثبت شد.
- [x] کاربر `ravancheck-deploy` و ورود کلیدی آن در نشست جداگانه تأیید شد؛ ورود root و پورت بازیابی SSH محفوظ ماند.
- [x] PostgreSQL پایدار healthy شد؛ migrationهای Django و collectstatic روی volume تازه موفق شدند.
- [x] تونل SSH واقعی باز شد و صفحهٔ فارسی در مرورگر با URL محلی `http://127.0.0.1:18080/` بارگذاری شد.
- [x] Nginx، Django DB health، SSR صفحهٔ اصلی، API سلامت و robots بررسی شدند؛ رسانهٔ بیمار خصوصی 404 است.
- [x] ثبت‌نام عمومی، SMS و پرداخت خاموش هستند؛ analysis متصل نشده و public listener وجود ندارد.
- [x] مصرف لحظه‌ای CPU/RAM، swap و disk پس از بالا آمدن سرویس‌ها ثبت شد.

## باقی‌مانده

- [ ] تأیید مستقل اثرانگشت از Liara؛ پیش‌نیاز production، دسترسی عمومی، DNS/TLS و انتقال دادهٔ حساس.
- [ ] Nginx host port mapping اعلام‌شده در Compose در شبکهٔ internal پورت مؤثری روی host ایجاد نکرد؛ مسیر مرورگر فعلی از تونل مستقیم به IP bridge کانتینر استفاده می‌کند. رفتار پورت‌نگاشت پیش از تغییر معماری بررسی شود.
- [x] health و public-content API و SSR زنده از تونل بررسی شدند؛ health و محتوا ۲۰۰، health DB `ok` و SSR فارسی RTL است. محتوای خانه به‌دلیل نبود تنظیمات/بخش مصوب خالی است.
- [x] سه حساب synthetic روان‌شناس/مدیر کلینیک/عضو با password واقعی وارد شدند؛ session، CSRF، داشبورد و APIهای نقش ارزیابی شدند. superuser ساخته نشد.
- [x] مرز نقش و دسترسی کلینیک بررسی شد: endpointهای نقش نامجاز ۴۰۳ و روان‌شناس خارج از کلینیک ۴۰۴.
- [ ] fixture مصنوعی غیر‌بالینی، تکمیل لینک، جلوگیری از ارسال تکراری و انقضا در VPS آزموده شوند؛ هیچ fixture روی VPS ایجاد نشده است.
- [ ] ورود JSON در Admin، metadata دسته/assessment، کاور عمومی و دسترسی غیرمجاز فایل خصوصی تأیید شوند.
- [ ] restart کنترل‌شده، recovery و لاگ‌های بدون token/پاسخ بررسی شوند.
- [x] پشتیبان فقط DB با age رمز شد و در PostgreSQL 16 disposable بازیابی شد؛ active DB/رسانه دست‌نخورده ماندند. این مسیر media را backup نمی‌گیرد.
- [ ] منبع مصوب عمومی برای site settings، ناوبری، صفحه‌های خانه/عمومی، لوگوی کامل، plan و category metadata تأمین شود؛ منبع فعلی تهی/تأییدنشده است.
- [ ] سه خطای آزمون کامل PostgreSQL رفع و بازآزمایی شوند؛ یک علت شناخته شده و دو علت نامشخص‌اند.
- [ ] منبع لوگوی Lovable-managed فراهم و تطابق بصری نهایی تأیید شود.
