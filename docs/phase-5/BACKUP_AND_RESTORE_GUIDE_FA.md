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

هویت age فقط در پوشهٔ محلیِ ACL-protected `.local-private-backups/phase5c/age-identity.txt` است. در Windows PowerShell، پشتیبان را در PostgreSQL موقت و جدا از staging بازیابی کنید:

```powershell
& 'D:\RavanCheck\scripts\restore-staging-isolated.ps1' `
  -ArchivePath 'D:\RavanCheck\.local-private-backups\phase5c\ravancheck-staging-db-20261219T214748Z.tar.gz.age' `
  -IdentityPath 'D:\RavanCheck\.local-private-backups\phase5c\age-identity.txt'
```

اسکریپت فقط عضو `database.dump` را می‌پذیرد، PostgreSQL disposable و volume موقت می‌سازد، restore را اجرا و جدول migration را می‌خواند، سپس منابع آزمایشی را پاک می‌کند. به پایگاه فعال یا volumeهای رسانه وصل نمی‌شود. نسخهٔ POSIX همین آزمون در `scripts/restore-staging-isolated.sh` است و identity باید روی میزبان محلی باقی بماند.

## وضعیت راستی‌آزمایی‌شده

در ۱۹ دسامبر ۲۰۲۶، پیش از ساخت حساب‌های پذیرش و پیش از هر واردسازی، فایل `/opt/ravancheck-staging/.backups/ravancheck-staging-db-20261219T214748Z.tar.gz.age` ساخته شد. نسخهٔ ciphertext محلی در پوشهٔ Git-ignored قرار دارد. رمزگشایی و restore به PostgreSQL 16 موقت موفق بود؛ ۵۴ رکورد migration خوانده شدند. کانتینر و volume آزمایشی حذف شدند و پایگاه staging فعال دست‌نخورده ماند.

## حفاظت داده

در staging فقط سه حساب آزمایشی و یک کلینیک مصنوعی ساخته شده‌اند. هیچ بیمار، assessment، assignment، source JSON یا secret تولیدی وارد نشده است. ثبت‌نام، SMS، پرداخت و analysis خاموش/وصل‌نشده‌اند. از `docker compose down -v`، حذف volume یا restore روی DB فعال استفاده نکنید.
