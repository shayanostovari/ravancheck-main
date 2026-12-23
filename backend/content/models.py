import uuid
from urllib.parse import urlsplit

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.db import models
from django.db.models.fields.files import FieldFile
from django.utils import timezone


MAX_LEGAL_ATTACHMENT_BYTES = 10 * 1024 * 1024


def validate_legal_pdf(upload):
    if upload.size > MAX_LEGAL_ATTACHMENT_BYTES:
        raise ValidationError("حجم پیوست PDF نباید بیشتر از ۱۰ مگابایت باشد.")
    close_after_validation = isinstance(upload, FieldFile) and upload._file is None
    position = upload.tell()
    try:
        upload.seek(0)
        signature = upload.read(5)
    finally:
        upload.seek(position)
        if close_after_validation:
            upload.close()
    if signature != b"%PDF-":
        raise ValidationError("محتوای فایل پیوست باید PDF معتبر باشد.")


def validate_public_image(upload):
    """Validate raster bytes, extension, size and dimensions; this is not malware scanning."""
    from assessments.media import inspect_assessment_image

    try:
        inspect_assessment_image(upload)
    except ValueError as exc:
        raise ValidationError(str(exc)) from exc


class OrderedContent(models.Model):
    order = models.PositiveIntegerField("ترتیب", default=0)
    visible = models.BooleanField("نمایش", default=True)

    class Meta:
        abstract = True


class SiteSettings(models.Model):
    site_name = models.CharField("نام سایت", max_length=160, blank=True)
    brand_name_fa = models.CharField("نام فارسی برند", max_length=100, blank=True)
    brand_name_en = models.CharField("نام انگلیسی برند", max_length=100, blank=True)
    tagline = models.CharField("شعار", max_length=300, blank=True)
    footer_tagline = models.CharField("شعار پابرگ", max_length=300, blank=True)
    footer_note = models.TextField("یادداشت پابرگ", blank=True)
    logo = models.ImageField("لوگو", upload_to="public/brand/", blank=True, validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_public_image])
    favicon = models.ImageField("آیکون سایت", upload_to="public/brand/", blank=True, validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_public_image])
    seo_title_suffix = models.CharField("پسوند عنوان SEO", max_length=100, blank=True)
    seo_default_description = models.CharField("توضیحات پیش‌فرض SEO", max_length=300, blank=True)
    seo_share_image = models.ImageField("تصویر اشتراک پیش‌فرض", upload_to="public/brand/share/", blank=True, validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_public_image])
    contact_emails = models.JSONField("ایمیل‌های تماس", default=list, blank=True)
    contact_phones = models.JSONField("شماره‌های تماس", default=list, blank=True)
    support_phone = models.CharField("شمارهٔ پشتیبانی", max_length=32, blank=True)
    business_hours = models.JSONField("ساعات کاری", default=list, blank=True)
    address = models.TextField("نشانی", blank=True)
    social_links = models.JSONField("شبکه‌های اجتماعی", default=list, blank=True)
    copyright = models.CharField("متن حق نشر", max_length=300, blank=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        verbose_name = "تنظیمات سایت"
        verbose_name_plural = "تنظیمات سایت"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("تنظیمات اصلی سایت قابل حذف نیست.")

    def __str__(self):
        return self.site_name or "تنظیمات سایت"


class PublicMediaAsset(models.Model):
    class Category(models.TextChoices):
        BRAND = "brand", "برند"
        EDITORIAL = "editorial", "صفحه و مقاله"
        ASSESSMENT = "assessment", "فهرست آزمون‌ها"
        OTHER = "other", "سایر رسانهٔ عمومی"

    title = models.CharField("عنوان رسانه", max_length=200)
    category = models.CharField("دستهٔ رسانه", max_length=20, choices=Category.choices, default=Category.EDITORIAL)
    image = models.ImageField("فایل عمومی", upload_to="public/library/%Y/%m/", validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_public_image])
    alt_text = models.CharField("متن جایگزین", max_length=300)
    tags = models.JSONField("برچسب‌ها", default=list, blank=True)
    width = models.PositiveIntegerField("عرض", default=0, editable=False)
    height = models.PositiveIntegerField("ارتفاع", default=0, editable=False)
    size_bytes = models.PositiveIntegerField("حجم فایل", default=0, editable=False)
    uploaded_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="public_media_assets")
    created_at = models.DateTimeField("بارگذاری", auto_now_add=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        ordering = ("-created_at", "title")
        verbose_name = "رسانهٔ عمومی"
        verbose_name_plural = "کتابخانهٔ رسانه‌های عمومی"

    def __str__(self):
        return self.title

    def clean(self):
        super().clean()
        if self.image and not self.alt_text.strip():
            raise ValidationError({"alt_text": "برای رسانهٔ تصویری متن جایگزین وارد کنید."})
        if not isinstance(self.tags, list) or any(not isinstance(tag, str) or not tag.strip() for tag in self.tags):
            raise ValidationError({"tags": "برچسب‌ها باید فهرستی از متن‌های غیرخالی باشند."})

    @staticmethod
    def _count_json_references(value, media_path):
        if isinstance(value, dict):
            return sum(PublicMediaAsset._count_json_references(child, media_path) for child in value.values())
        if isinstance(value, list):
            return sum(PublicMediaAsset._count_json_references(child, media_path) for child in value)
        if not isinstance(value, str):
            return 0
        return int(urlsplit(value).path == media_path)

    def usage_locations(self):
        if not self.image:
            return []
        path = urlsplit(self.image.url).path
        found = []
        from assessments.models import Assessment, AssessmentCategory

        json_fields = (
            (PublicPage, ("content", "settings", "seo"), "PublicPage"),
            (Article, ("body", "seo"), "Article"),
            (Assessment, ("seo",), "Assessment"),
            (LegalDocument, ("sections", "seo"), "LegalDocument"),
            (DashboardEditorial, ("announcements", "page_descriptions", "sections"), "DashboardEditorial"),
            (AuthenticationEditorial, ("pages", "sections", "support_links"), "AuthenticationEditorial"),
        )
        for model, fields, label in json_fields:
            for row in model.objects.values("pk", *fields).iterator():
                usages = sum(self._count_json_references(row[field], path) for field in fields)
                if usages:
                    found.append(f"{label} {row['pk']} ({usages})")

        file_fields = (
            (SiteSettings, "logo", "SiteSettings.logo"), (SiteSettings, "favicon", "SiteSettings.favicon"),
            (SiteSettings, "seo_share_image", "SiteSettings.seo_share_image"),
            (Article, "cover", "Article.cover"), (BlogCategory, "image", "BlogCategory.image"),
            (Author, "avatar", "Author.avatar"), (Assessment, "public_cover", "Assessment.public_cover"),
            (AssessmentCategory, "image", "AssessmentCategory.image"),
        )
        for model, field_name, label in file_fields:
            if model.objects.filter(**{field_name: self.image.name}).exists():
                found.append(label)
        return found

    @property
    def usage_count(self):
        return sum(int(location.rsplit("(", 1)[-1].rstrip(")")) if "(" in location else 1 for location in self.usage_locations())

    def save(self, *args, **kwargs):
        old_image = ""
        if self.pk:
            previous = type(self).objects.filter(pk=self.pk).first()
            if previous and previous.image:
                old_image = previous.image.name
                new_image = self.image.name if self.image else ""
                if new_image != old_image and previous.usage_count:
                    raise ValidationError("تصویر رسانهٔ در حال استفاده قابل تعویض نیست؛ یک رسانهٔ تازه بسازید.")
        if self.image:
            self.full_clean()
            self.width = self.image.width
            self.height = self.image.height
            self.size_bytes = self.image.size
        result = super().save(*args, **kwargs)
        if old_image and self.image.name != old_image:
            self.image.storage.delete(old_image)
        return result

    def delete(self, *args, **kwargs):
        if self.usage_count:
            raise ValidationError("رسانهٔ استفاده‌شده قابل حذف نیست؛ ابتدا ارجاع‌های محتوای عمومی را اصلاح کنید.")
        storage = self.image.storage if self.image else None
        name = self.image.name if self.image else ""
        result = super().delete(*args, **kwargs)
        if storage and name:
            storage.delete(name)
        return result


class NavigationItem(OrderedContent):
    class Menu(models.TextChoices):
        HEADER = "header", "سربرگ"
        FOOTER = "footer", "پابرگ"

    menu = models.CharField("منو", max_length=10, choices=Menu.choices)
    label = models.CharField("عنوان", max_length=100)
    destination = models.JSONField("مقصد امن", default=dict)
    parent = models.ForeignKey("self", verbose_name="زیرمنوی والد", on_delete=models.PROTECT, null=True, blank=True, related_name="children")

    class Meta:
        ordering = ("menu", "order", "pk")
        verbose_name = "پیوند منو"
        verbose_name_plural = "پیوندهای منو"

    def __str__(self):
        return self.label

    def clean(self):
        super().clean()
        if self.parent_id:
            if self.parent_id == self.pk or self.parent.parent_id:
                raise ValidationError({"parent": "زیرمنو فقط یک سطح دارد و نمی‌تواند به خودش یا زیرمنوی دیگر وابسته باشد."})
            if self.parent.menu != self.menu:
                raise ValidationError({"parent": "پیوند والد باید در همان منو باشد."})


class Announcement(OrderedContent):
    title = models.CharField("عنوان", max_length=200)
    body = models.CharField("متن", max_length=500, blank=True)
    link = models.JSONField("پیوند", default=dict, blank=True)
    starts_at = models.DateTimeField("شروع نمایش", null=True, blank=True)
    ends_at = models.DateTimeField("پایان نمایش", null=True, blank=True)

    class Meta:
        ordering = ("order", "pk")
        verbose_name = "اعلان سایت"
        verbose_name_plural = "اعلان‌های سایت"


class PublicPage(models.Model):
    class Kind(models.TextChoices):
        HOME = "home", "خانه"
        ABOUT = "about", "درباره ما"
        CONTACT = "contact", "تماس با ما"
        ASSESSMENTS = "assessments", "معرفی آزمون‌ها"
        PRICING = "pricing", "تعرفه‌ها"
        LOGIN = "login", "ورود"
        BLOG = "blog", "وبلاگ"

    kind = models.CharField("صفحه", max_length=20, choices=Kind.choices, unique=True)
    title = models.CharField("عنوان", max_length=200, blank=True)
    intro = models.TextField("مقدمه", blank=True)
    content = models.JSONField("بخش‌ها (ساخت‌یافته)", default=list, blank=True)
    settings = models.JSONField("پیکربندی صفحه", default=dict, blank=True)
    seo = models.JSONField("تنظیمات SEO", default=dict, blank=True)
    published = models.BooleanField("انتشار", default=False)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        verbose_name = "صفحه عمومی"
        verbose_name_plural = "صفحه‌های عمومی"

    def __str__(self):
        return self.get_kind_display()


class FAQ(OrderedContent):
    question = models.CharField("پرسش", max_length=500)
    answer = models.TextField("پاسخ", blank=True)
    group = models.CharField("گروه", max_length=80, blank=True)

    class Meta:
        ordering = ("order", "pk")
        verbose_name = "پرسش متداول"
        verbose_name_plural = "پرسش‌های متداول"

    def __str__(self):
        return self.question[:80]


class BlogCategory(OrderedContent):
    slug = models.SlugField("شناسه", max_length=100, unique=True)
    name = models.CharField("نام", max_length=120)
    description = models.TextField("توضیحات", blank=True)
    image = models.ImageField("تصویر", upload_to="public/blog/categories/", blank=True, validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_public_image])

    class Meta:
        ordering = ("order", "name")
        verbose_name = "دسته وبلاگ"
        verbose_name_plural = "دسته‌های وبلاگ"

    def __str__(self):
        return self.name


class Author(models.Model):
    name = models.CharField("نام", max_length=160)
    role = models.CharField("عنوان", max_length=160, blank=True)
    bio = models.TextField("زندگی‌نامه", blank=True)
    avatar = models.ImageField("تصویر", upload_to="public/blog/authors/", blank=True, validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_public_image])

    class Meta:
        verbose_name = "نویسنده"
        verbose_name_plural = "نویسندگان"

    def __str__(self):
        return self.name


class Article(OrderedContent):
    class Status(models.TextChoices):
        DRAFT = "draft", "پیش‌نویس"
        PUBLISHED = "published", "منتشرشده"
        ARCHIVED = "archived", "بایگانی"

    slug = models.SlugField("نشانی", max_length=180, unique=True)
    title = models.CharField("عنوان", max_length=250)
    subtitle = models.CharField("زیرعنوان", max_length=300, blank=True)
    summary = models.TextField("خلاصه", blank=True)
    body = models.JSONField("بدنه ساخت‌یافته", default=list, blank=True)
    related_articles = models.ManyToManyField(
        "self", verbose_name="مقاله‌های مرتبط", symmetrical=False, blank=True, related_name="related_from"
    )
    category = models.ForeignKey(BlogCategory, verbose_name="دسته", on_delete=models.SET_NULL, null=True, blank=True, related_name="articles")
    author = models.ForeignKey(Author, verbose_name="نویسنده", on_delete=models.SET_NULL, null=True, blank=True, related_name="articles")
    cover = models.ImageField("تصویر اصلی", upload_to="public/blog/covers/", blank=True, validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_public_image])
    cover_alt = models.CharField("متن جایگزین تصویر اصلی", max_length=300, blank=True)
    seo = models.JSONField("SEO", default=dict, blank=True)
    featured = models.BooleanField("ویژه", default=False)
    shareable = models.BooleanField("قابل اشتراک", default=True)
    reading_minutes = models.PositiveSmallIntegerField("زمان مطالعه (دقیقه)", null=True, blank=True)
    status = models.CharField("وضعیت", max_length=12, choices=Status.choices, default=Status.DRAFT)
    published_at = models.DateTimeField("زمان انتشار", null=True, blank=True)
    tags = models.JSONField("برچسب‌ها", default=list, blank=True)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        ordering = ("-published_at", "order", "pk")
        verbose_name = "مقاله"
        verbose_name_plural = "مقاله‌ها"

    def save(self, *args, **kwargs):
        if self.status == self.Status.PUBLISHED and self.published_at is None:
            self.published_at = timezone.now()
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        if self.cover and not self.cover_alt.strip():
            raise ValidationError({"cover_alt": "برای تصویر اصلی مقاله متن جایگزین وارد کنید."})

    def __str__(self):
        return self.title


class LegalDocument(models.Model):
    class Kind(models.TextChoices):
        TERMS = "terms", "شرایط استفاده"
        PRIVACY = "privacy", "حریم خصوصی"

    kind = models.CharField("نوع", max_length=12, choices=Kind.choices)
    version = models.CharField("نسخه", max_length=40)
    title = models.CharField("عنوان", max_length=200)
    intro = models.TextField("مقدمه", blank=True)
    sections = models.JSONField("بخش‌های ساخت‌یافته", default=list, blank=True)
    attachment_label = models.CharField("عنوان پیوست", max_length=160, blank=True)
    attachment = models.FileField(
        "پیوست PDF عمومی",
        upload_to="public/legal/",
        blank=True,
        validators=[FileExtensionValidator(["pdf"]), validate_legal_pdf],
    )
    seo = models.JSONField("SEO", default=dict, blank=True)
    effective_at = models.DateField("تاریخ اجرا", null=True, blank=True)
    published = models.BooleanField("انتشار", default=False)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)

    class Meta:
        ordering = ("kind", "-created_at")
        constraints = [models.UniqueConstraint(fields=("kind", "version"), name="uniq_legal_kind_version")]
        verbose_name = "نسخه سند حقوقی"
        verbose_name_plural = "نسخه‌های اسناد حقوقی"

    def __str__(self):
        return f"{self.get_kind_display()} · {self.version}"

    def save(self, *args, **kwargs):
        if self.pk:
            previous = type(self).objects.filter(pk=self.pk, published=True).first()
            if previous:
                fields = ("kind", "version", "title", "intro", "sections", "attachment_label", "attachment", "seo", "effective_at", "created_by_id")
                if any(getattr(previous, field) != getattr(self, field) for field in fields):
                    raise ValidationError("نسخه منتشرشده سند حقوقی تغییرناپذیر است؛ نسخه تازه بسازید.")
                if not self.published:
                    raise ValidationError("نسخه منتشرشده سند حقوقی را نمی‌توان از انتشار خارج کرد.")
        super().save(*args, **kwargs)

    def clean(self):
        super().clean()
        if self.attachment and not (self.attachment_label or "").strip():
            raise ValidationError({"attachment_label": "برای پیوست PDF عنوان وارد کنید."})

    def delete(self, *args, **kwargs):
        if self.published:
            raise ValidationError("نسخه منتشرشده سند حقوقی حذف نمی‌شود.")
        return super().delete(*args, **kwargs)


class ContactSubmission(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    values = models.JSONField("اطلاعات فرم", default=dict)
    created_at = models.DateTimeField("دریافت", auto_now_add=True)
    remote_fingerprint = models.CharField("شناسه محدودسازی (هش)", max_length=64, blank=True)
    handled = models.BooleanField("رسیدگی‌شده", default=False)

    class Meta:
        ordering = ("-created_at",)
        verbose_name = "درخواست تماس"
        verbose_name_plural = "درخواست‌های تماس"

    def __str__(self):
        return f"درخواست تماس · {self.created_at:%Y-%m-%d %H:%M}"


class AuthenticationEditorial(models.Model):
    """Editorial material only; authentication steps and capabilities remain server-owned."""
    pages = models.JSONField("متن صفحه‌های احراز هویت", default=dict, blank=True)
    image = models.ImageField("تصویر تزئینی", upload_to="public/auth/", blank=True, validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_public_image])
    sections = models.JSONField("بخش‌های معرفی", default=list, blank=True)
    support_links = models.JSONField("پیوندهای پشتیبانی", default=list, blank=True)
    contact_note = models.TextField("یادداشت تماس", blank=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        verbose_name = "محتوای صفحات ورود و ثبت‌نام"
        verbose_name_plural = "محتوای صفحات ورود و ثبت‌نام"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("تنظیم محتوای احراز هویت قابل حذف نیست.")


class DashboardEditorial(models.Model):
    class Audience(models.TextChoices):
        PSYCHOLOGIST = "psychologist", "روان‌شناس"
        CLINIC_MANAGER = "clinic_manager", "مدیر کلینیک"

    audience = models.CharField("مخاطب", max_length=20, choices=Audience.choices, unique=True)
    welcome_text = models.TextField("متن خوشامد", blank=True)
    help_text = models.TextField("راهنما", blank=True)
    announcements = models.JSONField("اعلان‌های ویرایشی", default=list, blank=True)
    page_descriptions = models.JSONField("توضیحات صفحه‌ها", default=dict, blank=True)
    sections = models.JSONField("بخش‌های اطلاع‌رسانی", default=list, blank=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        verbose_name = "محتوای داشبورد"
        verbose_name_plural = "محتوای داشبورد"

    def __str__(self):
        return self.get_audience_display()


class RegistrationPolicy(models.Model):
    require_terms = models.BooleanField("پذیرش شرایط استفاده هنگام ثبت‌نام", default=False)
    require_privacy = models.BooleanField("پذیرش حریم خصوصی هنگام ثبت‌نام", default=False)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        verbose_name = "سیاست پذیرش اسناد ثبت‌نام"
        verbose_name_plural = "سیاست پذیرش اسناد ثبت‌نام"

    def save(self, *args, **kwargs):
        self.pk = 1
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        raise ValidationError("سیاست پذیرش اسناد قابل حذف نیست.")


class LegalAcknowledgement(models.Model):
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="legal_acknowledgements")
    document = models.ForeignKey(LegalDocument, on_delete=models.PROTECT, related_name="acknowledgements")
    accepted_at = models.DateTimeField("پذیرش", auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=("user", "document"), name="uniq_user_legal_acknowledgement")]
        ordering = ("accepted_at",)
        verbose_name = "پذیرش سند حقوقی"
        verbose_name_plural = "پذیرش‌های اسناد حقوقی"
