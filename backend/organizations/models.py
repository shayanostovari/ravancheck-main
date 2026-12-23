import calendar
import uuid
from datetime import date

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models, transaction
from django.utils import timezone


def add_calendar_months(value: date, months: int) -> date:
    month0 = value.month - 1 + months
    year = value.year + month0 // 12
    month = month0 % 12 + 1
    return date(year, month, min(value.day, calendar.monthrange(year, month)[1]))


class SubscriptionPlan(models.Model):
    class Kind(models.TextChoices):
        INDIVIDUAL = "individual", "فردی"
        CLINIC = "clinic", "کلینیک"

    code = models.SlugField("شناسه", max_length=80, unique=True)
    name = models.CharField("نام", max_length=160)
    kind = models.CharField("نوع", max_length=12, choices=Kind.choices)
    duration_months = models.PositiveSmallIntegerField("مدت (ماه)")
    duration_label = models.CharField("برچسب مدت", max_length=80, blank=True)
    amount = models.PositiveBigIntegerField("مبلغ صحیح", null=True, blank=True)
    currency = models.CharField("واحد پول", max_length=3, choices=(("IRT", "تومان"), ("IRR", "ریال")), default="IRT")
    original_amount = models.PositiveBigIntegerField("مبلغ پیشین", null=True, blank=True)
    promotional_label = models.CharField("برچسب تخفیف", max_length=100, blank=True)
    description = models.TextField("توضیحات", blank=True)
    features = models.JSONField("ویژگی‌های مصوب", default=list, blank=True)
    capabilities = models.JSONField("مجوزهای صریح", default=dict, blank=True)
    visible = models.BooleanField("نمایش عمومی", default=False)
    available = models.BooleanField("قابل خرید/فعال‌سازی", default=False)
    recommended = models.BooleanField("پیشنهادی", default=False)
    discount_eligible = models.BooleanField("پذیرای کد تخفیف", default=False)
    order = models.PositiveIntegerField("ترتیب", default=0)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        ordering = ("order", "duration_months", "pk")
        verbose_name = "طرح اشتراک"
        verbose_name_plural = "طرح‌های اشتراک"

    def clean(self):
        if self.duration_months < 1:
            raise ValidationError({"duration_months": "مدت اشتراک باید حداقل یک ماه باشد."})
        if self.original_amount is not None and self.amount is not None and self.original_amount < self.amount:
            raise ValidationError({"original_amount": "مبلغ پیشین نباید از مبلغ فعلی کمتر باشد."})
        if not isinstance(self.features, list) or not all(isinstance(item, str) for item in self.features):
            raise ValidationError({"features": "ویژگی‌ها باید فهرست متن باشند."})
        allowed = {"can_create_assignment", "can_register_patient", "can_edit_patient", "can_upload_documents", "can_view_results", "can_download_pdf", "can_compare_results", "can_access_support"}
        if not isinstance(self.capabilities, dict) or set(self.capabilities) - allowed or any(not isinstance(value, bool) for value in self.capabilities.values()):
            raise ValidationError({"capabilities": "مجوزهای طرح باید از فهرست مجاز و با مقدار بولی باشند."})

    def __str__(self):
        return f"{self.name} · {self.get_kind_display()}"


class Clinic(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField("نام کلینیک", max_length=180)
    code = models.SlugField("شناسه", max_length=100, unique=True)
    manager = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="managed_clinic", null=True, blank=True)
    psychologist_capacity = models.PositiveSmallIntegerField("ظرفیت روان‌شناس", default=4)
    logo = models.ImageField("لوگوی خصوصی کلینیک", upload_to="clinics/private/branding/", blank=True)
    active = models.BooleanField("فعال", default=True)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)

    class Meta:
        verbose_name = "کلینیک"
        verbose_name_plural = "کلینیک‌ها"

    def clean(self):
        if self.manager_id and self.manager.role != "clinic_manager":
            raise ValidationError({"manager": "حساب مدیر کلینیک باید نقش مدیر داشته باشد."})
        if self.psychologist_capacity < 1:
            raise ValidationError({"psychologist_capacity": "ظرفیت باید حداقل یک باشد."})

    def __str__(self):
        return self.name


class ClinicMembership(models.Model):
    clinic = models.ForeignKey(Clinic, on_delete=models.PROTECT, related_name="memberships")
    psychologist = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="clinic_memberships")
    joined_at = models.DateTimeField("عضویت از", default=timezone.now)
    active = models.BooleanField("فعال", default=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=("clinic", "psychologist"), name="uniq_clinic_psychologist")]
        ordering = ("joined_at", "pk")
        verbose_name = "عضویت کلینیک"
        verbose_name_plural = "عضویت‌های کلینیک"

    def clean(self):
        if self.psychologist_id and self.psychologist.role != "psychologist":
            raise ValidationError({"psychologist": "عضو کلینیک باید حساب روان‌شناس باشد."})
        if self.clinic_id and self.psychologist_id and self.clinic.manager_id == self.psychologist_id:
            raise ValidationError({"psychologist": "مدیر کلینیک یک نقش جداگانه دارد و عضو روان‌شناس نیست."})
        if self.active and self.clinic_id:
            active = ClinicMembership.objects.filter(clinic_id=self.clinic_id, active=True).exclude(pk=self.pk)
            if active.count() >= self.clinic.psychologist_capacity:
                raise ValidationError({"clinic": "ظرفیت روان‌شناس‌های این کلینیک تکمیل است."})

    def save(self, *args, **kwargs):
        with transaction.atomic():
            if self.active and self.clinic_id:
                Clinic.objects.select_for_update().get(pk=self.clinic_id)
            self.full_clean()
            return super().save(*args, **kwargs)

    def __str__(self):
        return f"{self.psychologist} · {self.clinic}"


class Subscription(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "در انتظار"
        ACTIVE = "active", "فعال"
        EXPIRED = "expired", "منقضی"
        CANCELLED = "cancelled", "لغوشده"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="subscriptions")
    clinic = models.ForeignKey(Clinic, on_delete=models.PROTECT, null=True, blank=True, related_name="subscriptions")
    plan = models.ForeignKey(SubscriptionPlan, on_delete=models.PROTECT, related_name="subscriptions")
    plan_name_snapshot = models.CharField("نام طرح خریداری‌شده", max_length=160)
    duration_months_snapshot = models.PositiveSmallIntegerField("مدت خریداری‌شده")
    amount_snapshot = models.PositiveBigIntegerField("مبلغ خریداری‌شده", null=True, blank=True)
    currency_snapshot = models.CharField("واحد پول", max_length=3, choices=(("IRT", "تومان"), ("IRR", "ریال")))
    features_snapshot = models.JSONField("ویژگی‌های خریداری‌شده", default=list, blank=True)
    capabilities_snapshot = models.JSONField("مجوزهای خریداری‌شده", default=dict, blank=True)
    starts_at = models.DateTimeField("شروع", null=True, blank=True)
    ends_at = models.DateTimeField("پایان", null=True, blank=True)
    status = models.CharField("وضعیت", max_length=12, choices=Status.choices, default=Status.PENDING)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_subscriptions")
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        constraints = [models.CheckConstraint(condition=(models.Q(owner__isnull=False, clinic__isnull=True) | models.Q(owner__isnull=True, clinic__isnull=False)), name="subscription_exactly_one_target")]
        verbose_name = "اشتراک"
        verbose_name_plural = "اشتراک‌ها"

    def clean(self):
        if bool(self.owner_id) == bool(self.clinic_id):
            raise ValidationError("اشتراک باید دقیقاً به یک حساب یا یک کلینیک تعلق داشته باشد.")
        if self.owner_id and self.plan_id and self.plan.kind != SubscriptionPlan.Kind.INDIVIDUAL:
            raise ValidationError({"plan": "حساب فردی فقط طرح فردی دریافت می‌کند."})
        if self.clinic_id and self.plan_id and self.plan.kind != SubscriptionPlan.Kind.CLINIC:
            raise ValidationError({"plan": "کلینیک فقط طرح کلینیکی دریافت می‌کند."})
        if self.status == self.Status.ACTIVE and (not self.starts_at or not self.ends_at or self.ends_at <= self.starts_at):
            raise ValidationError("اشتراک فعال باید بازه زمانی معتبر داشته باشد.")

    def save(self, *args, **kwargs):
        if self._state.adding and self.plan_id:
            self.plan_name_snapshot = self.plan.name
            self.duration_months_snapshot = self.plan.duration_months
            self.amount_snapshot = self.plan.amount
            self.currency_snapshot = self.plan.currency
            self.features_snapshot = self.plan.features
            self.capabilities_snapshot = self.plan.capabilities
        self.full_clean()
        return super().save(*args, **kwargs)

    @property
    def is_current(self):
        now = timezone.now()
        return self.status == self.Status.ACTIVE and bool(self.starts_at and self.ends_at and self.starts_at <= now < self.ends_at)

    def __str__(self):
        return f"{self.plan_name_snapshot} · {self.owner or self.clinic}"


class PaymentTransaction(models.Model):
    class Status(models.TextChoices):
        PENDING = "pending", "در انتظار"
        VERIFIED = "verified", "تأییدشده"
        FAILED = "failed", "ناموفق"
        CANCELLED = "cancelled", "لغوشده"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="payment_transactions")
    plan = models.ForeignKey(SubscriptionPlan, on_delete=models.PROTECT, related_name="transactions")
    subscription = models.ForeignKey(Subscription, on_delete=models.PROTECT, null=True, blank=True, related_name="transactions")
    discount_code = models.ForeignKey("DiscountCode", on_delete=models.PROTECT, null=True, blank=True, related_name="transactions")
    amount = models.PositiveBigIntegerField("مبلغ صحیح")
    base_amount = models.PositiveBigIntegerField("مبلغ پایه", null=True, blank=True)
    discount_amount = models.PositiveBigIntegerField("مبلغ تخفیف", null=True, blank=True)
    discount_code_snapshot = models.CharField("کد تخفیف سفارش", max_length=40, blank=True)
    currency = models.CharField("واحد پول", max_length=3, choices=(("IRT", "تومان"), ("IRR", "ریال")))
    status = models.CharField("وضعیت", max_length=12, choices=Status.choices, default=Status.PENDING)
    provider = models.CharField("ارائه‌دهنده", max_length=40, default="unconfigured")
    provider_reference = models.CharField("شناسه بیرونی", max_length=180, blank=True)
    quote_fingerprint = models.CharField("اثر انگشت پیش‌فاکتور", max_length=64, blank=True, default="")
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)
    verified_at = models.DateTimeField("تأیید", null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=("provider", "provider_reference"), condition=~models.Q(provider_reference=""), name="uniq_payment_provider_reference"),
            models.UniqueConstraint(fields=("owner", "quote_fingerprint"), condition=~models.Q(quote_fingerprint=""), name="uniq_payment_owner_quote"),
        ]
        ordering = ("-created_at",)
        verbose_name = "تراکنش فردی"
        verbose_name_plural = "تراکنش‌های فردی"

    def clean(self):
        if self.plan_id and self.plan.kind != SubscriptionPlan.Kind.INDIVIDUAL:
            raise ValidationError({"plan": "پرداخت کلینیکی خارج از دامنه است."})

    def __str__(self):
        return f"{self.amount} {self.currency} · {self.status}"


class DiscountCode(models.Model):
    class Kind(models.TextChoices):
        PERCENT = "percent", "درصدی"
        FIXED = "fixed", "مبلغ ثابت"

    code = models.CharField("کد", max_length=40, unique=True)
    kind = models.CharField("نوع تخفیف", max_length=8, choices=Kind.choices)
    value = models.PositiveBigIntegerField("درصد یا مبلغ صحیح")
    currency = models.CharField("واحد مبلغ ثابت", max_length=3, choices=(("IRT", "تومان"), ("IRR", "ریال")), default="IRT")
    active = models.BooleanField("فعال", default=False)
    valid_from = models.DateTimeField("شروع اعتبار", null=True, blank=True)
    valid_until = models.DateTimeField("پایان اعتبار", null=True, blank=True)
    eligible_plans = models.ManyToManyField(SubscriptionPlan, verbose_name="طرح‌های فردی مجاز", blank=True,
        limit_choices_to={"kind": SubscriptionPlan.Kind.INDIVIDUAL}, related_name="discount_codes")
    max_uses = models.PositiveIntegerField("حداکثر استفاده", null=True, blank=True)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)

    class Meta:
        ordering = ("code",)
        verbose_name = "کد تخفیف"
        verbose_name_plural = "کدهای تخفیف"

    def clean(self):
        self.code = self.code.strip().upper()
        if self.kind == self.Kind.PERCENT and not 1 <= self.value <= 100:
            raise ValidationError({"value": "درصد تخفیف باید بین ۱ تا ۱۰۰ باشد."})
        if self.valid_from and self.valid_until and self.valid_until <= self.valid_from:
            raise ValidationError({"valid_until": "پایان اعتبار باید پس از شروع باشد."})
        if self.kind == self.Kind.FIXED and self.value < 1:
            raise ValidationError({"value": "مبلغ تخفیف باید مثبت باشد."})

    def save(self, *args, **kwargs):
        self.code = self.code.strip().upper()
        self.full_clean()
        return super().save(*args, **kwargs)

    def __str__(self):
        return self.code


class DiscountRedemption(models.Model):
    discount = models.ForeignKey(DiscountCode, on_delete=models.PROTECT, related_name="redemptions")
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="discount_redemptions")
    transaction = models.OneToOneField(PaymentTransaction, on_delete=models.PROTECT, related_name="discount_redemption")
    created_at = models.DateTimeField("ثبت استفاده", auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=("discount", "owner"), name="uniq_discount_owner_redemption")]
        verbose_name = "استفاده از کد تخفیف"
        verbose_name_plural = "استفاده از کدهای تخفیف"
