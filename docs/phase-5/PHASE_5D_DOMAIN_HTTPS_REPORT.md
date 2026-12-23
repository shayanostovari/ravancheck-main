# گزارش Phase 5D — دامنه و HTTPS

**تاریخ بررسی:** ۲۰۲۶-۱۲-۱۹  
**نتیجه:** متوقف پیش از اعمال تغییر؛ احراز هویت SSH در محیط اجرا در دسترس نبود.

## نتایج بررسی واقعی مالک و بستهٔ آمادهٔ محلی

متن خروجی read-only مالک دریافت شد و بررسی VPS تکرار نشد:

- میزبان `ubuntu-ravancheck`، Ubuntu 24.04، کاربر `ravancheck-deploy` عضو گروه Docker است.
- منابع همان لحظه: RAM کل 1.9 GiB، در دسترس 1.2 GiB، swap مصرفی 94 MiB، دیسک آزاد 9.3 GiB.
- Listenerهای میزبان شامل SSH روی 38222 و DNS stub محلی بودند؛ listener عمومی 80/443 دیده نشد.
- وضعیت UFW خوانده نشد چون `sudo -n ufw status` برای کاربر استقرار رمز می‌خواهد. Certbot نصب نیست.
- هر چهار سرویس Docker healthy هستند. پورت‌های DB 5432، Django 8000 و SSR 3000 host-published نیستند. Nginx نیز host-published نیست.
- نام volumeهای فعلی که باید حفظ شوند: `ravancheck-staging_pgdata`, `ravancheck-staging_staticfiles`, `ravancheck-staging_public_media`, `ravancheck-staging_assessment_private`, `ravancheck-staging_patient_private`.

بستهٔ محلی آماده شد اما روی VPS اجرا/انتقال نشد:

- `compose.staging.yaml`: imageهای targeted Phase 5D، secure cookie/redirect/HSTS، دامنه‌های مجاز/CSRF، `PUBLIC_SITE_URL`، Nginx-only edge network و bind موقت HTTPS به loopback تا پیش از گیت نهایی.
- `deploy/nginx/staging.conf`: vhost عمومی HTTP فقط redirect، HTTPS با Basic Auth روی همهٔ مسیرهای app/API/Admin/static/media، منع `/media/` خصوصی؛ SSH-tunnel تنها health و redirect می‌دهد.
- `backend/config/settings/staging.py`: تنظیم‌های HTTPS به env متصل شدند؛ `backend/Dockerfile.phase5d-domain` فقط این فایل را به image موجود Phase 5C اضافه می‌کند.
- `frontend/Dockerfile` canonical build URL برای `https://ravancheck.ir` دارد. API مرورگر همچنان same-origin؛ SSR همچنان به `http://backend:8000` داخلی متصل می‌شود.
- اسکریپت‌های backup، root preflight، صدور گواهی، فعال‌سازی/تمدید و rollback در `scripts/phase5d-*.sh`; ساخت محدود دو image در `scripts/phase5d-build-images.ps1`.
- سیاست ایمن برنامه‌ریزی‌شده: گواهی اول با Certbot standalone زمانی صادر می‌شود که اپلیکیشن هنوز host-published نیست؛ پورت 80 فقط برای ACME باز می‌شود. در فاز نهایی HTTPS ابتدا loopback-only و آزمون بدون ورود باید 401 باشد؛ سپس bind عمومی 443 و UFW آن فعال می‌شود. تمدید Certbot توقف کوتاه Nginx، standalone renewal و راه‌اندازی دوبارهٔ Nginx را دارد.

آزمون محلی هدفمند: `docker compose -f compose.staging.yaml config --quiet` موفق؛ import تنظیم staging با مقادیر مصنوعی موفق و مقادیر `ALLOWED_HOSTS`, CSRF، redirect، secure cookies، proxy header و HSTS درست بودند؛ PowerShell build script parse شد. اجرای `bash -n` از Git Bash در sandbox قبل از parse به‌دلیل `NtCreateDirectoryObject ... 0xC0000022` متوقف شد. build image، آزمون زندهٔ Nginx/SSL و هر تغییر VPS انجام نشده است.

در checkpoint بعدی: مالک backup را با موفقیت گزارش کرد (جزئیات پایین گزارش). گام بعد فقط root preflight read-only است؛ تا دریافت نتیجهٔ UFW/root، صدور cert یا تغییر firewall نباید شروع شود.

## Backup تأییدشدهٔ مالک

مالک اجرای اسکریپت backup را بدون خطا گزارش کرده است:

- رمزگذاری‌شدهٔ PostgreSQL: `/opt/ravancheck-staging/.backups/ravancheck-staging-db-20261220T174411Z.tar.gz.age`
- پیکربندی غیرمحرمانه: `/opt/ravancheck-staging/.backups/phase5d-config-20261220T174411Z`

این backupها گزارش مالک هستند؛ از این محیط SSH به VPS ندارم و hash/restore مستقلاً تأیید نشده است. root preflight بعداً فقط‌خواندنی انجام شد؛ هنوز هیچ firewall rule تغییر نکرده است.

## Root preflight تأییدشدهٔ مالک

- Ubuntu 24.04 روی `ubuntu-ravancheck`؛ نشست root فعال و UID صفر.
- UFW فعال؛ ورودی پیش‌فرض deny، خروجی allow و routed deny. تنها ruleهای ورودی SSH روی 38222 برای IPv4 و IPv6 هستند؛ rule قبلی برای 80/443 وجود ندارد.
- Listener عمومی 80/443 موجود نیست؛ SSH روی 38222 در v4/v6 فعال است.
- `DOCKER-USER` در iptables و ip6tables خالی است؛ Certbot و timer نصب/فعال نیستند.
- فرمان مالک تمام داده‌ها را چاپ کرد اما exit code 2 به خطا در ارسال CRLF به Bash نسبت داده شد. هیچ تغییر firewall انجام نشد. فرمان بعدی فایل را پیش از SCP به LF نرمال می‌کند و مرحلهٔ root preparation فقط Certbot/htpasswd را نصب و Basic Auth را می‌سازد؛ پورت‌ها را باز نمی‌کند.

## بازبینی پیش از root preparation

- شرط backup اکنون مسیر دقیق `.backups/phase5d-config-*/SHA256SUMS` را جست‌وجو می‌کند؛ شرط DB رمزگذاری‌شده نیز برقرار است.
- root preparation به‌شرط مالکیت `.secrets` توسط `ravancheck-deploy`، mode آن را به 0700 محدود می‌کند، فایل auth را root:root و 0444 می‌گذارد و خوانایی را با کاربر UID 101 از Nginx image روی mount فقط‌خواندنی می‌سنجد.
- فرمان مالک نسخهٔ LF فایل را منتقل کرد و `bash -n` را روی VPS اجرا کرد؛ نتیجهٔ اجرا در بخش Root preparation ثبت شده است. فایروال در آن مرحله دست‌نخورده ماند.

## Root preparation مالک

- مالک اجرای LF-normalized را با `bash -n` موفق گزارش کرد. Certbot 2.9.0 نصب شد و کاربر Basic Auth برابر `staging-owner` ایجاد شد.
- `.secrets`: mode 0700، مالک `ravancheck-deploy`; فایل hash-only: mode 0444، مالک `root:root`. خوانایی آن با mount فقط‌خواندنی برای Nginx UID 101 تأیید شد.
- UFW همچنان active/default-deny بود و تنها اجازهٔ TCP/38222 را داشت؛ listener عمومی باز نشد. هیچ restart یا rebootی انجام نشد.
- مالک از kernel upgrade معوق و deferred service restarts خبر داد. در همهٔ گام‌های بعدی reboot یا restart Docker ممنوع است. گام جاری فقط standalone ACME روی TCP/80 است؛ برنامه هنوز host-published نیست.

## صدور گواهی مالک

- مالک صدور موفق Let's Encrypt را گزارش کرد؛ SANها `ravancheck.ir` و `www.ravancheck.ir` هستند و تاریخ انقضا 2027-03-20 است.
- مسیرها: `/etc/letsencrypt/live/ravancheck.ir/fullchain.pem` و `privkey.pem`.
- قانون موقت UFW برای TCP/80 حذف شد؛ UFW active ماند و SSH/38222 مجاز است. 80 و 443 بسته‌اند؛ exit code برابر صفر بود.
- گواهی/فایل‌ها از این محیط مستقلاً خوانده نشده‌اند. تا این checkpoint، image و app config انتقال یا فعال‌سازی نشده‌اند؛ Docker restart/reboot رخ نداده.

## بستهٔ private HTTPS (محلی، هنوز deploy نشده)

- Nginx HTTP candidate فقط ACME webroot و redirect دارد؛ HTTPS با Basic Auth روی همهٔ routeهای برنامه است.
- Compose candidate هر سه listener Nginx را loopback-only می‌بندد: SSH tunnel، HTTP test و HTTPS test. فقط پس از اثبات 401 ناشناس و پاسخ authenticated، script بعدی اجازهٔ publish کردن 443 را می‌دهد.
- تمدید برای جلوگیری از تداخل با Nginx به webroot منتقل می‌شود؛ Nginx در renewal متوقف نمی‌شود و deploy hook فقط آن را reload می‌کند. قانون firewall پورت 80 در hookها موقت است و پس از attempt بسته می‌شود.
- تنظیمات candidate دوباره با `docker compose config --quiet` parse شدند. هیچ image build/transfer، Compose apply، DB change، volume restart یا firewall change در این مرحله انجام نشده است.

## اصلاح build/export برای انتقال imageهای Phase 5D

- build frontend ناموفق اولیه به علت 403 از `docker.io/library/node:26.15.1-bookworm-slim` بود. مرجع Phase 5C در `scripts/build-deployment-images.sh` همان نسخهٔ Node را از `public.ecr.aws/docker/library/node:26.15.1-bookworm-slim` استفاده کرده؛ این نسخه تغییر نکرد.
- Dockerfile و `phase5d-build-export.ps1` اکنون از همان ECR mirror استفاده می‌کنند. Backend Phase 5D موفق ساخته‌شده reuse می‌شود و دوباره build نمی‌شود.
- Export از upload/load جداست: export marker و SHA-256 موفقیت می‌سازد؛ اسکریپت upload/load پیش از SSH archive+marker را تطبیق می‌دهد و قبل از `docker load` همهٔ فایل‌های انتقالی را hash-check می‌کند. شکست هر مرحله با exception/exit غیرصفر متوقف می‌شود.
- دو فایل PowerShell parse و Compose parse شدند. Build واقعی جدید، export، upload و VPS `docker load` هنوز اجرا نشده‌اند؛ Docker Engine این محیط دسترس‌پذیر نیست. سرویس‌ها/DB/volumeها دست‌نخورده‌اند.

### تلاش برای ادامه از checkpoint

پس از اعلام مالک دربارهٔ بارگذاری کلید در Windows SSH Agent، اتصال با همان Windows OpenSSH client از همین محیط دوباره آزمایش شد:

```text
ssh -o BatchMode=yes -o StrictHostKeyChecking=yes -o ForwardAgent=no -o ConnectTimeout=15 -p 38222 ravancheck-deploy@62.60.191.124 'hostname; id; sudo -n true'
```

نتیجه همچنان `Permission denied (publickey,password)` بود. `ssh-add -l` در همین محیط نتیجهٔ `Error connecting to agent: Permission denied` داد؛ `Get-Service ssh-agent` نیز سرویس را در این محیط پیدا نکرد. بنابراین ادعای اتصال موفق دستی مالک را رد نمی‌کنم؛ فقط تأیید می‌کنم که عامل/کلید در دسترس فرایند اجرایی Codex نیست. `StrictHostKeyChecking=yes` و `ForwardAgent=no` حفظ شدند؛ هیچ روش دورزننده‌ای امتحان نشد.

## نتایج زنده

- DNS نام `ravancheck.ir` به آدرس `62.60.191.124` resolve شد.
- `www.ravancheck.ir` رکورد CNAME به `ravancheck.ir` دارد و به همان IP resolve شد.
- هیچ رکورد، میزبان یا سرویس `ravancheck.com` بررسی یا تغییر داده نشد.
- اتصال SSH با گزینه‌های `StrictHostKeyChecking=yes` و `ForwardAgent=no` به احراز هویت کاربر رسید، اما برای هر دو نام کاربری `root` و `ravancheck-deploy` با `Permission denied (publickey,password)` رد شد. اجرای `ssh-add -l` نیز در محیط Codex به‌علت نداشتن دسترسی به agent با `Error connecting to agent: Permission denied` شکست خورد. این نتیجه با fingerprint میزبان اشتباه نیست؛ مسئله دسترسی کلید کاربر است. تأیید مستقل Liara همچنان deferred است.
- بررسی TCP از محیط اجرا به `62.60.191.124:80` و `:443` هر دو ناموفق بود. این تنها مشاهدهٔ شبکه است و وضعیت داخلی firewall/listener را اثبات نمی‌کند.

## تغییرات و موارد تأییدنشده

هیچ اتصال دارای دسترسی راه‌دور برقرار نشد؛ در نتیجه هیچ فایل پیکربندی VPS پیش از تغییر ذخیره نشد و هیچ تغییری در Compose، Nginx، firewall، Certbot، تنظیمات Django، certificate، database، accounts، volumes، DNS یا سرویس‌های جاری اعمال نشد. هیچ image ساخته/بارگذاری یا سرویسی restart نشد.

به همین دلیل هنوز موارد زیر تأیید نشده‌اند:

- گواهی Let’s Encrypt معتبر، تمدید خودکار و redirect HTTP→HTTPS.
- احراز هویت در لایهٔ staging روی هر دو نام دامنه و عدم دسترسی ناشناس به محتوا.
- Django Admin/login، session و CSRF روی HTTPS؛ داشبوردهای مجاز؛ API health؛ static files؛ و منع رسانهٔ خصوصی.
- پورت‌های داخلی DB/Django/SSR و وضعیت دقیق firewall/listener روی VPS.
- مصرف منابع فعلی VPS.

نشانی مورد انتظار پس از استقرار `https://ravancheck.ir/` و `https://www.ravancheck.ir/` است، اما در این milestone هیچ‌کدام live یا قابل‌دسترسی بودنشان اثبات نشده است؛ نباید این URLها را به‌عنوان محیط آماده معرفی کرد.

## گام امن برای ادامه

مالک باید اتصال SSH غیرتعاملی را در همان محیطی که اجرای deploy انجام می‌شود در دسترس قرار دهد. کلید خصوصی یا رمز را در chat نفرستد. اتصال باید با fingerprint فعلی پین‌شده، `StrictHostKeyChecking=yes` و `ForwardAgent=no` انجام شود؛ کلید میزبان جدید یا تغییریافته پذیرفته نشود. پس از برقراری دسترسی، ترتیب اجرا:

1. فقط خواندن وضعیت Compose، firewall، listenerها و مسیرهای Nginx؛ بدون restart.
2. ساخت backup زمان‌دار با مجوز محدود از Compose، Nginx و تنظیمات غیرمحرمانهٔ مرتبط؛ پیش از هر تغییر. secretها یا کلیدها در گزارش/backup متنی کپی نشوند.
3. بررسی اینکه مالک portهای 80/443 و تنظیم UFW فعلی اجازهٔ لازم را دارد، بدون حذف مجوز SSH روی 38222.
4. اعمال تغییر محدود و قابل‌برگشت: vhost فقط برای `ravancheck.ir` و `www.ravancheck.ir`؛ HTTP challenge/redirect؛ HTTPS با certificate؛ احراز هویت staging؛ API هم‌دامنه؛ Django allowed hosts، CSRF و secure-cookie/proxy settings؛ و فقط bind داخلی برای DB/backend/frontend.
5. صدور/تمدید certificate، بررسی timer/hook، سپس بررسی پیکربندی و health قبل و بعد از restart محدود Nginx/backend. DB و volumeها restart یا reset نشوند.
6. درخواست‌های ناشناس باید دروازهٔ staging را رد کنند. پس از احراز هویت staging، بررسی SSR، Admin، login/session/CSRF، role-isolated dashboards، API health، static و پاسخ 404 برای رسانهٔ خصوصی؛ خواندن عمومی از مسیر امن فقط برای رسانهٔ عمومی مجاز.
7. ثبت مصرف منابع و نتیجهٔ واقعی هر بررسی. دادهٔ بیمار، assessment source و اطلاعات production انتقال داده نشوند. ثبت‌نام، تحلیل، SMS و پرداخت خاموش بمانند.

## بازگشت

چون این اجرا هیچ تغییری نداد، در حال حاضر rollback لازم نیست. هنگام ادامه، rollback تنها پس از ساخت backup تازهٔ VPS ممکن است: دسترسی SSH درگاه 38222 را حفظ کنید؛ backupهای Compose و Nginx را به مسیرهای دقیق اصلی برگردانید؛ فقط سرویس‌های تغییرکردهٔ backend/Nginx را با همان Compose project بازآفرینی کنید؛ قواعد 80/443 که در همین کار اضافه شده‌اند را فقط در صورت تأیید وضعیت فعلی UFW حذف کنید؛ سپس health سرویس و دسترسی تونل قبلی را بررسی کنید. از `docker compose down -v`، حذف volume، reset دیتابیس، تغییر حساب‌ها و دستکاری `.com` استفاده نشود. تا وقتی نسخهٔ backup و دستور rollback واقعی در محل قابل‌دسترسی ثبت نشده، تغییرات راه‌دور آغاز نشود.

## وضعیت امنیتی

Staging و دسترسی از طریق SSH tunnel همانند قبل باقی مانده‌اند؛ دامنه‌های جدید HTTPS هنوز فعال نشده‌اند. ممانعت فعلی، دسترسی کاربر SSH/agent است. اجرای فایروال یا Nginx بدون مجوز دسترسی و backup قابل‌تأیید، prerequisite امنیتی را برآورده نمی‌کند. هیچ ادعایی دربارهٔ تأیید مستقل Liara یا آمادگی production وجود ندارد.

## همگام‌سازی محلی پس از انتشار عمومی گزارش‌شده

این checkpoint جدید، یادداشت‌های برنامه‌ریزی و وضعیت‌های تاریخی پیش از انتشار در بخش‌های بالاتر را supersede می‌کند.

مالک گزارش کرده پیکربندی عمومی روی VPS اعمال شده و دسترسی سایت و صفحهٔ ورود Django Admin در مرورگر واقعی بررسی شده است. این بخش همگام‌سازی مخزن محلی را ثبت می‌کند؛ در این checkpoint هیچ فرمانی روی VPS اجرا نشده است.

- فایل عمومی `deploy/nginx/staging-public-preview.conf` دیگر Basic Auth لایهٔ Nginx ندارد و هدر Referrer با `proxy_hide_header` و `add_header Referrer-Policy "same-origin" always` تنظیم می‌شود.
- Compose عمومی دیگر فایل `staging.htpasswd` را mount نمی‌کند. فایل پایهٔ staging و `staging.conf` همچنان برای بازگشت صریح به حالت خصوصی وابستگی htpasswd را نگه می‌دارند.
- تست مسیرها ورود Admin و صفحات برنامه را بدون popup بررسی می‌کند، APIهای داشبورد را در سطح Django با 401 می‌سنجد و هر `WWW-Authenticate` را رد می‌کند. مسیر محتوای منتشرنشده و رسانهٔ خصوصی باید 404 بمانند. noindex، HTTPS و کنترل‌های Django حفظ شده‌اند.
- rollback خصوصی با `RESTORE_PRIVATE_BASIC_AUTH=YES` محافظت شده است، چون پیکربندی Basic Auth را بازمی‌گرداند. rollback خودکار شکست انتشار نیز fail-closed می‌ماند و ممکن است همان تنظیم خصوصی را برگرداند.
- نتیجهٔ مرورگر VPS فقط گزارش مالک است؛ در این محیط مستقلاً تکرار نشده است. fallback عمومی frontend می‌تواند shell برنامه را نشان دهد، بنابراین مجوز مشاهده/عملیات دادهٔ حساس باید همچنان در Django اعمال شود.
