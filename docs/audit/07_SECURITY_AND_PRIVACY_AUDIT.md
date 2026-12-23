# ممیزی امنیت و حریم خصوصی

این بررسی source و آزمون است و معادل penetration test، ارزیابی پزشکی/حقوقی یا گواهی امنیتی نیست.

## شواهد مثبت

- Django session/CSRF، عدم فعال بودن CORS عمومی، production secure-cookie/HTTPS/HSTS guards و production checks در source موجودند.
- OTP پنج دقیقه‌ای، نرمال‌سازی رقم فارسی/عربی، محدودیت retry/resend/rate در کد دیده شد. Development OTP در cache حافظه‌ای ۳۰۰ ثانیه‌ای است و فقط در DEBUG و staff endpoint ارائه می‌شود؛ در production باید 404 باشد. SMS واقعی متصل نیست.
- پیوند assignment bearer token به شکل hash در backend نگهداری می‌شود، زمان انقضا/ابطال دارد و runner بدون حساب بیمار کار می‌کند. پاسخ no-store/no-referrer و media token کوتاه‌عمر به version/assignment بسته است.
- patient ownership و attachment access در APIها scoped هستند؛ آزمون‌های negative permission جاری در suite وجود دارند.
- `manage.py check --deploy --settings=config.settings.production` با تنظیمات محیطی موقت و کلید synthetic بلند exit 0 داد. این تست DB را متصل نکرد و جای deploy/staging نیست.

## یافته‌ها و ریسک باقی‌مانده

1. **بالا/مسدودکنندهٔ شواهد production:** PostgreSQL، proxy/TLS، headers و load/concurrency در پیکربندی واقعی آزمایش نشدند.
2. **عملیاتی:** rate limiting سراسری برای tokenهای نامعتبر/contact، WAF، log monitoring و incident response اثبات نشده‌اند.
3. **فایل:** malware scan وجود ندارد؛ extension/signature/size check کافی برای پاک‌بودن فایل نیست.
4. **داده:** backup/restore، retention، deletion، residency، رمزگذاری media و فرایندهای مالکیت داده مستند/آزموده نشده‌اند.
5. **Supply chain:** `pip check` موفق، اما `pip-audit` و advisory scan JS اجرا نشده؛ ۵۸۰ lint error و ۴۰ warning با معیار امنیتی مستقیم برابر نیستند، اما کیفیت تحویل را کم می‌کنند.
6. **Local dev:** development OTP/outbox در محیط محدود محلی قابل مشاهده است؛ هرگز در اینترنت/دادهٔ واقعی به کار نرود.

## مرزهای رعایت‌شده

هیچ credential/secret در گزارش درج نشده؛ هیچ OTP/کاربر/بیمار/ارزیابی تازه ایجاد نشد. تحلیل engine بررسی نشد. برای production نیازمند بازبینی مستقل، threat model، تست نفوذ مجاز، سیاست نگهداری، backup restore drill و owner/provider approval است.
