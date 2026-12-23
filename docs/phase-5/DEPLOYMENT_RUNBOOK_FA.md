# راهنمای استقرار خصوصی Phase 5

## وضعیت staging

staging خصوصی مستقر و از مرورگر با SSH tunnel تأیید شده است. URL محلی پس از بازکردن تونل `http://127.0.0.1:18080/` است. این URL فقط روی همان رایانه و از مسیر تونل قابل دسترسی است؛ سایت عمومی، DNS یا TLS ساخته نشده است. هیچ حساب Admin یا دادهٔ بیمار روی VPS ایجاد نشده.

## سیاست میزبان

مالک برای staging خصوصی استثنای محدود تأیید میزبان را مجاز کرده و fingerprint موجود در `known_hosts` استفاده شد. همهٔ اتصال‌ها باید `StrictHostKeyChecking=yes` و `ForwardAgent=no` داشته باشند. اگر کلید میزبان وجود نداشت یا تغییر کرد، اتصال را متوقف کنید و کلید را جایگزین/قبول نکنید. تأیید مستقل Liara همچنان deferred است و پیش از production، دسترسی عمومی، DNS/TLS یا انتقال اطلاعات حساس اجباری می‌ماند.

## بازکردن تونل خصوصی

Docker روی شبکهٔ داخلی staging، Nginx را با IP bridge فعلی در دسترس میزبان قرار می‌دهد؛ هنگام استقرار این IP برابر `172.18.0.5` بود و پس از بازآفرینی کانتینر ممکن است تغییر کند. در PowerShell ویندوز، ابتدا IP جاری را بخوانید، سپس تونل را باز کنید:

```powershell
$nginxIp = ssh -p 38222 -o BatchMode=yes -o StrictHostKeyChecking=yes -o ForwardAgent=no ravancheck-deploy@62.60.191.124 "docker inspect --format '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' ravancheck-staging-nginx-1"
ssh -N -p 38222 -o BatchMode=yes -o StrictHostKeyChecking=yes -o ForwardAgent=no -L "127.0.0.1:18080:$($nginxIp.Trim()):8080" ravancheck-deploy@62.60.191.124
```

فرمان دوم را در ترمینال باز نگه دارید و صفحه را در `http://127.0.0.1:18080/` باز کنید. اگر همان پورت محلی اشغال است، عدد `18080` را در سمت محلی `-L` و URL مرورگر یکسان تغییر دهید؛ مقصد سمت سرور `:8080` بماند. این تونل و URL تنها مسیر تأییدشدهٔ فعلی است.

دسترسی SSH از agent محلی استفاده می‌کند. رمز عبور یا کلید خصوصی را در چت نفرستید. ورود deploy از طریق Docker دسترسی معادل root دارد و باید فقط در اختیار اپراتور مالک بماند.

## اجرای سرویس‌ها

Imageهای `ravancheck/backend:phase5` و `ravancheck/frontend:phase5` از قبل build و منتقل شده‌اند؛ روی VPS build نکنید. Compose، Nginx و اسکریپت‌های deployment در `/opt/ravancheck-staging` هستند. فایل `.env.staging` غیرمحرمانه است و secretهای تصادفی در `.secrets/` فقط روی VPS تولید می‌شوند.

برای بررسی وضعیت:

```bash
cd /opt/ravancheck-staging
docker compose --env-file .env.staging -f compose.staging.yaml ps
docker stats --no-stream
docker compose --env-file .env.staging -f compose.staging.yaml exec -T db pg_isready -U ravancheck -d ravancheck_staging
```

پیش از هر به‌روزرسانی، با `bash scripts/backup-staging.sh` backup رمزگذاری‌شدهٔ DB بگیرید و آن را جداگانه در PostgreSQL disposable بازیابی کنید. age v1.4.0 و recipient عمومی روی VPS آماده‌اند؛ identity خصوصی فقط در رایانهٔ مالک است. روش و نتیجهٔ آزمون در `BACKUP_AND_RESTORE_GUIDE_FA.md` ثبت شده است. این پشتیبان فقط DB را شامل می‌شود و رسانه‌ها را پشتیبان نمی‌گیرد. هرگز `docker compose down -v` یا حذف volume اجرا نکنید.

ثبت‌نام عمومی، ارزیابی بالینی، SMS، پرداخت و analysis غیرفعال‌اند. هیچ دادهٔ واقعی وارد نکنید. سه حساب مصنوعی پذیرش (روان‌شناس مستقل، مدیر کلینیک، روان‌شناس عضو) و یک کلینیک با یک عضو از قبل ایجاد و با ورود password آزمایش شده‌اند؛ رمزها فقط در فایل age رمز‌شدهٔ محلی‌اند. هیچ بیمار، اشتراک یا ارزیابی ایجاد نشده است. ورود OTP پیامکی کار نمی‌کند و هیچ نمره، تحلیل یا توصیهٔ بالینی تولید نمی‌شود.

## بازگشت و لاگ‌ها

برای بازگشت، image نسخهٔ قبلی را دوباره مستقر کنید و فقط اگر migration سازگار است به آن برگردید. هرگز volume یا database را برای rollback حذف نکنید. از `docker compose ... logs --tail=100 backend frontend nginx db` برای عیب‌یابی استفاده کنید؛ secret، session، پاسخ آزمون یا URL دارای token را در گزارش‌ها منتشر نکنید.
