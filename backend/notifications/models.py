from django.conf import settings
from django.db import models


class NotificationOutbox(models.Model):
    class Kind(models.TextChoices):
        ASSIGNMENT_COMPLETED = "assignment_completed", "تکمیل ارزیابی"

    class Channel(models.TextChoices):
        SMS = "sms", "پیامک"

    class Status(models.TextChoices):
        QUEUED = "queued", "در صف"
        FAILED = "failed", "ناموفق"
        SENT = "sent", "ارسال‌شده"

    assignment = models.ForeignKey(
        "assignments.Assignment",
        verbose_name="ارجاع",
        on_delete=models.PROTECT,
        related_name="notifications",
    )
    recipient = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        verbose_name="روان‌شناس مسئول",
        on_delete=models.PROTECT,
        related_name="notification_outbox",
    )
    kind = models.CharField("نوع پیام", max_length=40, choices=Kind.choices)
    channel = models.CharField("روش ارسال", max_length=12, choices=Channel.choices, default=Channel.SMS)
    status = models.CharField("وضعیت", max_length=12, choices=Status.choices, default=Status.QUEUED)
    payload = models.JSONField("دادهٔ محدود پیام", default=dict)
    attempts = models.PositiveSmallIntegerField("تلاش‌ها", default=0)
    available_at = models.DateTimeField("زمان مجاز برای تلاش مجدد", null=True, blank=True)
    sent_at = models.DateTimeField("زمان ارسال", null=True, blank=True)
    last_error_code = models.CharField("کد خطای پاک‌سازی‌شده", max_length=60, blank=True)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        ordering = ("created_at",)
        constraints = [
            models.UniqueConstraint(fields=("assignment", "kind", "channel"), name="uniq_assignment_notice_kind_channel"),
        ]
        indexes = [models.Index(fields=("status", "available_at"), name="notice_status_available_idx")]
        verbose_name = "پیام خروجی"
        verbose_name_plural = "صف پیام‌های خروجی"

    def __str__(self):
        return f"{self.get_kind_display()} · {self.assignment_id} · {self.get_status_display()}"
