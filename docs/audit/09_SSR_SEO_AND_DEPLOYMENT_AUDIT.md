# ممیزی SSR، SEO و امکان استقرار

## SSR و SEO

TanStack Start SSR build موفق شد. Source دارای public route loaders برای محتوا، editorial، مقالات و catalog است؛ `DJANGO_ORIGIN` در سمت server و proxy مسیرهای `/api`، `/admin` و `/media/public` استفاده می‌شود. Sitemap از endpoint عمومی Django می‌آید. مسیرهای خصوصی به noindex/security middleware متکی‌اند. این‌ها بررسی source/build هستند؛ هیچ پاسخ خام HTTP از SSR، head/canonical، sitemap یا robots در این ممیزی دریافت نشد.

`VITE_SITE_URL`/تنظیم دامنه در محیط جاری خالی است؛ بنابراین canonical production قابل تأیید نیست. محتوای public در SQLite خالی است. Build همچنین هشدار می‌دهد پیکربندی Vite از plugin `vite-tsconfig-paths` استفاده می‌کند و Nitro خروجی `.output`/`.wrangler` دارد؛ target نهایی hosting و routing انتخاب نشده است.

## استقرار و Netafraz

هیچ Docker/Compose، CI یا manifest استقرار قابل اتکایی در ریشه شناسایی نشد و خود workspace Git metadata ندارد. Public shared-hosting page نت‌افراز Linux/DirectAdmin و قابلیت‌های عمومی PHP/CGI را فهرست می‌کند؛ از آن صفحه، پشتیبانی Django ASGI/WSGI، PostgreSQL، Node SSR یا process manager برای نیاز این سامانه اثبات نمی‌شود. نتیجه، «عدم تأیید از مستندات عمومی» است، نه حکم قطعی عدم پشتیبانی.

قبل از انتخاب/خرید، کتبی بپرسید: Python runtime/venv و process پایدار Django، Node runtime برای SSR، supervisor، PostgreSQL و TLS/pooling، reverse proxy و routeهای custom، رسانهٔ خصوصی رمزگذاری‌شده، backup/restore، SSH، محدودیت CPU/RAM/process و محل نگهداری داده. هیچ provider زنده متصل یا خریدی انجام نشده است.

## الزامات پیش از production

PostgreSQL staging و migration/concurrency، URLهای HTTPS و reverse proxy، دامنه و metadata، object/private media storage، backup restore، malware scanning، notification worker، observability/alerting، dependency advisory scan، load test و penetration test مجاز لازم‌اند. ظرفیت پیشنهادی فقط فرض اولیه و نیازمند benchmark است: staging حدود ۲ vCPU/۴GB/۴۰GB؛ شروع production حدود ۴ vCPU/۸GB/۸۰GB به‌علاوهٔ storage پشتیبان‌شدهٔ جدا. این برآورد engine سنگین را شامل نمی‌شود.
