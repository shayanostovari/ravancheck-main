import uuid

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.utils import timezone

from assessments.models import AssessmentVersion, version_is_assignable


class Assignment(models.Model):
    class State(models.TextChoices):
        REVOKED = "revoked", "باطل‌شده"
        COMPLETED = "completed", "تکمیل‌شده"
        EXPIRED = "expired", "منقضی"
        PENDING = "pending", "در انتظار"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="assessment_assignments")
    patient = models.ForeignKey("patients.Patient", on_delete=models.PROTECT, related_name="assignments")
    version = models.ForeignKey(AssessmentVersion, on_delete=models.PROTECT, related_name="assignments")
    token_hash = models.CharField("هش پیوند محرمانه", max_length=64, unique=True, editable=False)
    expires_at = models.DateTimeField("انقضا")
    revoked_at = models.DateTimeField("ابطال", null=True, blank=True)
    completed_at = models.DateTimeField("تکمیل", null=True, blank=True)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=("owner", "-created_at"), name="assignment_owner_date_idx")]
        verbose_name = "ارجاع آزمون"
        verbose_name_plural = "ارجاع‌های آزمون"

    def clean(self):
        if self.owner_id and self.patient_id and self.patient.owner_id != self.owner_id:
            raise ValidationError({"patient": "پرونده باید متعلق به روان‌شناس ارجاع‌دهنده باشد."})
        if self.version_id and (self.version.status != AssessmentVersion.Status.PUBLISHED or not version_is_assignable(self.version)):
            raise ValidationError({"version": "این نسخه برای اجرا مجاز نیست."})

    @property
    def state(self):
        if self.revoked_at:
            return self.State.REVOKED
        if self.completed_at:
            return self.State.COMPLETED
        if self.expires_at <= timezone.now():
            return self.State.EXPIRED
        return self.State.PENDING

    def __str__(self):
        return f"{self.patient} · {self.version}"


class AssignmentSubmission(models.Model):
    assignment = models.OneToOneField(Assignment, on_delete=models.PROTECT, related_name="submission")
    version = models.ForeignKey(AssessmentVersion, on_delete=models.PROTECT, related_name="submissions")
    responses = models.JSONField("پاسخ‌های ساختاریافته؛ بدون تحلیل")
    submitted_at = models.DateTimeField("زمان ارسال", auto_now_add=True)

    class Meta:
        verbose_name = "پاسخ نهایی ارزیابی"
        verbose_name_plural = "پاسخ‌های نهایی ارزیابی"

    def clean(self):
        if self.assignment_id and self.version_id and self.assignment.version_id != self.version_id:
            raise ValidationError("نسخهٔ پاسخ باید با نسخهٔ ارجاع یکسان باشد.")

    def __str__(self):
        return f"پاسخ {self.assignment_id}"


class TokenAccessWindow(models.Model):
    class Endpoint(models.TextChoices):
        OPEN = "open", "نمایش آزمون"
        STATUS = "status", "وضعیت ارجاع"
        SUBMIT = "submit", "ثبت پاسخ"
        MEDIA = "media", "رسانهٔ آزمون"

    assignment = models.ForeignKey(Assignment, on_delete=models.CASCADE, related_name="token_access_windows")
    endpoint = models.CharField(max_length=8, choices=Endpoint.choices)
    window_started_at = models.DateTimeField()
    request_count = models.PositiveSmallIntegerField(default=0)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=("assignment", "endpoint"), name="uniq_assignment_token_rate_endpoint"),
        ]
        indexes = [models.Index(fields=("updated_at",), name="token_rate_updated_idx")]
        verbose_name = "محدودیت درخواست پیوند آزمون"
        verbose_name_plural = "محدودیت‌های درخواست پیوند آزمون"

    def __str__(self):
        return f"{self.assignment_id} · {self.endpoint} · {self.request_count}"
