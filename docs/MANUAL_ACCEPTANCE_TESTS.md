# راهنمای آزمون پذیرش دستی RavanCheck

> **اصلاح وضعیت ۱۷ دسامبر ۲۰۲۶:** در شمارش read-only فعلی دو حساب وجود دارد (یک platform superuser و یک psychologist). هیچ plan/subscription/clinic/patient/assignment/ticket یا public CMS content فعلی وجود ندارد. مرورگر و HTTP هنوز در این میزبان تأیید نشده‌اند؛ مراحل زیر راهنمای آزمون پس از بالا آمدن سرویس‌ها هستند.

این راهنما برای پذیرش مالک روی محیط توسعه است، نه محیط تولید. فقط داده و شمارهٔ ساختگی/آزمایشی تحت اختیار خودتان استفاده کنید. آزمون‌ها را با همان پایگاه محلی موجود و بدون reset اجرا کنید. در محیط فعلی، HTTP loopback پاسخ نمی‌دهد؛ بنابراین آزمون‌های مرورگری تا اجرای سرویس‌ها در میزبان مجاز **در انتظار** هستند.

## وضعیت پیش‌نیاز فعلی

- SQLite موجود migration شده و شامل ۱۳ فرم واردشده در وضعیت draft است.
- دو حساب موجود است؛ یک platform superuser و یک psychologist. مدیر کلینیک، چهار عضو، بیمار، plan، subscription، clinic، support ticket و assignment وجود ندارد.
- Terms/Privacy منتشرشده صفر است؛ مسیر ثبت‌نام عمومی تا ورود متن‌های حقوقی معتبر توسط مالک، به‌درستی بسته می‌ماند.
- در DB فعلی نه نسخهٔ بالینی و نه نسخهٔ مصنوعی development executable وجود ندارد. Admin انتشار کاتالوگ را از مجوز اجرای بالینی جدا نگه می‌دارد. فرمان پایین فقط assessment مصنوعی جداگانه را در development آماده می‌کند؛ ۱۳ assessment واردشده را فعال نکنید.
- یک category ارزیابی موجود است. پیش از importهای جدید، دوباره همان ۱۳ فایل را وارد نکنید.
- روش توسعهٔ OTP: provider محلی کد را به outbox می‌فرستد؛ superuser واردشده از GET /api/v1/auth/dev/otp/{challenge_id}/ کد را می‌خواند. endpoint به staff نیاز دارد و فقط با DEBUG کار می‌کند. پیامک زنده ارسال نمی‌شود.
- اگر registration را می‌آزمایید، متن Terms و Privacy واقعی و تأییدشده باید پیش‌تر توسط مالک در Admin وارد و منتشر شده باشد. متن حقوقی نمونه/جعلی نسازید.

## شروع سرویس‌ها و آماده‌سازی

### شروع

پنجرهٔ backend:

~~~powershell
cd D:\RavanCheck\backend
$env:DJANGO_SETTINGS_MODULE = 'config.settings.development'
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py createsuperuser
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
~~~

اگر به Admin نیاز ندارید و مدیر موجود است، از createsuperuser عبور کنید. در پایگاه فعلی مدیر سامانه وجود ندارد؛ ساخت تعاملی لازم است. شماره باید یکتا باشد. رمز را تعاملی وارد کنید، نه به‌عنوان آرگومان shell.

پنجرهٔ frontend:

~~~powershell
cd D:\RavanCheck\frontend
$env:DJANGO_ORIGIN = 'http://127.0.0.1:8000'
bun run dev -- --host 127.0.0.1
~~~

Vite نشانی را در ترمینال اعلام می‌کند. در این میزبان 127.0.0.1:8080 اعلام شد، ولی درخواست HTTP timeout شد و سرویس متوقف گردید. Admin مستقیم: http://127.0.0.1:8000/admin/. Health: http://127.0.0.1:8000/api/v1/health/. هیچ‌کدام در این محیط پاسخگو تأیید نشده‌اند.

### ساخت حساب و دادهٔ synthetic

1. **مدیر سامانه:** createsuperuser را تعاملی اجرا کنید. از شمارهٔ یکتای تحت اختیار خود استفاده کنید؛ DB فعلی superuser ندارد. رمز را در prompt وارد کنید، نه command line.
2. **حساب‌ها، بیمار، اشتراک و ارزیابی synthetic:** از فرمان زیر استفاده کنید. شماره باید synthetic و در پایگاه موجود نباشد:

~~~powershell
cd D:\RavanCheck\backend
$syntheticPsychologistMobile = Read-Host 'شمارهٔ آزمایشی روان‌شناس (فقط محیط محلی)'
.\.venv\Scripts\python.exe manage.py setup_local_acceptance --psychologist-mobile $syntheticPsychologistMobile
~~~

فرمان برای روان‌شناس، مراجع مصنوعی، اشتراک فردی پنهان/فعال، دسته و فرم فنی غیر‌بالینی سه‌سؤالی آماده می‌کند. رمز پیش‌فرض ندارد؛ برای ورود به dashboard در همین محیط رمز را تعاملی تنظیم کنید:

~~~powershell
.\.venv\Scripts\python.exe manage.py changepassword $syntheticPsychologistMobile
~~~

اجرای دوباره، فقط fixtureای را که خود فرمان ساخته است تشخیص می‌دهد؛ حساب عادی، نقش ناسازگار، plan آشکار یا اشتراک منقضی را تغییر نمی‌دهد و با خطا متوقف می‌شود.

برای ساخت کلینیک و چهار عضو مصنوعی، شماره‌ها را جداگانه و فقط برای این محیط بسازید:

~~~powershell
$syntheticManagerMobile = Read-Host 'شمارهٔ آزمایشی مدیر کلینیک'
$syntheticClinicMembers = @(
  (Read-Host 'شمارهٔ روان‌شناس کلینیک ۱'),
  (Read-Host 'شمارهٔ روان‌شناس کلینیک ۲'),
  (Read-Host 'شمارهٔ روان‌شناس کلینیک ۳'),
  (Read-Host 'شمارهٔ روان‌شناس کلینیک ۴')
)
.\.venv\Scripts\python.exe manage.py setup_local_acceptance --psychologist-mobile $syntheticPsychologistMobile --clinic-manager-mobile $syntheticManagerMobile --clinic-psychologist-mobiles $syntheticClinicMembers
~~~

برای ورود جداگانه، `manage.py changepassword` را برای مدیر و هر چهار عضو اجرا کنید. دستهٔ پشتیبانی اختیاری با `--include-support-category` به‌صورت hidden/inactive ساخته می‌شود؛ برای آزمون محلی در Admin صریحاً visible/available کنید. فرمان بیرون از development رد می‌شود و در production هیچ راهی برای فعال‌کردن assessment بالینی ایجاد نمی‌کند. ثبت‌نام عمومی را فقط پس از انتشار Terms/Privacy معتبر آزمایش کنید؛ OTP توسعه را از endpoint ادمینِ مستندشده در بالای همین راهنما بخوانید.

## آزمون‌های دستی

هر مورد با **پیش‌نیاز، گام‌ها، انتظار و معیار قبول/رد** مشخص شده است. URLها routeهای واقعی کد هستند؛ تا وقتی میزبان دسترسی loopback ندهد، نتیجه را «در انتظار محیط» ثبت کنید، نه Pass.

### MA-01 — سایت عمومی

- **پیش‌نیاز:** frontend/backend اجرا باشند؛ دادهٔ عمومی تأییدشده لازم نیست.
- **URL:** /, /assessments, /pricing, /about, /contact, /blog, /terms, /privacy.
- **گام‌ها:** هر مسیر را مستقیم باز کنید، refresh کنید، لینک‌های سربرگ/پابرگ را دنبال کنید؛ صفحهٔ ناموجود را نیز باز کنید.
- **انتظار:** RTL و layout تأییدشده حفظ شود؛ محتوای unpublished به‌عنوان منتشرشده نمایش داده نشود؛ صفحهٔ ناموجود 404/empty امن داشته باشد.
- **قبول:** مسیرها بدون شکست runtime باز شوند و محتوای draft/خصوصی نشان داده نشود. **رد:** خطای JS/SSR، نمایش دادهٔ خصوصی یا نمایش content unpublished. **اکنون:** HTTP/browser در این میزبان مسدود است.

### MA-02 — محتوای پویا و انتشار صفحهٔ خانه

- **پیش‌نیاز:** superuser؛ صفحهٔ خانه با دادهٔ ساختگی غیرحقوقی در Admin ایجاد شود. صفحهٔ فعلی در DB صفر است؛ اگر رکورد خانه وجود داشت آن را overwrite نکنید.
- **URL:** Admin /admin/content/publicpage/؛ سایت /.
- **گام‌ها:** یک PublicPage با kind خانه، title آزمایشی و SEO آزمایشی بسازید؛ در content یک section پشتیبانی‌شده با id, type, order, visible, title قرار دهید؛ آن را منتشر و سایت را refresh کنید، سپس unpublished کنید.
- **انتظار:** section ثبت‌شده در سایت دیده شود و پس از unpublish از API/public view ناپدید شود.
- **قبول:** تغییر ذخیره‌شده بدون تغییر React اعمال شود و دادهٔ unpublished بیرون نرود. **رد:** محتوای نامعتبر به HTML اجرایی تبدیل شود یا unpublish اثری نداشته باشد.

### MA-03 — لوگو و تصویر

- **پیش‌نیاز:** superuser و تصویر برند تأییدشده/ساختگی مخصوص محیط توسعه. از لوگوی غیرمجاز استفاده نکنید.
- **URL:** Admin /admin/content/sitesettings/؛ برای لوگوی شخصی /dashboard/settings/branding.
- **گام‌ها:** تصویر را بارگذاری کنید، alt و preview قابل‌دسترسی را بررسی کنید؛ یک فایل با پسوند/محتوای ناسازگار را در DB آزمایشی رد کنید.
- **انتظار:** تصویر عمومی brand فقط از public media، نشان شخصی از endpoint خصوصی؛ محتوای بیمار یا فایل خصوصی از مسیر public قابل‌دریافت نباشد.
- **قبول:** نوع/اندازه و مسیر رعایت شوند، alt موجود باشد، private path 404/deny. **رد:** فایل خصوصی public شود یا فایل ناسالم پذیرفته شود.

### MA-04 — ساخت مدیر و ورود

- **پیش‌نیاز:** backend و SQLite بالا؛ در DB فعلی superuser صفر.
- **URL:** Admin /admin/, اپ /login.
- **گام‌ها:** createsuperuser را تعاملی اجرا کنید؛ سپس Admin را باز کنید. با کاربر staff غیر-superuser در tab جدا مسیر Admin را امتحان کنید.
- **انتظار:** مدیر سامانه به Admin دسترسی دارد؛ staff معمولی همهٔ changelistها را 403 می‌گیرد.
- **قبول:** رمز در shell history نیست و role server-side است. **رد:** staff معمولی مجوز مدیر بگیرد یا پس از logout محتوای خصوصی باقی بماند.

### MA-05 — ثبت‌نام روان‌شناس

- **پیش‌نیاز:** Terms/Privacy معتبر و منتشرشده؛ دسترسی به نشست superuser برای خواندن dev outbox.
- **URL:** /register؛ API زیر /api/v1/auth/register/otp/*.
- **گام‌ها:** شمارهٔ آزمایشی یکتا را وارد کنید؛ challenge را بگیرید؛ با نشست Admin کد dev را از /api/v1/auth/dev/otp/{challenge_id}/ بخوانید؛ ثبت‌نام را تکمیل و اسناد جاری را بپذیرید.
- **انتظار:** نقش پیش‌فرض روان‌شناس و حساب mobile-unique؛ ارسال پیامک واقعی رخ ندهد. در نبود سند معتبر، registration باید بسته بماند.
- **قبول:** ثبت‌نام فقط با OTP/context معتبر و پذیرش نسخهٔ جاری اسناد انجام شود. **رد:** دورزدن OTP/قانون یا ثبت‌نام با اسناد ناموجود. **اکنون:** اسناد حقوقی منتشرشده صفر؛ پیش‌نیاز موجود نیست.

### MA-06 — ورود، خروج و بازیابی رمز

- **پیش‌نیاز:** حساب development ساخته‌شده؛ برای OTP از MA-05 استفاده کنید.
- **URL:** /login, /forgot-password, /reset-password.
- **گام‌ها:** ورود با رمز، ورود OTP، خروج؛ سپس درخواست recovery، تأیید کد dev و تنظیم رمز تازه؛ کد منقضی/تکراری و شمارهٔ ناشناس را نیز امتحان کنید.
- **انتظار:** پیام anti-enumeration امن، حد تلاش/انقضا، session logout و recovery context یک‌بارمصرف؛ کد قدیمی مجدداً پذیرفته نشود.
- **قبول:** نشست پس از logout دیگر مجاز نیست و رمز فقط با context معتبر تغییر کند. **رد:** bypass، حدس بی‌محدودیت، نشت وجود حساب یا باقی‌ماندن session.

### MA-07 — داشبورد روان‌شناس

- **پیش‌نیاز:** حساب روان‌شناس، plan/subscription با قابلیت‌های موردنیاز، دادهٔ synthetic.
- **URL:** /dashboard/.
- **گام‌ها:** وارد شوید؛ تعدادهای empty، بیمار و تخصیص را بررسی کنید؛ logout کنید و URL مستقیم را باز کنید.
- **انتظار:** اعداد از API مالک‌محور باشند؛ هیچ fixture تولیدی یا raw token نمایش داده نشود؛ anonymous به login برود/401 امن بگیرد.
- **قبول:** فقط رکوردهای خود حساب. **رد:** دادهٔ کاربر دیگر، token یا دادهٔ جعلی production.

### MA-08 — مدیریت بیمار

- **پیش‌نیاز:** روان‌شناس دارای can_register_patient؛ شناسهٔ بیمار ساختگی.
- **URL:** /dashboard/patients, جزئیات /dashboard/patients/{id}.
- **گام‌ها:** بیمار synthetic بسازید، ویرایش کنید، جست‌وجو و تاریخچه را بررسی کنید؛ از حساب روان‌شناس دوم به همان شناسه دسترسی مستقیم بزنید.
- **انتظار:** list/detail شمارش تاریخچه را از تخصیص‌های همان مالک می‌گیرند؛ دسترسی کاربر دیگر 404/deny.
- **قبول:** ایجاد/ویرایش مالک‌محور و بدون delete/transfer خارج از scope. **رد:** افشای بین‌مالک یا دادهٔ واقعی.

### MA-09 — واردکردن JSON ارزیابی

- **پیش‌نیاز:** superuser؛ دسته موجود؛ فایل جدید سازگار یا فایل synthetic جدا. همان ۱۳ فایل واردشده را دوباره انتخاب نکنید.
- **URL:** Admin /admin/assessments/assessment/ سپس دکمهٔ «وارد کردن آزمون از فایل JSON»؛ مسیر مستقیم /admin/assessments/assessment/import-json/.
- **گام‌ها:** یک یا چند JSON را انتخاب کنید؛ «بررسی/پیش‌نمایش» را بزنید؛ تعداد فرم/سؤال/گزینه و ترتیب را بررسی کنید؛ category را انتخاب کنید؛ برای هر فرم یک code پایدار در خط جدا وارد کنید؛ تأیید کنید.
- **انتظار:** پیش‌نمایش شامل خطا/هشدار مکان‌دار است؛ محتوای تغییرکرده یا preview قدیمی رد می‌شود؛ همهٔ فرم‌ها اتمیک به‌صورت draft ساخته می‌شوند.
- **قبول:** آمار و order صحیح، تعداد created با preview برابر، نسخه‌ها executable=false. **رد:** import خاموش/ناقص، انتشار خودکار یا تغییر فایل منبع.

### MA-10 — ویرایش Assessment و نسخه

- **پیش‌نیاز:** superuser؛ نسخهٔ draft.
- **URL:** /admin/assessments/assessment/, /admin/assessments/assessmentversion/.
- **گام‌ها:** اطلاعات عمومی، category، توضیحات، تصویر عمومی و alt را ویرایش کنید؛ نسخه را باز و سؤال/گزینه را با ترتیب مبدأ بررسی کنید؛ یک نسخه را فقط پس از بازبینی مناسب برای کاتالوگ منتشر کنید؛ پس از انتشار ویرایش متنی را امتحان کنید.
- **انتظار:** تغییر نسخهٔ منتشرشده رد می‌شود؛ انتشار به‌معنی executableشدن نیست؛ جلد عمومی با جلد خصوصی runner متفاوت است.
- **قبول:** version تاریخی immutable و private media جدا. **رد:** overwrite نسخهٔ منتشرشده یا executableشدن ضمنی.

### MA-11 — ساخت تخصیص و پیوند امن

- **پیش‌نیاز:** فرمان `setup_local_acceptance` در DEBUG اجرا شده باشد؛ روان‌شناس synthetic رمز داشته باشد؛ entitlement آن فعال باشد. این فرمان assessment غیر‌بالینی را فقط برای development منتشر/مجاز می‌کند.
- **URL:** /dashboard/assignments/new.
- **گام‌ها:** نسخهٔ آزمایشی مجاز را انتخاب کنید، تخصیص بسازید، لینک را فقط برای همان بیمار آزمایشی کپی کنید؛ بررسی کنید فهرست تخصیص bearer token را بازسازی نمی‌کند.
- **انتظار:** server به نسخه، entitlement و مالکیت بیمار اعتبارسنجی می‌کند؛ نسخه‌های draft فعلی رد می‌شوند.
- **قبول:** لینک تصادفی/یک‌بار ایجاد و raw token در listing افشا نشود. **رد:** ساخته‌شدن تخصیص از فرم واردشدهٔ draft، افشای token یا دورزدن اشتراک.
- **وضعیت فعلی:** در DB اصلی این workspace هنوز فرمان اجرا نشده؛ در test DB مسیر ساخت/لینک با آزمون خودکار موفق است. برای پذیرش مالک فرمان را با شمارهٔ synthetic تازه اجرا کنید.

### MA-12 — runner، پایان و persistence پاسخ

- **پیش‌نیاز:** فقط پس از MA-11 موفق.
- **URL:** لینک token صادرشده (مسیر /assessment/{token}) و API /api/v1/runner/{token}/.
- **گام‌ها:** بدون ورود حساب لینک را باز کنید؛ سؤال‌ها را جلو/عقب کنید؛ پاسخ‌ها را در حافظه تغییر دهید؛ ارسال نهایی، status check، refresh/replay، token اشتباه/منقضی/لغوشده را امتحان کنید.
- **انتظار:** بیمار حساب لازم ندارد؛ autosave/resume انجام نمی‌شود؛ پاسخ فقط بعد از ارسال معتبر اتمیک ذخیره می‌شود؛ token نامعتبر امن رد و بیمار افشا نمی‌شود.
- **قبول:** یک submission برای assignment، status completed، duplicate امن، هیچ نتیجهٔ بالینی به بیمار نمایش داده نشود. **رد:** token افشا، پاسخ ناقص/غیرمجاز پذیرفته یا نتیجه جعل شود.
- **وضعیت فعلی:** پاسخ نهایی و جلوگیری از submission تکراری در API test شده‌اند؛ browser E2E هنوز اجرا نشده است.

### MA-13 — نمایش unavailable تحلیل

- **پیش‌نیاز:** یک submission ساختاریافته از آزمون توسعهٔ مجاز.
- **URL:** /dashboard/results, جزئیات نتیجه.
- **گام‌ها:** پس از completion، فهرست نتیجه را باز کنید؛ view/API را بررسی کنید.
- **انتظار:** وضعیت analysis برابر unavailable، بدون score/diagnosis/recommendation/report/answer leakage.
- **قبول:** توضیح صادقانه و عدم ایجاد خروجی ساختگی. **رد:** محاسبه یا ادعای بالینی غیرمجاز. **وضعیت فعلی:** UI/APIهای unavailable پیاده‌سازی شده‌اند اما journey کامل به MA-12 وابسته است.

### MA-14 — اشتراک و plan

- **پیش‌نیاز:** superuser، روان‌شناس synthetic؛ از plan موجود استفاده کنید یا plan آزمایشی تازه بسازید.
- **URL:** Admin /admin/organizations/subscriptionplan/, /admin/organizations/subscription/؛ اپ /dashboard/subscription.
- **گام‌ها:** plan فردی development بسازید؛ قابل‌نمایش/دسترسی و capabilityها را مطابق سناریوی محلی تنظیم کنید؛ subscription را به روان‌شناس متصل و با action Admin فعال کنید؛ شروع/پایان و capability را بررسی کنید.
- **انتظار:** snapshot پلن روی اشتراک ذخیره و backend مرجع قیمت/مجوز باشد؛ expire شدن capability را ببندد.
- **قبول:** دوره و مجوزها server-side اعمال شوند. **رد:** frontend مبلغ/مجوز را authority بداند یا plan فردی به clinic متصل شود.

برای کد تخفیف، superuser در `/admin/organizations/discountcode/` کد بسازد، نوع درصدی یا مبلغ ثابت، بازهٔ اعتبار، طرح‌های فردی مجاز و سقف استفاده را تنظیم و Active کند. در dashboard، checkout کد را اعمال کنید؛ مبلغ تخفیف و نهایی باید از quote سرور باشد. پرداخت development فقط شبیه‌سازی است. Redemption پس از موفقیت باید یک‌بار ثبت شود؛ callback تکراری نباید استفادهٔ دوم یا اشتراک تکراری بسازد. هیچ طرح/تخفیف کلینیکی از checkout خریداری نمی‌شود.

### MA-15 — checkout توسعه

- **پیش‌نیاز:** DEBUG=True, PAYMENT_PROVIDER=development, plan فردی و کاربر توسعه.
- **URL:** /dashboard/subscription/plans, /dashboard/payment/result/{reference}.
- **گام‌ها:** quote بگیرید، شبیه‌ساز توسعه را از POST دارای CSRF تکمیل کنید؛ همان درخواست را replay کنید؛ amount/status ساختگی در payload/URL را امتحان کنید.
- **انتظار:** فقط quote امضاشدهٔ سرور مرجع باشد؛ یک quote/پرداخت idempotent؛ در production route شبیه‌ساز 404/deny.
- **قبول:** پرداخت واقعی یا کارت بانکی در کار نباشد؛ replay دوباره اشتراک نسازد. **رد:** موفقیت صرفاً با query string یا مبلغ کاربر.

### MA-16 — نقش مدیر کلینیک

- **پیش‌نیاز:** مدیر کلینیک با عضویت فعال و چهار روان‌شناس عضو.
- **URL:** /clinic/, /clinic/psychologists, /clinic/patients, /clinic/assignments, /clinic/results.
- **گام‌ها:** وارد شوید، overview/نمودار/فهرست را ببینید؛ detail بیمار/روان‌شناس را باز کنید؛ مسیرهای خصوصی و یک شناسهٔ کلینیک دیگر را امتحان کنید.
- **انتظار:** read-only؛ تماس/جمعیت‌شناسی حساس، license، فایل، token، پاسخ، report و PDF افشا نشوند.
- **قبول:** فقط scope کلینیک و فیلدهای مجاز. **رد:** تغییر بیمار/عضویت، دادهٔ خارج کلینیک یا answer/token leakage.

### MA-17 — محدودیت عضویت کلینیک

- **پیش‌نیاز:** یک Clinic با ظرفیت چهار، manager جدا و چهار روان‌شناس.
- **URL:** Admin /admin/organizations/clinic/, /admin/organizations/clinicmembership/.
- **گام‌ها:** چهار عضویت فعال بسازید؛ تلاش برای عضو پنجم، حساب manager به‌عنوان روان‌شناس و عضویت تکراری کنید؛ یکی را غیرفعال و سپس عضو جایگزین را اضافه کنید.
- **انتظار:** ظرفیت، role و unique constraint enforce شود؛ manager خودش عضو psychologist نباشد.
- **قبول:** تنها ظرفیت مجاز و membership فعال درست. **رد:** عضو پنجم/تکراری یا manager-as-psychologist قبول شود.

### MA-18 — پشتیبانی

- **پیش‌نیاز:** SupportCategory فعال در Admin و حساب توسعه.
- **URL:** /dashboard/support, /dashboard/support/new, /clinic/support.
- **گام‌ها:** تیکت بسازید، پیام و پیوست synthetic بفرستید، با کاربر دیگر URL تیکت/attachment را باز کنید، با superuser پاسخ دهید.
- **انتظار:** مالک‌محور؛ manager فقط تیکت خودش را می‌بیند؛ پیوست private؛ هیچ دادهٔ بیمار لازم نیست.
- **قبول:** دیگران 404/deny، owner و platform admin مجاز. **رد:** staff معمولی attachment بین‌کاربران را بخواند.

### MA-19 — پروفایل، رمز و نشان شخصی

- **پیش‌نیاز:** روان‌شناس واردشده.
- **URL:** /dashboard/settings/profile, /dashboard/settings/security, /dashboard/settings/branding.
- **گام‌ها:** فیلدهای مجاز profile را تغییر دهید؛ رمز را عوض و session را بررسی کنید؛ نشان شخصی را بارگذاری/حذف کنید؛ URL عکس را بدون session باز کنید.
- **انتظار:** خصوصی، image validation و CSRF؛ حساب دیگر به فایل دسترسی ندارد.
- **قبول:** اطلاعات خصوصی و محدودیت فایل رعایت شود. **رد:** پروفایل یا لوگوی شخصی public cache/shared شود.

### MA-20 — SSR و SEO

- **پیش‌نیاز:** loopback مجاز؛ یک صفحهٔ عمومی منتشرشده با محتوای غیرحقوقی/SEO آزمایشی؛ VITE_SITE_URL فقط اگر مالک origin تأیید کرده است.
- **URL:** /, /about, /blog, /assessments, /robots.txt, /sitemap.xml, /dashboard/.
- **گام‌ها:** HTML خام بدون اجرای JS را دریافت کنید؛ title/description/canonical/OpenGraph را بررسی کنید؛ مسیر unpublished، robots/sitemap و route خصوصی را بررسی کنید.
- **انتظار:** محتوای عمومی و SEO در HTML اولیه؛ URLهای sitemap فقط همان origin؛ route خصوصی no-store/noindex/no-referrer.
- **قبول:** هیچ token/fixture/خصوصی در HTML نیست. **رد:** فقط پس از hydration محتوای عمومی بیاید یا route خصوصی index/cache شود. Probeهای درون‌پردازه‌ای قبلی pass بوده‌اند؛ HTTP واقعی هنوز اثبات نشده است.

### MA-21 — responsive و دسترس‌پذیری

- **پیش‌نیاز:** دسترسی browser در desktop و viewport باریک.
- **URL:** /, /dashboard/, /clinic/, /assessment/{token}.
- **گام‌ها:** عرض موبایل/تبلت/desktop، zoom، keyboard-only، focus، dialog، فرم‌ها، contrast و screen reader را بررسی کنید.
- **انتظار:** layout RTL و routeها بدون overflow/پنهان‌شدن کنترل کار کنند؛ label/focus مناسب باشد.
- **قبول:** تمام عملیات اصلی با keyboard و viewportهای لازم انجام شود. **رد:** focus گم، متن ناخوانا، کنترل خارج viewport یا محتوا پوشاننده. این مرور دستی هنوز اجرا نشده است.

### MA-22 — مجوز و مرزهای امنیت

- **پیش‌نیاز:** دو روان‌شناس، manager، superuser و رکوردهای synthetic متعلق به هرکدام.
- **URL:** APIهای /api/v1/patients/, /api/v1/documents/, /api/v1/clinic/, /api/v1/runner/, /api/v1/support/.
- **گام‌ها:** anonymous، مالک، غیرمالک، manager و staff را با GET/POST/CSRF، شناسهٔ دیگران، path traversal و tokenهای invalid آزمایش کنید؛ private/public cache و log را ببینید.
- **انتظار:** JSON 401/403 یا 404 مناسب، no-store، no-referrer و بدون secret/raw token/answer؛ Admin صرفاً superuser.
- **قبول:** تست منفی هیچ دادهٔ خارج scope ندهد. **رد:** دسترسی role/client-side-only، افشای token یا دسترسی فایل خصوصی.

## ثبت نتیجه

برای هر MA شماره، تاریخ، محیط، حساب/نقش synthetic (بدون رمز)، نتیجهٔ Pass/Fail/Blocked و شواهد غیرحساس را ثبت کنید. اگر loopback مجاز نبود، وضعیت سرویس و خطا را ثبت کنید و نتیجهٔ UI/API را حدس نزنید. گزارش یافته‌های حاضر در docs/FINAL_HANDOFF_REPORT.md است.
