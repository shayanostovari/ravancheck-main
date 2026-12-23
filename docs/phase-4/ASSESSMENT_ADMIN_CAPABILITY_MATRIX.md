# ماتریس قابلیت‌های بانک ارزیابی در Admin

| بخش | قابلیت | وضعیت و مرجع آزمون |
|---|---|---|
| دسته | ایجاد/ویرایش، کد پایدار، توضیح، آیکون مجاز، ترتیب، تصویر/alt عمومی، مخفی‌سازی، انتساب مجدد | تست Admin؛ حذف دستهٔ ارجاع‌شده محافظت می‌شود |
| ارزیابی | عنوان فارسی/انگلیسی، کد پایدار، دسته، شرح کوتاه/کامل، هدف، مدت، دستورالعمل، کاور عمومی/alt، featured، ترتیب، catalog visibility، انتشار و SEO | فرم ساخت‌یافته و API عمومی؛ شمارش سؤال از جدیدترین نسخهٔ منتشرشده |
| Sources and scientific readiness | Owner Admin provides a JSON source-reference list, licensing metadata object, and clinical-review metadata object; unknown legacy keys are preserved | List/object shapes are validated; internal metadata is omitted from the public API; metadata alone does not permit publication or clinical execution |
| ورود legacy | آپلود JSON، preview/count، mapping صریح، draft و history/hash | سازگاری ۱۳ فایل در DB ایزوله؛ منبع اصلی دست‌نخورده |
| ورود v2 | JSON نسخه‌دار، شناسه و جایگاه، سه نوع سؤال، selection، تصویر خصوصی و metadata per-form | تست parser، Admin، سه نوع سؤال و رسانهٔ ثبت‌شده |
| batch | چند فایل، category/mode/metadata مستقل هر فرم، تأیید نهایی پس از preview | سقف batch اعمال می‌شود؛ import در transaction |
| duplicate/rollback | تشخیص SHA-256، رد duplicate، خطای mapping/validation و بازگردانی تراکنش | تست‌های importer؛ preview پیش از نوشتن |
| نسخه | نسخهٔ تازه به شکل draft، انتشار صریح، نسخهٔ منتشرشده فقط خواندنی | سؤال و گزینهٔ published قابل ویرایش نیست؛ نسخهٔ assignment محفوظ می‌ماند |
| سؤال/گزینه | ویرایش draft، افزودن/حذف مجاز، متن، رسانه، ordering و source identity | formset قواعد انتخاب/گزینه را اعتبارسنجی می‌کند؛ source position از display order مستقل است |
| تصویر کاور | فایل عمومی raster یا PublicMediaAssetهای دستهٔ assessment؛ alt و preview | آزمون upload و انتخاب library؛ usage tracking محافظت‌شده است |
| تصویر سؤال/گزینه | آپلود raster در AssessmentMediaAsset خصوصی؛ preview فقط مسیر Admin مالک | تست permission، headerهای no-store/nosniff و عدم سرو عمومی فایل |
| API و رابط | catalog شامل metadata واقعی، زمان، سؤال‌های نسخهٔ جاری، دسته/کاور؛ نمایش featured و availability | Django API tests و Vitest؛ API آزمون شده، مرورگر زنده خیر |
| مجوز اجرا | کاتالوگ از eligibility اجرای بالینی جداست | draft غیرقابل‌اجرا؛ آزمون endpoint/assignmentهای موجود |
| امنیت رسانه | اعتبارسنجی raster، پسوند/بایت، سقف اندازه و مسیرهای عمومی/خصوصی جدا | تست امنیتی؛ اسکن بدافزار production هنوز لازم است |
