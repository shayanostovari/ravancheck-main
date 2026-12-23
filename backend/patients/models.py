import uuid

from django.conf import settings
from django.db import models


class Patient(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    owner = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="patients")
    first_name = models.CharField("نام", max_length=100)
    last_name = models.CharField("نام خانوادگی", max_length=100)
    mobile = models.CharField("شماره همراه", max_length=11)
    demographics = models.JSONField("اطلاعات جمعیت‌شناختی اختیاری", default=dict, blank=True)
    created_at = models.DateTimeField("ثبت", auto_now_add=True)
    updated_at = models.DateTimeField("به‌روزرسانی", auto_now=True)

    class Meta:
        ordering = ("-created_at",)
        indexes = [models.Index(fields=("owner", "last_name", "first_name"), name="patient_owner_name_idx")]
        verbose_name = "پرونده"
        verbose_name_plural = "پرونده‌ها"

    def __str__(self):
        return f"{self.first_name} {self.last_name}"


def document_upload_path(instance, filename):
    # Never embed an untrusted client filename in the storage path.
    ext = filename.rsplit(".", 1)[-1].lower()[:8]
    return f"patients/private/{instance.patient.owner_id}/{instance.patient_id}/{uuid.uuid4().hex}.{ext}"


class PatientDocument(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    patient = models.ForeignKey(Patient, on_delete=models.PROTECT, related_name="documents")
    file = models.FileField("سند خصوصی", upload_to=document_upload_path)
    original_name = models.CharField("نام نمایشی", max_length=180)
    content_type = models.CharField("نوع فایل", max_length=80)
    size_bytes = models.PositiveIntegerField("اندازه",)
    uploaded_at = models.DateTimeField("بارگذاری", auto_now_add=True)

    class Meta:
        ordering = ("-uploaded_at",)
        verbose_name = "سند پرونده"
        verbose_name_plural = "اسناد پرونده"

    def __str__(self):
        return self.original_name
