# رفع خطای CSRF در ورود Django Admin

## علت

تنظیم سراسری `SECURE_REFERRER_POLICY = "no-referrer"` در `config/settings/base.py` از `SecurityMiddleware` روی تمام پاسخ‌های Django اعمال می‌شد، از جمله صفحهٔ `/admin/login/`. مرورگر برای POST فرم HTML مبتنی بر navigation، تحت این policy می‌تواند `Origin: null` بفرستد؛ Django به‌درستی این origin مبهم را رد می‌کند. مستند MDN تأیید می‌کند که `no-referrer` روی `Origin` برخی درخواست‌های غیر GET/HEAD و غیر CORS اثر گذاشته و Origin را `null` می‌کند: [Referrer-Policy — اثر روی Origin header](https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Referrer-Policy#effect_on_the_origin_header).

`CSRF_TRUSTED_ORIGINS` دلیل این خطا نیست: مقدار `null` نباید مورد اعتماد قرار گیرد. در توسعه originهای دقیق loopback مربوط به frontend از قبل تنظیم شده‌اند. وقتی Admin مستقیماً روی `127.0.0.1:8000` باز می‌شود، same-origin با خودش است و به trusted-origin wildcard نیازی ندارد. `SESSION_COOKIE_SAMESITE` و `CSRF_COOKIE_SAMESITE` روی `Lax` هستند و در این خطا تغییری لازم نداشتند.

در کد Admin template سفارشی یا `<meta name="referrer">` برای Admin یافت نشد؛ meta مربوط به no-referrer فقط در صفحهٔ runner فرانت‌اند است. middlewareهای Django شامل `SecurityMiddleware` و `CsrfViewMiddleware` هستند؛ middleware سفارشی امنیتی دیگری پیش از این تغییر وجود نداشت.

## اصلاح

`core.middleware.AdminReferrerPolicyMiddleware` در ابتدای `MIDDLEWARE` قرار گرفته است؛ فقط پاسخ‌های `/admin` و `/admin/...` را به `Referrer-Policy: same-origin` تغییر می‌دهد. قرارگیری آن قبل از `SecurityMiddleware` لازم است تا هنگام unwind پاسخ، مقدار مخصوص Admin پس از header سراسری نوشته شود.

سیاست پایه همچنان `no-referrer` است. routeها و endpointهای بیمار/ارزیابی خصوصی و پاسخ‌های runner دست‌نخورده‌اند و `no-referrer` باقی می‌مانند. `CsrfViewMiddleware` فعال است؛ `null` trusted نشده؛ wildcard و `csrf_exempt` برای login اضافه نشده؛ تنظیمات secure production یا cookieها تضعیف نشده‌اند.

## تست‌ها

`core.tests.AdminLoginCsrfSecurityTests` با `Client(enforce_csrf_checks=True)` موارد زیر را پوشش می‌دهد:

- فرم Admin همان-origin با CSRF token معتبر وارد می‌شود و session می‌گیرد.
- POST بدون token با 403 رد می‌شود.
- `Origin: null` با token معتبر با 403 رد می‌شود.
- origin مهاجم با token معتبر با 403 رد می‌شود.
- پاسخ Admin `same-origin` است و runner همچنان `no-referrer` دارد.
- middleware CSRF و تنظیمات SameSite/global referrer policy همچنان برقرارند.

تست‌ها در database آزمایشی حافظه‌ای اجرا شده‌اند؛ رکوردهای database محلی تغییر نکردند. نتیجه: **۷ تست هدفمند موفق**، شامل ۶ تست جدید Admin/امنیت و regression موجود runner؛ exit code برابر ۰.

در مرورگر واقعی فقط GET صفحهٔ `/admin/login/` بررسی شد: صفحه HTTP 200 و فرم ورود نمایش داده شد، اما header پاسخ حتی پس از restart گزارش‌شده هنوز `Referrer-Policy: no-referrer` بود؛ پاسخ از cache یا service worker نیامده و `<meta name="referrer">` نیز وجود نداشت. بنابراین process زنده هنوز اصلاح را اعمال نکرده یا پاسخ از یک process/checkout دیگر می‌آید. هیچ credentialی ارسال نشد و ورود واقعی پس از اصلاح تأیید نشده است. با checkout فعلی، صفحه باید header `same-origin` داشته باشد.

مالک نیز از PowerShell ویندوز، با GET مستقیم به پورت 8000، HTTP 200 و `Referrer-Policy: no-referrer` را گزارش کرد؛ سرور پاسخ‌دهنده `WSGIServer/0.2 CPython/3.12.10` بود. در همان shell، test client `same-origin` برمی‌گرداند. این اختلاف نشان می‌دهد process واقعاً listen‌کننده هنوز middleware جدید را در پاسخ شبکه اعمال نمی‌کند؛ ممکن است PID/worker با پنجرهٔ مدیریت‌شده فرق داشته باشد. تست client به process شبکه وصل نمی‌شود.

**ریشهٔ اختلاف live تأیید شد:** listener پورت 8000 با PID `20656` از Python سراسری `C:\Users\ostsh\AppData\Local\Programs\Python\Python312\python.exe` و زمان شروع 16:36 گزارش شد؛ این process قدیمی است و از venv پروژه استفاده نمی‌کند. پاسخ `no-referrer` از همان listener می‌آید. اجرای سرور جدید از venv تا وقتی این listener متوقف نشود نمی‌تواند جایگزین آن شود.

## راه‌اندازی مجدد

پس از دریافت این تغییر، فقط Django باید restart شود؛ نیازی به migration نیست. در پنجرهٔ backend، `Ctrl+C` بزنید و اجرا کنید:

```powershell
cd D:\RavanCheck\backend
$env:DJANGO_SETTINGS_MODULE = 'config.settings.development'
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
```

اگر هر دو سرویس از اسکریپت محلی مدیریت می‌شوند، از ریشهٔ پروژه اجرا کنید:

```powershell
cd D:\RavanCheck
.\scripts\stop-local.ps1
.\scripts\start-local.ps1
```

سپس Admin را باز کنید: <http://127.0.0.1:8000/admin/>. در مرورگر DevTools → Network، پاسخ تازهٔ GET `/admin/login/` را کنترل کنید؛ انتظار `Referrer-Policy: same-origin` است. در این پذیرش بعد از restart header زنده هنوز `no-referrer` بود، پس جریان ورود تا روشن‌شدن اختلاف process/checkout تأیید نشده است.

برای مقایسهٔ checkout فعلی با پاسخ مرورگر، در همان PowerShell که از `D:\RavanCheck\backend` اجرا می‌شود، دستور read-only زیر را اجرا کنید:

```powershell
cd D:\RavanCheck\backend
$env:DJANGO_SETTINGS_MODULE = 'config.settings.development'
.\.venv\Scripts\python.exe manage.py shell -c "from django.conf import settings; from django.test import Client; from core.middleware import AdminReferrerPolicyMiddleware; import inspect; print('MIDDLEWARE=',settings.MIDDLEWARE[:3]); print('SOURCE=',inspect.getsourcefile(AdminReferrerPolicyMiddleware)); r=Client().get('/admin/login/'); print('CLIENT_STATUS=',r.status_code); print('CLIENT_POLICY=',r.get('Referrer-Policy'))"
```

با این checkout انتظار می‌رود source داخل `D:\RavanCheck\backend\core\middleware.py` و `CLIENT_POLICY=same-origin` باشد. اگر test client همین را گزارش کرد ولی Network مرورگر `no-referrer` دید، پورت 8000 به process دیگری وصل است یا header پس از Django بازنویسی می‌شود؛ اگر خروجی test client متفاوت بود، سرور/فرمان از checkout اصلاح‌شده استفاده نمی‌کند.

در پنجرهٔ اصلی سرور قدیمی با `Ctrl+C` آن را متوقف کنید. سپس در PowerShell بررسی کنید پورت آزاد شده است:

```powershell
Get-NetTCPConnection -State Listen -LocalPort 8000 -ErrorAction SilentlyContinue |
  Select-Object LocalAddress, LocalPort, OwningProcess
```

خروجی باید خالی باشد. اگر listener باقی ماند و پنجرهٔ مربوط در دسترس نیست، ابتدا مالک همان PID را با `Get-Process -Id <PID> | Select-Object Id, ProcessName, Path, StartTime` بررسی کنید؛ فقط process شناسایی‌شدهٔ RavanCheck را متوقف کنید. سپس بدون autoreloader شروع کنید:

```powershell
cd D:\RavanCheck\backend
$env:DJANGO_SETTINGS_MODULE = 'config.settings.development'
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000 --noreload
```

بعد از آن یک GET تازه بزنید و header را بررسی کنید. اگر همان listener همچنان `no-referrer` داد، هنوز login را تکرار نکنید؛ process path و پاسخ HTTP را گزارش کنید تا اختلاف runtime مشخص شود.
