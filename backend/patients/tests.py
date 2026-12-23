import json
import hashlib
import tempfile
from datetime import timedelta

from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TransactionTestCase, override_settings
from django.utils import timezone
from django.urls import reverse

from accounts.models import User
from assessments.models import Assessment, AssessmentCategory, AssessmentVersion
from assignments.models import Assignment
from organizations.models import Subscription, SubscriptionPlan
from .models import Patient, PatientDocument


class PatientApiTests(TransactionTestCase):
    def setUp(self):
        self.owner = User.objects.create_user("09120000001", "A-strong-password!99")
        self.other = User.objects.create_user("09120000002", "A-strong-password!99")
        plan = SubscriptionPlan.objects.create(code="patient-test", name="طرح آزمون", kind="individual", duration_months=3,
            capabilities={"can_register_patient": True, "can_edit_patient": True, "can_upload_documents": True})
        starts = timezone.now()
        Subscription.objects.create(owner=self.owner, plan=plan, status=Subscription.Status.ACTIVE, starts_at=starts, ends_at=starts + timedelta(days=100))
        self.client.force_login(self.owner)

    def payload(self, **overrides):
        return {"firstName": "آزمایشی", "lastName": "نمونه", "mobile": "۰۹۱۲-۰۰۰-۰۰۰۳", "demographics": {}, **overrides}

    @override_settings(CSRF_TRUSTED_ORIGINS=["http://127.0.0.1:8080"], ALLOWED_HOSTS=["127.0.0.1", "testserver"])
    def test_csrf_accepts_configured_vite_origin_and_rejects_untrusted_origin(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.owner)
        client.defaults["HTTP_HOST"] = "127.0.0.1:8000"
        client.get("/api/v1/auth/context/")
        token = client.cookies["csrftoken"].value
        data = json.dumps(self.payload())
        rejected = client.post(reverse("patient-create"), data=data, content_type="application/json",
            HTTP_ORIGIN="http://127.0.0.1:5173", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(rejected.status_code, 403)
        accepted = client.post(reverse("patient-create"), data=data, content_type="application/json",
            HTTP_ORIGIN="http://127.0.0.1:8080", HTTP_X_CSRFTOKEN=token)
        self.assertEqual(accepted.status_code, 201, accepted.content)

    def test_create_and_update_are_owner_scoped(self):
        response = self.client.post(reverse("patient-create"), data=json.dumps(self.payload()), content_type="application/json")
        self.assertEqual(response.status_code, 201)
        patient_id = response.json()["id"]
        self.assertEqual(response.json()["mobile"], "09120000003")
        self.assertEqual(Patient.objects.get(pk=patient_id).owner, self.owner)
        updated = self.client.patch(reverse("patient-update", args=[patient_id]), data=json.dumps(self.payload(firstName="جدید")), content_type="application/json")
        self.assertEqual(updated.status_code, 200)
        self.assertEqual(updated.json()["firstName"], "جدید")
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(reverse("patient-detail", args=[patient_id])).status_code, 404)
        self.assertEqual(self.client.patch(reverse("patient-update", args=[patient_id]), data=json.dumps(self.payload()), content_type="application/json").status_code, 404)

    def test_patient_list_and_detail_include_owned_assignment_history_counts(self):
        patient = Patient.objects.create(owner=self.owner, first_name="سوابق", last_name="مصنوعی", mobile="09120000003")
        category = AssessmentCategory.objects.create(code="patient-history", name="آزمون تاریخچه")
        assessment = Assessment.objects.create(code="patient-history", title="ارزیابی آزمایشی", category=category)
        version = AssessmentVersion.objects.create(assessment=assessment, number=1)
        now = timezone.now()
        token = hashlib.sha256(b"synthetic-patient-history").hexdigest()
        completed = Assignment.objects.create(owner=self.owner, patient=patient, version=version,
            token_hash=token, expires_at=now + timedelta(hours=1))
        completed.completed_at = now
        completed.save(update_fields=("completed_at",))
        Assignment.objects.create(owner=self.owner, patient=patient, version=version,
            token_hash=hashlib.sha256(b"synthetic-patient-history-pending").hexdigest(), expires_at=now + timedelta(hours=1))

        row = self.client.get(reverse("patient-list")).json()["items"][0]
        detail = self.client.get(reverse("patient-detail", args=[patient.pk])).json()
        for result in (row, detail):
            self.assertEqual(result["assessmentCount"], 2)
            self.assertEqual(result["completedCount"], 1)
            self.assertEqual(result["lastActivityAt"], now.isoformat())

    def test_patient_mobile_is_not_unique_across_records_or_owners(self):
        one = Patient.objects.create(owner=self.owner, first_name="یک", last_name="الف", mobile="09120000003")
        two = Patient.objects.create(owner=self.other, first_name="دو", last_name="ب", mobile="09120000003")
        self.assertNotEqual(one.pk, two.pk)

    def test_clinic_manager_is_denied_and_demographic_schema_defaults_to_none(self):
        manager = User.objects.create_user("09120000004", "A-strong-password!99", role=User.Role.CLINIC_MANAGER)
        self.client.force_login(manager)
        self.assertEqual(self.client.get(reverse("patient-list")).status_code, 403)
        self.assertEqual(self.client.post(reverse("patient-create"), data=json.dumps(self.payload()), content_type="application/json").status_code, 403)
        self.client.force_login(self.owner)
        self.assertEqual(self.client.post(reverse("patient-create"), data=json.dumps(self.payload(demographics={"gender": "x"})), content_type="application/json").status_code, 400)

    def test_private_document_download_is_owner_only_and_not_cacheable(self):
        patient = Patient.objects.create(owner=self.owner, first_name="سند", last_name="آزمایش", mobile="09120000003")
        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            document = PatientDocument.objects.create(
                patient=patient,
                file=SimpleUploadedFile("report.pdf", b"%PDF-1.4 synthetic", content_type="application/pdf"),
                original_name="report.pdf", content_type="application/pdf", size_bytes=18,
            )
            response = self.client.get(reverse("patient-document-download", args=[document.pk]))
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response["Cache-Control"], "private, no-store, no-cache, must-revalidate")
            self.assertEqual(response["X-Content-Type-Options"], "nosniff")
            response.close()
            self.client.force_login(self.other)
            self.assertEqual(self.client.get(reverse("patient-documents", args=[patient.pk])).status_code, 404)
            self.assertEqual(self.client.get(reverse("patient-document-download", args=[document.pk])).status_code, 404)

