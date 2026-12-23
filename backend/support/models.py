import uuid

from django.conf import settings
from django.db import models
from django.utils import timezone


class SupportCategory(models.Model):
    title = models.CharField("عنوان", max_length=120)
    description = models.TextField("توضیحات", blank=True)
    order = models.PositiveIntegerField("ترتیب", default=0)
    visible = models.BooleanField("نمایش", default=True)
    available = models.BooleanField("فعال", default=True)

    class Meta:
        ordering = ("order", "title")
        verbose_name = "دسته پشتیبانی"
        verbose_name_plural = "دسته‌های پشتیبانی"

    def __str__(self):
        return self.title


class SupportTicket(models.Model):
    class Status(models.TextChoices):
        OPEN = "open", "باز"
        AWAITING_SUPPORT = "awaitingSupport", "در انتظار پشتیبانی"
        AWAITING_USER = "awaitingUser", "در انتظار کاربر"
        CLOSED = "closed", "بسته"

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="support_tickets")
    category = models.ForeignKey(SupportCategory, on_delete=models.PROTECT, related_name="tickets")
    subject = models.CharField("موضوع", max_length=180)
    status = models.CharField("وضعیت", max_length=20, choices=Status.choices, default=Status.OPEN)
    created_at = models.DateTimeField("ایجاد", auto_now_add=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)
    last_reply_at = models.DateTimeField("آخرین پاسخ", null=True, blank=True)
    closed_at = models.DateTimeField("زمان بستن", null=True, blank=True)

    class Meta:
        ordering = ("-updated_at",)
        verbose_name = "درخواست پشتیبانی"
        verbose_name_plural = "درخواست‌های پشتیبانی"

    @property
    def reference(self):
        return "RC-" + self.pk.hex[:8].upper()

    def __str__(self):
        return f"{self.reference} · {self.subject}"


class SupportMessage(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    ticket = models.ForeignKey(SupportTicket, on_delete=models.PROTECT, related_name="messages")
    author = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="support_messages")
    body = models.TextField("متن")
    sent_at = models.DateTimeField("ارسال", auto_now_add=True)

    class Meta:
        ordering = ("sent_at", "pk")
        verbose_name = "پیام پشتیبانی"
        verbose_name_plural = "پیام‌های پشتیبانی"

    def __str__(self):
        return f"{self.ticket.reference} · {self.sent_at:%Y-%m-%d %H:%M}"


def support_attachment_path(instance, filename):
    ext = filename.rsplit(".", 1)[-1].lower()[:8]
    return f"support/private/{instance.message.ticket.owner_id}/{instance.message.ticket_id}/{uuid.uuid4().hex}.{ext}"


class SupportAttachment(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    message = models.ForeignKey(SupportMessage, on_delete=models.PROTECT, related_name="attachments")
    file = models.FileField("ضمیمه خصوصی", upload_to=support_attachment_path)
    original_name = models.CharField("نام", max_length=180)
    content_type = models.CharField("نوع", max_length=80)
    size_bytes = models.PositiveIntegerField("اندازه")
    created_at = models.DateTimeField("بارگذاری", default=timezone.now)

    class Meta:
        ordering = ("created_at",)
        verbose_name = "پیوست پشتیبانی"
        verbose_name_plural = "پیوست‌های پشتیبانی"

    def __str__(self):
        return self.original_name
