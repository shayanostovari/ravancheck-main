import uuid

from django.conf import settings
from django.contrib.auth.base_user import BaseUserManager
from django.contrib.auth.models import AbstractUser
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from .normalization import normalize_iranian_mobile


class UserManager(BaseUserManager):
    use_in_migrations = True

    def _create_user(self, mobile, password, **extra_fields):
        try:
            mobile = normalize_iranian_mobile(mobile)
        except ValueError as exc:
            raise ValueError(str(exc)) from exc
        user = self.model(mobile=mobile, **extra_fields)
        user.set_password(password)
        user.save(using=self._db)
        return user

    def create_user(self, mobile, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", False)
        extra_fields.setdefault("is_superuser", False)
        return self._create_user(mobile, password, **extra_fields)

    def create_superuser(self, mobile, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", User.Role.PLATFORM_ADMIN)
        if not extra_fields["is_staff"] or not extra_fields["is_superuser"]:
            raise ValueError("Superuser must have is_staff=True and is_superuser=True.")
        return self._create_user(mobile, password, **extra_fields)


class User(AbstractUser):
    class Role(models.TextChoices):
        PSYCHOLOGIST = "psychologist", "روان‌شناس"
        CLINIC_MANAGER = "clinic_manager", "مدیر کلینیک"
        PLATFORM_ADMIN = "platform_admin", "مدیر سامانه"

    username = None
    mobile = models.CharField("شمارهٔ همراه", max_length=11, unique=True, db_index=True)
    role = models.CharField("نقش", max_length=24, choices=Role.choices, default=Role.PSYCHOLOGIST)
    license_number = models.CharField("شمارهٔ پروانه", max_length=100, blank=True)
    is_mobile_verified = models.BooleanField("همراه تأییدشده", default=False)
    photo = models.ImageField("تصویر پروفایل", upload_to="accounts/private/profiles/%Y/%m/", blank=True)
    branding_logo = models.ImageField("نشان اختصاصی روان‌شناس", upload_to="accounts/private/branding/%Y/%m/", blank=True)
    objects = UserManager()

    USERNAME_FIELD = "mobile"
    REQUIRED_FIELDS = []

    class Meta:
        verbose_name = "حساب کاربری"
        verbose_name_plural = "حساب‌های کاربری"

    def clean(self):
        super().clean()
        try:
            self.mobile = normalize_iranian_mobile(self.mobile)
        except ValueError as exc:
            raise ValidationError({"mobile": str(exc)}) from exc

    def save(self, *args, **kwargs):
        self.mobile = normalize_iranian_mobile(self.mobile)
        return super().save(*args, **kwargs)

    def __str__(self):
        return self.mobile


class OtpChallenge(models.Model):
    class Purpose(models.TextChoices):
        LOGIN = "login", "ورود"
        REGISTRATION = "registration", "ثبت‌نام"
        RECOVERY = "recovery", "بازیابی رمز"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    mobile = models.CharField("شمارهٔ همراه", max_length=11, db_index=True)
    purpose = models.CharField("کاربرد", max_length=20, choices=Purpose.choices)
    code_hash = models.CharField("هش کد", max_length=256)
    requested_at = models.DateTimeField("درخواست", default=timezone.now, db_index=True)
    expires_at = models.DateTimeField("انقضا", db_index=True)
    attempts = models.PositiveSmallIntegerField("تلاش ناموفق", default=0)
    consumed_at = models.DateTimeField("مصرف", null=True, blank=True)

    class Meta:
        indexes = [models.Index(fields=("mobile", "purpose", "requested_at"), name="otp_mobile_purpose_time_idx")]
        verbose_name = "درخواست کد یک‌بارمصرف"
        verbose_name_plural = "درخواست‌های کد یک‌بارمصرف"

    def __str__(self):
        return f"{self.mobile} · {self.get_purpose_display()} · {self.requested_at:%Y-%m-%d %H:%M}"


class OtpRequestWindow(models.Model):
    """Atomic OTP quota across auth purposes, keyed by secret HMAC, never raw mobile."""

    rate_key = models.CharField("هش محدودیت درخواست", max_length=64)
    window_started_at = models.DateTimeField("آغاز بازه")
    last_requested_at = models.DateTimeField("آخرین درخواست")
    request_count = models.PositiveSmallIntegerField("تعداد درخواست", default=1)

    class Meta:
        constraints = [models.UniqueConstraint(fields=("rate_key",), name="uniq_otp_request_window_key")]
        indexes = [models.Index(fields=("last_requested_at",), name="otp_window_last_req_idx")]
        verbose_name = "محدودیت درخواست کد یک‌بارمصرف"
        verbose_name_plural = "محدودیت‌های درخواست کد یک‌بارمصرف"

    def __str__(self):
        return f"پنجرهٔ درخواست · {self.last_requested_at:%Y-%m-%d %H:%M}"


class AuthContext(models.Model):
    class Purpose(models.TextChoices):
        REGISTRATION = "registration", "تکمیل ثبت‌نام"
        RECOVERY = "recovery", "تغییر رمز بازیابی"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    token_hash = models.CharField("هش زمینه", max_length=64, unique=True)
    mobile = models.CharField("شمارهٔ همراه تأییدشده", max_length=11, db_index=True)
    purpose = models.CharField("کاربرد", max_length=20, choices=Purpose.choices)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)
    expires_at = models.DateTimeField("انقضا", db_index=True)
    consumed_at = models.DateTimeField("مصرف", null=True, blank=True)
    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, null=True, blank=True, related_name="auth_contexts")

    class Meta:
        verbose_name = "زمینهٔ تأیید هویت"
        verbose_name_plural = "زمینه‌های تأیید هویت"

    def __str__(self):
        return f"{self.get_purpose_display()} · {self.mobile}"
