# راهنمای DNS و TLS برای آینده

در Phase 5 هیچ دامنه‌ای حدس زده یا رکورد DNS تغییر داده نمی‌شود. دسترسی اولیه فقط با SSH tunnel به listener محدود به loopback است؛ این مدل برای آزمایش خصوصی است و نباید روی IP عمومی باز شود.

اگر مالک بعداً زیردامنهٔ staging مشخص کرد، پیش از انتشار باید مالکیت DNS تأیید شود، مقصد فقط به VPS مجاز اشاره کند، TLS معتبر و تمدید خودکار فراهم شود، HTTPS redirect/HSTS/cookie-secure در یک تنظیم production-like جداگانه آزمایش شود و دروازهٔ دسترسی staging مستقل (مثل allowlist/VPN/Basic auth معتبر) حفظ شود. پیش از بازکردن دسترسی باید امنیت firewall و Docker publish rules بازبینی شود.

همچنان `X-Robots-Tag` و `robots.txt` باید noindex باقی بمانند. `robots.txt` به تنهایی کنترل دسترسی امنیتی نیست. patient routes، Admin و داشبورد باید احراز هویت داشته باشند و پاسخ‌های شخصی no-store باشند. گواهی TLS یا دامنه در این اجرا ایجاد یا تأیید نشده است.
