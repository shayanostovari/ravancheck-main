# راهنمای پشتیبان‌گیری و بازیابی

## روش فعال staging

`scripts/backup-staging.sh` فقط از PostgreSQL staging با قالب custom dump می‌گیرد و dump را داخل tar.gz با `age` رمز می‌کند. رسانه‌ها، `.env.staging`، secretها، کلید خصوصی و فایل‌های deployment در پشتیبان نیستند. فایل با مجوز `0600` در `/opt/ravancheck-staging/.backups/` ذخیره می‌شود؛ نگهداری پیش‌فرض ۱۴ روز است و با `STAGING_BACKUP_RETENTION_DAYS` و `STAGING_BACKUP_DIR` تنظیم می‌شود.

روی VPS، age v1.4.0 در `.local/bin/age` نصب است. recipient عمومی در `.secrets/age-backup-recipient` قرار دارد؛ کلید خصوصی هرگز به VPS منتقل نمی‌شود. برای ساخت پشتیبان:

```bash
cd /opt/ravancheck-staging
bash scripts/backup-staging.sh
```

پشتیبان رمز‌شده به‌تنهایی نسخهٔ off-site محسوب نمی‌شود. کپی خارج از VPS فقط پس از تأیید مقصد و سیاست نگهداری مالک انجام شود. هر dump آینده می‌تواند دادهٔ حساس DB را شامل شود؛ پیش از انتقال، محتوا و دامنهٔ داده باید بازبینی شود.

## بازیابی ایزوله

هویت age فقط روی رایانهٔ مالک، خارج از مخزن و پوشه‌های موقت، در `%LOCALAPPDATA%\RavanCheck\age\` نگهداری می‌شود و به VPS منتقل نمی‌شود. ciphertextهای قدیمی با گیرندهٔ قدیمی حفظ شده‌اند؛ کلید متناظر آن‌ها پیدا نشد. بکاپ تازهٔ ۲۶ دسامبر ۲۰۲۶ با گیرندهٔ عمومی تازه رمزگذاری شد و نسخهٔ تأییدشده در مسیر ثبت‌شده در `docs/test-results.md` قرار دارد.

اسکریپت PowerShell زیر آرشیو قدیمی‌تر با قالب tar.gz.age و عضو `database.dump` را به‌صورت ایزوله بازیابی می‌کند:

```powershell
& 'D:\RavanCheck\scripts\restore-staging-isolated.ps1' `
  -ArchivePath "$env:LOCALAPPDATA\RavanCheck\restore-copies\ravancheck-release-a65751a-new-recipient-20261223T194322Z\database.tar.gz.age" `
  -IdentityPath "$env:LOCALAPPDATA\RavanCheck\age\release-a65751a.identity" `
  -AgeExe "$env:LOCALAPPDATA\Microsoft\WinGet\Packages\FiloSottile.age_Microsoft.Winget.Source_8wekyb3d8bbwe\age\age.exe"
```

اسکریپت فقط عضو `database.dump` را می‌پذیرد، Docker inspect JSON و برچسب مالکیت را می‌خواند، کانتینر PostgreSQL disposable را با شبکهٔ `none` و دادهٔ tmpfs اجرا می‌کند و وجود هر volume یا bind mount را رد می‌کند. پس از بررسی migrationها و indexهای نامعتبر، کانتینر و فضای plaintext را پاک می‌کند. آزمون ایزولهٔ ۲۳ دسامبر ۲۰۲۶ با ۵۴ migration و صفر index نامعتبر موفق شد. نسخهٔ POSIX همین آزمون در `scripts/restore-staging-isolated.sh` است؛ identity باید روی میزبان محلی باقی بماند.

بکاپ کامل ۲۶ دسامبر شامل `database.dump.age` مستقیم است، نه قالب tar.gz مورد انتظار اسکریپت بالا. در آزمون واقعی، dump فقط در پوشهٔ محلی ACL-protected رمزگشایی شد و در PostgreSQL 16 دورریختنی با شبکهٔ `none` و tmpfs بازیابی شد. هر ۱۱ checksum تأیید شد؛ migration registry با snapshot ۵۴ ردیفی برابر بود و آرشیو فیزیکی با `pg_verifybackup` بررسی شد. آرشیوهای چهار volume، تنظیمات، TLS و imageهای بازگشت نیز با identity محلی رمزگشایی و از نظر ساختار بررسی شدند. این آزمون هیچ restoreای روی VPS انجام نداد. برای اجرای همین قالب مستقیم، ابتدا dump را محلی رمزگشایی و سپس فقط در PostgreSQL دورریختنی restore کنید؛ آن را به DB فعال ندهید.

## وضعیت راستی‌آزمایی‌شده

در ۱۹ و ۲۳ دسامبر بکاپ‌های تاریخی تهیه شدند و دست‌نخورده باقی مانده‌اند. بکاپ کامل ۲۶ دسامبر برای انتشار `a65751a` تازه تهیه و رمزگذاری شد؛ مسیر و نتایج دقیق آن در `docs/test-results.md` ثبت شده است. این بکاپ در انتقال/آزمون محلی استفاده شد و هیچ restore روی staging فعال انجام نشد.

## حفاظت داده

در staging فقط سه حساب آزمایشی و یک کلینیک مصنوعی ساخته شده‌اند. هیچ بیمار، assessment، assignment، source JSON یا secret تولیدی وارد نشده است. ثبت‌نام، SMS، پرداخت و analysis خاموش/وصل‌نشده‌اند. از `docker compose down -v`، حذف volume یا restore روی DB فعال استفاده نکنید.
