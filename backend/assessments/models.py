import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models import Q
from django.utils import timezone
from django.core.validators import FileExtensionValidator, MaxValueValidator, MinValueValidator

from .media import inspect_assessment_image


def version_is_assignable(version):
    if not version or version.status != AssessmentVersion.Status.PUBLISHED:
        return False
    if version.is_clinically_executable:
        return not getattr(settings, "BLOCK_CLINICAL_ASSESSMENT_EXECUTION", False)
    local_synthetic_allowed = (
        settings.DEBUG and getattr(settings, "ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION", False)
    )
    staging_synthetic_allowed = getattr(settings, "ALLOW_STAGING_SYNTHETIC_ASSESSMENT_EXECUTION", False)
    return bool(
        (local_synthetic_allowed or staging_synthetic_allowed)
        and version.is_development_executable
        and version.assessment.is_development_fixture
        and version.assessment.code.startswith("synthetic-acceptance-")
    )


def validate_assessment_image(upload):
    try:
        inspect_assessment_image(upload)
    except ValueError as exc:
        raise ValidationError(str(exc)) from exc


class AssessmentCategory(models.Model):
    ICON_CHOICES = (
        ("", "بدون آیکون اختصاصی"), ("check", "تأیید"), ("clipboard", "فهرست"),
        ("file", "سند"), ("handshake", "همراهی"), ("grid", "شبکه"),
        ("link", "پیوند"), ("lock", "قفل"), ("shield", "حفاظت"),
        ("sparkles", "درخشش"), ("users", "افراد"),
    )
    code = models.SlugField("شناسهٔ دسته", max_length=80, unique=True)
    name = models.CharField("نام دسته", max_length=160)
    description = models.TextField("توضیحات", blank=True)
    image = models.ImageField("تصویر عمومی دسته", upload_to="public/assessment-categories/%Y/%m/", blank=True,
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_assessment_image])
    image_alt = models.CharField("متن جایگزین تصویر", max_length=300, blank=True)
    icon = models.CharField("آیکون تأییدشده", max_length=24, blank=True, choices=ICON_CHOICES)
    order = models.PositiveIntegerField("ترتیب", default=0)
    visible = models.BooleanField("نمایش در فهرست", default=True)

    class Meta:
        ordering = ("order", "name")
        verbose_name = "دستهٔ آزمون"
        verbose_name_plural = "دسته‌های آزمون"

    def __str__(self):
        return self.name

    def clean(self):
        super().clean()
        if self.image and not self.image_alt.strip():
            raise ValidationError({"image_alt": "برای تصویر دسته متن جایگزین وارد کنید."})
        if self.pk and AssessmentCategory.objects.filter(pk=self.pk).exclude(code=self.code).exists() and self.assessments.exists():
            raise ValidationError({"code": "شناسهٔ دسته پس از اتصال آزمون ثابت می‌ماند؛ نام دسته را به‌روزرسانی کنید."})

    def save(self, *args, **kwargs):
        if self.pk:
            previous = type(self).objects.filter(pk=self.pk).only("code").first()
            if previous and previous.code != self.code and self.assessments.exists():
                raise ValidationError({"code": "شناسهٔ دسته پس از اتصال آزمون ثابت می‌ماند؛ نام دسته را به‌روزرسانی کنید."})
        return super().save(*args, **kwargs)


class AssessmentMediaAsset(models.Model):
    """Private, owner-uploaded raster assets addressable by stable JSON v2 codes."""

    code = models.SlugField("شناسهٔ رسانهٔ خصوصی", max_length=100, unique=True)
    image = models.ImageField("تصویر محرمانهٔ آزمون", upload_to="assessments/private/assets/%Y/%m/",
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_assessment_image])
    alt = models.CharField("متن جایگزین", max_length=300)
    description = models.CharField("توضیح مدیریتی", max_length=300, blank=True)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)

    class Meta:
        ordering = ("code",)
        verbose_name = "رسانهٔ محرمانهٔ آزمون"
        verbose_name_plural = "رسانه‌های محرمانهٔ آزمون"

    def __str__(self):
        return self.code

    def clean(self):
        super().clean()
        if self.image and not self.alt.strip():
            raise ValidationError({"alt": "برای تصویر محرمانه متن جایگزین وارد کنید."})
        if self.pk:
            previous = type(self).objects.filter(pk=self.pk).first()
            if previous:
                used = Question.objects.filter(image=previous.image.name).exists() or QuestionOption.objects.filter(image=previous.image.name).exists()
                if used and (previous.code != self.code or previous.image.name != self.image.name):
                    raise ValidationError("شناسه یا فایل رسانهٔ در حال استفاده تغییرناپذیر است؛ رسانهٔ تازه بسازید.")

    def save(self, *args, **kwargs):
        if self.pk:
            previous = type(self).objects.filter(pk=self.pk).first()
            if previous:
                used = Question.objects.filter(image=previous.image.name).exists() or QuestionOption.objects.filter(image=previous.image.name).exists()
                if used and (previous.code != self.code or previous.image.name != self.image.name):
                    raise ValidationError("شناسه یا فایل رسانهٔ در حال استفاده تغییرناپذیر است؛ رسانهٔ تازه بسازید.")
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.image and (Question.objects.filter(image=self.image.name).exists() or QuestionOption.objects.filter(image=self.image.name).exists()):
            raise ValidationError("این رسانه در نسخهٔ آزمون استفاده شده است و حذف نمی‌شود.")
        return super().delete(*args, **kwargs)


class Assessment(models.Model):
    code = models.SlugField("شناسهٔ پایدار آزمون", max_length=100, unique=True)
    title = models.CharField("عنوان فارسی", max_length=300)
    english_title = models.CharField("عنوان انگلیسی", max_length=300, blank=True)
    category = models.ForeignKey(AssessmentCategory, verbose_name="دسته", on_delete=models.PROTECT, null=True, blank=True, related_name="assessments")
    description = models.TextField("توضیحات", blank=True)
    short_description = models.CharField("توضیح کوتاه", max_length=500, blank=True)
    instructions = models.TextField("دستورالعمل اجرا", blank=True)
    public_cover = models.ImageField("تصویر عمومی فهرست", upload_to="public/assessment-covers/%Y/%m/", blank=True,
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_assessment_image])
    public_cover_alt = models.CharField("متن جایگزین تصویر عمومی", max_length=300, blank=True)
    featured = models.BooleanField("ویژه", default=False)
    published = models.BooleanField("انتشار در فهرست عمومی", default=False)
    catalog_visible = models.BooleanField("نمایش در کاتالوگ", default=True)
    display_order = models.PositiveIntegerField("ترتیب نمایش", default=0)
    estimated_duration_minutes = models.PositiveSmallIntegerField("زمان تقریبی (دقیقه)", null=True, blank=True,
        validators=[MinValueValidator(1), MaxValueValidator(1440)])
    is_development_fixture = models.BooleanField("دادهٔ مصنوعی پذیرش محلی", default=False, editable=False)
    target_population = models.CharField("جامعهٔ هدف (پس از بازبینی)", max_length=300, blank=True)
    scientific_metadata = models.JSONField("اطلاعات علمی تأییدشده", default=dict, blank=True)
    seo = models.JSONField("فرادادهٔ SEO", default=dict, blank=True)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        ordering = ("title",)
        verbose_name = "آزمون"
        verbose_name_plural = "آزمون‌ها"

    def __str__(self):
        return f"{self.title} ({self.code})"

    def clean(self):
        super().clean()
        if self.short_description and len(self.short_description.strip()) > 500:
            raise ValidationError({"short_description": "توضیح کوتاه حداکثر ۵۰۰ نویسه است."})
        if self.public_cover and not self.public_cover_alt.strip():
            raise ValidationError({"public_cover_alt": "برای تصویر عمومی آزمون متن جایگزین وارد کنید."})
        if self.pk and Assessment.objects.filter(pk=self.pk).exclude(code=self.code).exists() and self.versions.exists():
            raise ValidationError({"code": "شناسهٔ آزمون پس از ایجاد نسخه ثابت است؛ برای حفظ تاریخچه تغییرش ندهید."})

    def save(self, *args, **kwargs):
        if self.pk:
            previous = type(self).objects.filter(pk=self.pk).only("code").first()
            if previous and previous.code != self.code and self.versions.exists():
                raise ValidationError({"code": "شناسهٔ آزمون پس از ایجاد نسخه ثابت است؛ برای حفظ تاریخچه تغییرش ندهید."})
        return super().save(*args, **kwargs)

    @property
    def current_version(self):
        prefetched = getattr(self, "_published_versions", None)
        if prefetched is not None:
            return prefetched[0] if prefetched else None
        return self.versions.filter(status=AssessmentVersion.Status.PUBLISHED).order_by("-number").first()

    @property
    def question_count(self):
        version = self.current_version
        if not version:
            return None
        return getattr(version, "_question_count", None) if hasattr(version, "_question_count") else version.questions.count()


class AssessmentVersion(models.Model):
    class Status(models.TextChoices):
        DRAFT = "draft", "پیش‌نویس"
        PUBLISHED = "published", "منتشرشده"
        RETIRED = "retired", "بازنشسته"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    assessment = models.ForeignKey(Assessment, verbose_name="آزمون", on_delete=models.PROTECT, related_name="versions")
    number = models.PositiveIntegerField("شمارهٔ نسخه")
    status = models.CharField("وضعیت", max_length=12, choices=Status.choices, default=Status.DRAFT)
    source_sha256 = models.CharField("SHA-256 منبع", max_length=64, blank=True)
    source_filename = models.CharField("نام فایل منبع", max_length=255, blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assessment_versions")
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="reviewed_assessment_versions")
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)
    reviewed_at = models.DateTimeField("بازبینی", null=True, blank=True)
    published_at = models.DateTimeField("انتشار", null=True, blank=True)
    instructions = models.TextField("دستورالعمل نسخه", blank=True)
    cover = models.ImageField("تصویر روی جلد", upload_to="assessments/private/covers/%Y/%m/", blank=True,
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_assessment_image])
    cover_alt = models.CharField("متن جایگزین جلد", max_length=300, blank=True)
    is_clinically_executable = models.BooleanField("مجاز برای اجرای بالینی", default=False, editable=False)
    is_development_executable = models.BooleanField("مجاز برای اجرای مصنوعی در توسعه", default=False, editable=False)

    class Meta:
        ordering = ("assessment", "-number")
        constraints = [models.UniqueConstraint(fields=("assessment", "number"), name="uniq_assessment_version_number")]
        verbose_name = "نسخهٔ آزمون"
        verbose_name_plural = "نسخه‌های آزمون"

    def __str__(self):
        return f"{self.assessment.code} v{self.number} · {self.get_status_display()}"

    def clean(self):
        super().clean()
        if self.cover and not self.cover_alt.strip():
            raise ValidationError({"cover_alt": "برای تصویر روی جلد متن جایگزین وارد کنید."})

    def save(self, *args, **kwargs):
        if self.pk:
            previous = type(self).objects.filter(pk=self.pk).first()
            if previous and previous.status == self.Status.PUBLISHED:
                changed = [name for name in ("assessment_id", "number", "source_sha256", "source_filename", "instructions", "cover", "cover_alt") if getattr(previous, name) != getattr(self, name)]
                if changed:
                    raise ValidationError("نسخهٔ منتشرشده تغییرناپذیر است؛ نسخهٔ تازه بسازید.")
                if self.status not in {self.Status.PUBLISHED, self.Status.RETIRED}:
                    raise ValidationError("نسخهٔ منتشرشده را نمی‌توان به پیش‌نویس بازگرداند.")
        if self.status != self.Status.PUBLISHED:
            self.is_clinically_executable = False
            self.is_development_executable = False
        elif self.published_at is None:
            self.published_at = timezone.now()
        super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        if self.status == self.Status.PUBLISHED:
            raise ValidationError("نسخهٔ منتشرشده حذف نمی‌شود.")
        return super().delete(*args, **kwargs)


class Question(models.Model):
    class Type(models.TextChoices):
        SINGLE = "single_choice", "تک‌گزینه‌ای"
        MULTIPLE = "multiple_choice", "چندگزینه‌ای"
        IMAGE = "image_choice", "تصویری"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    version = models.ForeignKey(AssessmentVersion, verbose_name="نسخه", on_delete=models.PROTECT, related_name="questions")
    source_id = models.CharField("شناسهٔ مبدأ", max_length=200, blank=True)
    source_position = models.PositiveIntegerField("جایگاه مبدأ (از صفر)")
    order = models.PositiveIntegerField("ترتیب نمایش", default=0)
    type = models.CharField("نوع سؤال", max_length=24, choices=Type.choices)
    text = models.TextField("متن سؤال", blank=True)
    instructions = models.TextField("راهنمای سؤال", blank=True)
    image = models.ImageField("تصویر سؤال", upload_to="assessments/private/questions/%Y/%m/", blank=True,
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_assessment_image])
    image_alt = models.CharField("متن جایگزین سؤال", max_length=300, blank=True)
    required = models.BooleanField("پاسخ اجباری", default=False)
    administration_reviewed = models.BooleanField("اجرا و اجباری‌بودن بازبینی شده", default=False)
    selection_min = models.PositiveSmallIntegerField("حداقل انتخاب", null=True, blank=True)
    selection_max = models.PositiveSmallIntegerField("حداکثر انتخاب", null=True, blank=True)
    metadata = models.JSONField("فرادادهٔ تأییدنشده", default=dict, blank=True, editable=False)

    class Meta:
        ordering = ("order", "source_position")
        constraints = [
            models.UniqueConstraint(fields=("version", "source_position"), name="uniq_question_source_position"),
            models.UniqueConstraint(fields=("version", "source_id"), condition=~Q(source_id=""), name="uniq_question_source_id"),
        ]
        verbose_name = "سؤال"
        verbose_name_plural = "سؤال‌ها"

    def __str__(self):
        return f"{self.version} · {self.source_position + 1}"

    def clean(self):
        super().clean()
        if not (self.text or "").strip() and not self.image:
            raise ValidationError({"text": "متن یا تصویر سؤال لازم است."})
        if self.image and not self.image_alt.strip():
            raise ValidationError({"image_alt": "برای تصویر سؤال متن جایگزین وارد کنید."})
        if self.selection_min is not None and self.selection_max is not None and self.selection_min > self.selection_max:
            raise ValidationError({"selection_min": "حداقل انتخاب نباید از حداکثر بیشتر باشد."})
        if self.selection_min is not None and self.selection_max is not None and self.selection_max > 1_000:
            raise ValidationError({"selection_max": "حداکثر انتخاب از شمار مجاز گزینه‌ها بیشتر است."})
        if self.type in {self.Type.SINGLE, self.Type.IMAGE} and self.selection_max not in (None, 1):
            raise ValidationError({"selection_max": "در سؤال تک‌انتخابی حداکثر انتخاب یک است."})
        if self.type == self.Type.MULTIPLE and self.required and self.selection_min is not None and self.selection_min < 1:
            raise ValidationError({"selection_min": "برای سؤال اجباری، حداقل انتخاب باید دست‌کم یک باشد."})

    def _ensure_draft_mutable(self):
        if self.version_id and self.version.status != AssessmentVersion.Status.DRAFT:
            raise ValidationError("محتوای نسخهٔ منتشرشده یا بازنشسته تغییرناپذیر است.")

    def save(self, *args, **kwargs):
        self._ensure_draft_mutable()
        if not self.source_id:
            self.source_id = f"manual:{self.pk}"
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        self._ensure_draft_mutable()
        return super().delete(*args, **kwargs)


class QuestionOption(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    question = models.ForeignKey(Question, verbose_name="سؤال", on_delete=models.CASCADE, related_name="options")
    source_id = models.CharField("شناسهٔ مبدأ", max_length=200, blank=True)
    source_position = models.PositiveIntegerField("جایگاه مبدأ (از صفر)")
    order = models.PositiveIntegerField("ترتیب نمایش", default=0)
    label = models.TextField("متن گزینه", blank=True)
    image = models.ImageField("تصویر گزینه", upload_to="assessments/private/options/%Y/%m/", blank=True,
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_assessment_image])
    image_alt = models.CharField("متن جایگزین تصویر", max_length=300, blank=True)
    metadata = models.JSONField("فرادادهٔ تأییدنشده", default=dict, blank=True, editable=False)

    class Meta:
        ordering = ("order", "source_position")
        constraints = [
            models.UniqueConstraint(fields=("question", "source_position"), name="uniq_option_source_position"),
            models.UniqueConstraint(fields=("question", "source_id"), condition=~Q(source_id=""), name="uniq_option_source_id"),
        ]
        verbose_name = "گزینه"
        verbose_name_plural = "گزینه‌ها"

    def __str__(self):
        return f"{self.question} · {self.source_position + 1}"

    def clean(self):
        super().clean()
        if self.image and not self.image_alt.strip():
            raise ValidationError({"image_alt": "برای تصویر گزینه متن جایگزین وارد کنید."})
        if self.question_id and self.question.type == Question.Type.IMAGE and not self.image:
            raise ValidationError({"image": "برای گزینهٔ سؤال تصویری باید تصویر بارگذاری شود."})
        if self.question_id and self.question.type != Question.Type.IMAGE and not (self.label or "").strip():
            raise ValidationError({"label": "برای گزینهٔ متنی باید متن وارد شود."})

    def _ensure_draft_mutable(self):
        if self.question_id and self.question.version.status != AssessmentVersion.Status.DRAFT:
            raise ValidationError("گزینهٔ نسخهٔ منتشرشده یا بازنشسته تغییرناپذیر است.")

    def save(self, *args, **kwargs):
        self._ensure_draft_mutable()
        if not self.source_id:
            self.source_id = f"manual:{self.pk}"
        return super().save(*args, **kwargs)

    def delete(self, *args, **kwargs):
        self._ensure_draft_mutable()
        return super().delete(*args, **kwargs)


class ImportRecord(models.Model):
    class Status(models.TextChoices):
        COMPLETED = "completed", "واردشده به پیش‌نویس"
        FAILED = "failed", "ناموفق"

    sha256 = models.CharField("SHA-256", max_length=64, unique=True)
    filename = models.CharField("نام فایل", max_length=255)
    status = models.CharField("وضعیت", max_length=12, choices=Status.choices, default=Status.COMPLETED)
    assessment = models.ForeignKey(Assessment, on_delete=models.PROTECT, related_name="imports")
    version = models.ForeignKey(AssessmentVersion, on_delete=models.PROTECT, related_name="imports")
    actor = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="assessment_imports")
    report = models.JSONField("گزارش", default=dict)
    created_at = models.DateTimeField("زمان ورود", auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        verbose_name = "سابقهٔ ورود آزمون"
        verbose_name_plural = "سوابق ورود آزمون"

    def __str__(self):
        return f"{self.filename} · {self.created_at:%Y-%m-%d %H:%M}"
