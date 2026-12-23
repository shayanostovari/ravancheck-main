import hashlib
import json
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from io import BytesIO, StringIO
from tempfile import TemporaryDirectory
from threading import Barrier
from urllib.parse import urlparse

from django.core.files.base import ContentFile
from django.core.management import call_command
from django.db import close_old_connections, connections, transaction
from django.test import TestCase, TransactionTestCase, override_settings, skipUnlessDBFeature
from django.urls import reverse
from django.utils import timezone
from PIL import Image

from accounts.models import User
from assessments.models import Assessment, AssessmentCategory, AssessmentVersion, Question, QuestionOption
from organizations.models import Subscription, SubscriptionPlan
from patients.models import Patient
from notifications.models import NotificationOutbox

from .models import Assignment, AssignmentSubmission, TokenAccessWindow


class AssignmentRunnerTests(TransactionTestCase):
    def setUp(self):
        self.owner = User.objects.create_user("09120000301", "A-strong-password!99")
        self.other = User.objects.create_user("09120000302", "A-strong-password!99")
        self.patient = Patient.objects.create(owner=self.owner, first_name="مراجع", last_name="آزمایشی", mobile="09120000303")
        self.category = AssessmentCategory.objects.create(code="safe-test", name="آزمون آزمایشی")
        self.assessment = Assessment.objects.create(code="safe-test-form", title="فرم آزمایشی", category=self.category, published=True)
        self.version = AssessmentVersion.objects.create(assessment=self.assessment, number=1)
        self.question = Question.objects.create(version=self.version, source_position=0, order=0,
            type=Question.Type.SINGLE, text="پرسش آزمایشی", required=True, administration_reviewed=True)
        self.option = QuestionOption.objects.create(question=self.question, source_position=0, order=0, label="گزینه")
        self.version.status = AssessmentVersion.Status.PUBLISHED
        self.version.save()
        self.plan = SubscriptionPlan.objects.create(code="assignment-test", name="طرح آزمایشی", kind="individual", duration_months=1,
            amount=1, capabilities={"can_create_assignment": True, "can_view_results": True})
        now = timezone.now()
        self.subscription = Subscription.objects.create(owner=self.owner, plan=self.plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timedelta(minutes=1), ends_at=now + timedelta(days=30))

    def _approve_synthetic_version(self):
        # Test-only synthetic fixture; real imports and Admin cannot set this flag.
        AssessmentVersion.objects.filter(pk=self.version.pk).update(is_clinically_executable=True)
        self.version.refresh_from_db()

    @override_settings(DEBUG=False, ALLOW_STAGING_SYNTHETIC_ASSESSMENT_EXECUTION=True, BLOCK_CLINICAL_ASSESSMENT_EXECUTION=True)
    def test_staging_allows_only_the_explicit_nonclinical_acceptance_fixture(self):
        from assessments.models import version_is_assignable

        fixture = Assessment.objects.create(
            code="synthetic-acceptance-staging-check", title="Synthetic staging fixture",
            is_development_fixture=True,
        )
        fixture_version = AssessmentVersion.objects.create(assessment=fixture, number=1, status=AssessmentVersion.Status.PUBLISHED)
        AssessmentVersion.objects.filter(pk=fixture_version.pk).update(is_development_executable=True)
        fixture_version.refresh_from_db()
        self.assertTrue(version_is_assignable(fixture_version))

        ordinary = Assessment.objects.create(code="staging-ordinary-check", title="Ordinary assessment")
        ordinary_version = AssessmentVersion.objects.create(assessment=ordinary, number=1, status=AssessmentVersion.Status.PUBLISHED)
        AssessmentVersion.objects.filter(pk=ordinary_version.pk).update(is_development_executable=True)
        ordinary_version.refresh_from_db()
        self.assertFalse(version_is_assignable(ordinary_version))

        AssessmentVersion.objects.filter(pk=ordinary_version.pk).update(is_clinically_executable=True)
        ordinary_version.refresh_from_db()
        self.assertFalse(version_is_assignable(ordinary_version))

    @override_settings(DEBUG=False, ALLOW_STAGING_SYNTHETIC_ASSESSMENT_EXECUTION=True, BLOCK_CLINICAL_ASSESSMENT_EXECUTION=True)
    def test_private_staging_acceptance_fixture_supports_synthetic_runner_roundtrip(self):
        output = StringIO()
        call_command("setup_staging_acceptance", psychologist_mobile="09128880051", stdout=output)
        owner = User.objects.get(mobile="09128880051")
        owner.set_password("A-private-staging-test-password!51")
        owner.save(update_fields=("password",))
        patient = Patient.objects.get(owner=owner)
        assessment = Assessment.objects.get(code="synthetic-acceptance-harmless")
        version = assessment.current_version
        self.assertTrue(version.is_development_executable)
        self.assertTrue(assessment.is_development_fixture)
        self.assertFalse(assessment.category.visible)

        self.client.force_login(owner)
        created = self.client.post("/api/v1/assignments/create/", json.dumps({
            "assessmentId": str(assessment.pk), "patientId": str(patient.pk),
        }), content_type="application/json")
        self.assertEqual(created.status_code, 201, created.content)
        token = urlparse(created.json()["url"]).path.rsplit("/", 1)[-1]
        opened = self.client.get(f"/api/v1/runner/{token}/")
        self.assertEqual(opened.status_code, 200)
        answers = [{"questionId": question["id"], "optionIds": [question["options"][0]["id"]]}
                   for question in opened.json()["assessment"]["questions"]]
        payload = {"versionId": str(version.pk), "answers": answers}
        self.client.logout()
        submitted = self.client.post(f"/api/v1/runner/{token}/submit/", json.dumps(payload), content_type="application/json")
        self.assertEqual(submitted.status_code, 200, submitted.content)
        duplicate = self.client.post(f"/api/v1/runner/{token}/submit/", json.dumps(payload), content_type="application/json")
        self.assertEqual(duplicate.status_code, 200)
        self.assertEqual(duplicate.json()["outcome"], "completed")
        self.assertEqual(AssignmentSubmission.objects.count(), 1)

    def _make_assignment(self, token="synthetic-test-token-123456789", *, version=None):
        return Assignment.objects.create(owner=self.owner, patient=self.patient, version=version or self.version,
            token_hash=hashlib.sha256(token.encode()).hexdigest(), expires_at=timezone.now() + timedelta(hours=24))

    @override_settings(DEBUG=True, ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION=True)
    def test_local_acceptance_command_is_idempotent_and_full_synthetic_runner_flow_persists_once(self):
        output = StringIO()
        call_command("setup_local_acceptance", psychologist_mobile="09128880001", stdout=output)
        call_command("setup_local_acceptance", psychologist_mobile="09128880001", stdout=StringIO())
        from accounts.models import User
        from assessments.models import version_is_assignable
        owner = User.objects.get(mobile="09128880001")
        assessment = Assessment.objects.get(code="synthetic-acceptance-harmless")
        version = assessment.current_version
        self.assertTrue(assessment.is_development_fixture)
        self.assertTrue(version.is_development_executable)
        self.assertTrue(version_is_assignable(version))
        self.assertEqual(version.questions.count(), 3)
        self.assertEqual(Assignment.objects.filter(owner=owner).count(), 0)
        patient = Patient.objects.get(owner=owner)
        self.client.force_login(owner)
        created = self.client.post("/api/v1/assignments/create/", json.dumps({
            "assessmentId": str(assessment.pk), "patientId": str(patient.pk),
        }), content_type="application/json")
        self.assertEqual(created.status_code, 201, created.content)
        token = urlparse(created.json()["url"]).path.rsplit("/", 1)[-1]
        opened = self.client.get(f"/api/v1/runner/{token}/")
        self.assertEqual(opened.status_code, 200)
        questions = opened.json()["assessment"]["questions"]
        answers = [{"questionId": question["id"], "optionIds": [question["options"][0]["id"]]} for question in questions]
        payload = {"versionId": str(version.pk), "answers": answers}
        self.client.logout()
        submitted = self.client.post(f"/api/v1/runner/{token}/submit/", json.dumps(payload), content_type="application/json")
        self.assertEqual(submitted.status_code, 200, submitted.content)
        self.assertEqual(submitted.json()["outcome"], "accepted")
        duplicate = self.client.post(f"/api/v1/runner/{token}/submit/", json.dumps(payload), content_type="application/json")
        self.assertEqual(duplicate.json()["outcome"], "completed")
        self.assertEqual(AssignmentSubmission.objects.filter(assignment_id=created.json()["id"]).count(), 1)
        self.assertIn("No imported assessment was changed", output.getvalue())

    @override_settings(DEBUG=False, ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION=True)
    def test_synthetic_execution_flag_cannot_enable_acceptance_assessment_outside_debug(self):
        version = self.version
        version.is_development_executable = True
        version.assessment.is_development_fixture = True
        self.assertFalse(__import__("assessments.models", fromlist=["version_is_assignable"]).version_is_assignable(version))
        from django.core.management import CommandError
        with self.assertRaises(CommandError):
            call_command("setup_local_acceptance", psychologist_mobile="09128880002", stdout=StringIO())
        from accounts.models import User
        self.assertFalse(User.objects.filter(mobile="09128880002").exists())

    @override_settings(DEBUG=True, ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION=True)
    def test_acceptance_command_refuses_to_repurpose_existing_account(self):
        from django.core.management import CommandError
        from accounts.models import User
        manager = User.objects.create_user("09128880003", password=None, role=User.Role.CLINIC_MANAGER,
            first_name="موجود", last_name="دست‌نخورده")
        with self.assertRaisesRegex(CommandError, "another role"):
            call_command("setup_local_acceptance", psychologist_mobile=manager.mobile, stdout=StringIO())
        manager.refresh_from_db()
        self.assertEqual((manager.role, manager.first_name), (User.Role.CLINIC_MANAGER, "موجود"))
        self.assertFalse(Patient.objects.filter(owner=manager).exists())
        psychologist = User.objects.create_user("09128880004", password=None, role=User.Role.PSYCHOLOGIST,
            first_name="حساب", last_name="موجود")
        with self.assertRaisesRegex(CommandError, "not marked"):
            call_command("setup_local_acceptance", psychologist_mobile=psychologist.mobile, stdout=StringIO())
        psychologist.refresh_from_db()
        self.assertEqual((psychologist.first_name, psychologist.last_name), ("حساب", "موجود"))
        self.assertFalse(Patient.objects.filter(owner=psychologist).exists())

    def test_completion_notice_rolls_back_with_submission_transaction(self):
        from notifications.services import queue_assignment_completed

        item = self._make_assignment()
        with self.assertRaisesRegex(RuntimeError, "rollback"):
            with transaction.atomic():
                queue_assignment_completed(item)
                raise RuntimeError("rollback")
        self.assertFalse(NotificationOutbox.objects.exists())

    def test_assignment_creation_fails_closed_for_imported_non_executable_version(self):
        self.client.force_login(self.owner)
        response = self.client.post(reverse("assignment-create"), json.dumps({
            "assessmentId": str(self.assessment.pk), "patientId": str(self.patient.pk),
        }), content_type="application/json")
        self.assertEqual(response.status_code, 403)
        self.assertFalse(Assignment.objects.exists())

    def test_synthetic_assignment_returns_one_time_token_but_never_stores_it(self):
        self._approve_synthetic_version()
        self.client.force_login(self.owner)
        response = self.client.post(reverse("assignment-create"), json.dumps({
            "assessmentId": str(self.assessment.pk), "patientId": str(self.patient.pk),
        }), content_type="application/json")
        self.assertEqual(response.status_code, 201, response.content)
        payload = response.json()
        self.assertTrue(payload["url"].startswith(("http://", "https://")))
        token = urlparse(payload["url"]).path.rsplit("/", 1)[-1]
        row = Assignment.objects.get(pk=payload["id"])
        self.assertEqual(row.token_hash, hashlib.sha256(token.encode()).hexdigest())
        self.assertNotIn(token, row.token_hash)
        self.assertLess(abs(row.expires_at - row.created_at - timedelta(hours=24)), timedelta(seconds=1))
        self.assertTrue(payload["capabilities"]["canCopy"])
        listed = self.client.get(reverse("assignment-list")).json()
        self.assertIsNone(listed["items"][0]["url"])
        self.assertFalse(listed["items"][0]["capabilities"]["canCopy"])

    @override_settings(DEBUG=True, PUBLIC_SITE_URL="", CSRF_TRUSTED_ORIGINS=["http://127.0.0.1:8080"])
    def test_assignment_link_uses_only_trusted_local_frontend_origin(self):
        self._approve_synthetic_version()
        self.client.force_login(self.owner)
        response = self.client.post(reverse("assignment-create"), json.dumps({
            "assessmentId": str(self.assessment.pk), "patientId": str(self.patient.pk),
        }), content_type="application/json", HTTP_ORIGIN="http://127.0.0.1:8080")
        self.assertEqual(response.status_code, 201)
        self.assertTrue(response.json()["url"].startswith("http://127.0.0.1:8080/assessment/"))

    def test_preissued_patient_link_remains_usable_after_owner_subscription_expires(self):
        self._approve_synthetic_version()
        self.client.force_login(self.owner)
        created = self.client.post(reverse("assignment-create"), json.dumps({
            "assessmentId": str(self.assessment.pk), "patientId": str(self.patient.pk),
        }), content_type="application/json")
        self.assertEqual(created.status_code, 201)
        token = urlparse(created.json()["url"]).path.rsplit("/", 1)[-1]
        self.subscription.status = Subscription.Status.EXPIRED
        self.subscription.ends_at = timezone.now() - timedelta(seconds=1)
        self.subscription.save(update_fields=("status", "ends_at"))
        self.client.logout()
        opened = self.client.get(reverse("runner-open", args=[token]))
        self.assertEqual(opened.status_code, 200)
        self.assertEqual(opened.json()["state"], "valid")

    def test_runner_is_account_free_private_and_returns_only_versioned_content(self):
        self._approve_synthetic_version()
        item = self._make_assignment()
        response = self.client.get(reverse("runner-open", args=["synthetic-test-token-123456789"]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["state"], "valid")
        question = response.json()["assessment"]["questions"][0]
        self.assertEqual(question["id"], str(self.question.pk))
        self.assertEqual(response["Cache-Control"], "private, no-store, no-cache, must-revalidate")
        self.assertEqual(response["Referrer-Policy"], "no-referrer")
        self.assertEqual(response["X-Robots-Tag"], "noindex, nofollow, noarchive")
        self.assertEqual(response.json()["assessment"]["versionId"], str(item.version_id))
        self.assertNotIn("token", response.json()["assessment"])
        self.assertNotIn("score", response.content.decode("utf-8").lower())

    def test_runner_delivers_only_signed_private_images_for_a_pending_assignment(self):
        with TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            image_bytes = BytesIO()
            Image.new("RGB", (3, 2), color=(18, 61, 77)).save(image_bytes, format="PNG")
            content = image_bytes.getvalue()

            version = AssessmentVersion.objects.create(assessment=self.assessment, number=2, cover_alt="جلد نسخه")
            version.cover.save("cover.png", ContentFile(content), save=True)
            question = Question.objects.create(version=version, source_position=0, type=Question.Type.IMAGE,
                text="تصویر آزمون مصنوعی", required=True, administration_reviewed=True, image_alt="تصویر راهنما")
            question.image.save("question.png", ContentFile(content), save=True)
            options = []
            for position in range(2):
                option = QuestionOption.objects.create(question=question, source_position=position, order=position,
                    image_alt=f"گزینهٔ تصویری {position + 1}")
                option.image.save(f"option-{position}.png", ContentFile(content), save=True)
                options.append(option)
            version.status = AssessmentVersion.Status.PUBLISHED
            version.save()
            AssessmentVersion.objects.filter(pk=version.pk).update(is_clinically_executable=True)
            item = self._make_assignment(version=version)

            opened = self.client.get(reverse("runner-open", args=["synthetic-test-token-123456789"]))
            self.assertEqual(opened.status_code, 200)
            payload = opened.json()
            runner_question = payload["assessment"]["questions"][0]
            self.assertEqual(runner_question["image"]["alt"], "تصویر راهنما")
            self.assertEqual(payload["assessment"]["cover"]["alt"], "جلد نسخه")
            self.assertNotIn("synthetic-test-token-123456789", str(payload))
            assets = [payload["assessment"]["cover"], runner_question["image"],
                *(option["image"] for option in runner_question["options"])]
            self.assertTrue(all(asset["url"].startswith("/api/v1/runner/media/") for asset in assets))

            for asset, expected_alt in zip(assets, ("جلد نسخه", "تصویر راهنما", "گزینهٔ تصویری 1", "گزینهٔ تصویری 2"), strict=True):
                self.assertEqual(asset["alt"], expected_alt)
                response = self.client.get(asset["url"])
                self.assertEqual(response.status_code, 200)
                self.assertEqual(response["Content-Type"], "image/png")
                self.assertEqual(response["Cache-Control"], "private, no-store, no-cache, must-revalidate")
                self.assertEqual(response["Referrer-Policy"], "no-referrer")
                self.assertEqual(response["X-Content-Type-Options"], "nosniff")
                body = b"".join(response.streaming_content)
                response.close()
                self.assertIn(b"PNG", body[:16])

            signed_ref = assets[0]["url"].rsplit("/", 2)[-2]
            self.assertEqual(self.client.get(reverse("runner-media", args=[signed_ref + "x"])).status_code, 404)
            item.expires_at = timezone.now() - timedelta(seconds=1)
            item.save(update_fields=("expires_at",))
            expired = self.client.get(assets[0]["url"])
            self.assertEqual(expired.status_code, 404)
            self.assertEqual(expired["Cache-Control"], "private, no-store, no-cache, must-revalidate")

    def test_runner_open_is_throttled_per_known_assignment_and_window(self):
        self._approve_synthetic_version()
        self._make_assignment()
        url = reverse("runner-open", args=["synthetic-test-token-123456789"])
        for _ in range(30):
            self.assertEqual(self.client.get(url).status_code, 200)
        limited = self.client.get(url)
        self.assertEqual(limited.status_code, 429)
        self.assertEqual(limited["Retry-After"], "60")
        self.assertEqual(limited["Cache-Control"], "private, no-store, no-cache, must-revalidate")
        self.assertEqual(limited.json(), {"state": "unavailable", "content": None})
        self.assertEqual(TokenAccessWindow.objects.get().request_count, 30)
        bucket = TokenAccessWindow.objects.get()
        bucket.window_started_at = timezone.now() - timedelta(minutes=1, seconds=1)
        bucket.save(update_fields=("window_started_at",))
        self.assertEqual(self.client.get(url).status_code, 200)
        bucket.refresh_from_db()
        self.assertEqual(bucket.request_count, 1)

    def test_runner_status_and_submit_have_independent_limits(self):
        self._approve_synthetic_version()
        self._make_assignment()
        status_url = reverse("runner-status", args=["synthetic-test-token-123456789"])
        for _ in range(60):
            self.assertEqual(self.client.get(status_url).status_code, 200)
        self.assertEqual(self.client.get(status_url).status_code, 429)

        submit_url = reverse("runner-submit", args=["synthetic-test-token-123456789"])
        for _ in range(10):
            self.assertEqual(self.client.post(submit_url, "{}", content_type="application/json").status_code, 400)
        limited = self.client.post(submit_url, "{}", content_type="application/json")
        self.assertEqual(limited.status_code, 429)
        self.assertEqual(limited.json()["outcome"], "temporary_failure")
        self.assertEqual(TokenAccessWindow.objects.count(), 2)

    def test_unknown_tokens_do_not_create_unbounded_rate_limit_rows(self):
        url = reverse("runner-open", args=["unknown-token-value-123456789"])
        for _ in range(3):
            self.assertEqual(self.client.get(url).json()["state"], "invalid")
        self.assertFalse(TokenAccessWindow.objects.exists())

    def test_throttle_does_not_persist_raw_token_or_client_address(self):
        self._make_assignment()
        self.client.get(reverse("runner-status", args=["synthetic-test-token-123456789"]))
        bucket = TokenAccessWindow.objects.get()
        values = str(bucket.__dict__)
        self.assertNotIn("synthetic-test-token-123456789", values)
        self.assertNotIn("127.0.0.1", values)

    def test_submission_validates_exact_options_then_accepts_once_without_analysis(self):
        self._approve_synthetic_version()
        self._make_assignment()
        url = reverse("runner-submit", args=["synthetic-test-token-123456789"])
        invalid = self.client.post(url, json.dumps({
            "versionId": str(self.version.pk), "answers": [{"questionId": str(self.question.pk), "optionIds": ["not-an-option"]}],
        }), content_type="application/json")
        self.assertEqual(invalid.status_code, 400)
        self.assertEqual(invalid.json()["outcome"], "validation_error")
        valid_payload = {"versionId": str(self.version.pk), "answers": [{"questionId": str(self.question.pk), "optionIds": [str(self.option.pk)]}]}
        accepted = self.client.post(url, json.dumps(valid_payload), content_type="application/json")
        self.assertEqual(accepted.json()["outcome"], "accepted")
        self.assertIsNone(accepted.json()["content"])
        self.assertEqual(AssignmentSubmission.objects.count(), 1)
        notice = NotificationOutbox.objects.get(assignment__completed_at__isnull=False)
        self.assertEqual(notice.recipient_id, self.owner.pk)
        self.assertEqual(notice.status, NotificationOutbox.Status.QUEUED)
        self.assertEqual(notice.payload, {
            "assignmentId": str(notice.assignment_id),
            "assessmentCode": self.assessment.code,
            "event": "assessment_completed",
        })
        self.assertNotIn("answers", notice.payload)
        self.assertNotIn("patient", notice.payload)
        self.client.force_login(self.owner)
        result_response = self.client.get("/api/v1/results/")
        self.assertEqual(result_response.status_code, 200)
        result = result_response.json()
        self.assertEqual(result["summary"], {"completed": 1, "ready": 0, "processing": 0, "failed": 0})
        self.assertEqual(result["items"][0]["analysisStatus"], "unavailable")
        self.assertTrue(result["items"][0]["capabilities"]["canViewReport"])
        assignment_list = self.client.get("/api/v1/assignments/?status=completed")
        self.assertEqual(assignment_list.status_code, 200)
        self.assertTrue(assignment_list.json()["items"][0]["capabilities"]["canViewReport"])
        detail = self.client.get(f"/api/v1/results/{result['items'][0]['id']}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail.json()["versionId"], str(self.version.pk))
        self.assertEqual(detail.json()["submission"]["answeredQuestionCount"], 1)
        self.assertEqual(detail.json()["analysisStatus"], "unavailable")
        self.assertIsNone(detail.json()["analysis"])
        self.assertTrue(detail.json()["capabilities"]["canViewAnswers"])
        answers_response = self.client.get(f"/api/v1/results/{result['items'][0]['id']}/answers/")
        self.assertEqual(answers_response.status_code, 200)
        self.assertEqual(answers_response.json()["items"][0]["questionId"], str(self.question.pk))
        self.assertEqual(answers_response.json()["items"][0]["answers"], ["گزینه"])
        self.assertIsNone(result["items"][0]["resultTypeLabel"])
        self.assertNotIn("responses", result["items"][0])
        now = timezone.now()
        Subscription.objects.create(owner=self.other, plan=self.plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timedelta(minutes=1), ends_at=now + timedelta(days=30))
        self.client.force_login(self.other)
        other_results = self.client.get("/api/v1/results/")
        self.assertEqual(other_results.status_code, 200)
        self.assertEqual(other_results.json()["items"], [])
        self.assertEqual(Assignment.objects.get().state, Assignment.State.COMPLETED)
        replay = self.client.post(url, json.dumps(valid_payload), content_type="application/json")
        self.assertEqual(replay.json()["outcome"], "completed")
        self.assertEqual(AssignmentSubmission.objects.count(), 1)
        self.assertEqual(NotificationOutbox.objects.count(), 1)

    def test_result_detail_and_answers_use_assigned_version_and_enforce_ownership(self):
        self._approve_synthetic_version()
        item = self._make_assignment()
        item.completed_at = timezone.now()
        item.save(update_fields=("completed_at",))
        AssignmentSubmission.objects.create(assignment=item, version=item.version, responses={
            "versionId": str(item.version_id), "answers": [{"questionId": str(self.question.pk), "optionIds": [str(self.option.pk)]}],
        })
        self.client.force_login(self.owner)
        detail = self.client.get(f"/api/v1/results/{item.pk}/")
        self.assertEqual(detail.status_code, 200)
        self.assertEqual(detail["Cache-Control"], "private, no-store, no-cache, must-revalidate")
        self.assertEqual(detail["Referrer-Policy"], "no-referrer")
        payload = detail.json()
        self.assertEqual(payload["assessment"]["id"], str(self.assessment.pk))
        self.assertEqual(payload["versionId"], str(item.version_id))
        self.assertEqual(payload["assignment"]["status"], "completed")
        self.assertEqual(payload["submission"]["status"], "submitted")
        self.assertEqual(payload["submission"]["answeredQuestionCount"], 1)
        self.assertIsNone(payload["analysis"])

        foreign = User.objects.create_user("09120000305", "A-strong-password!99")
        Subscription.objects.create(owner=foreign, plan=self.plan, status=Subscription.Status.ACTIVE,
            starts_at=timezone.now() - timedelta(minutes=1), ends_at=timezone.now() + timedelta(days=30))
        self.client.force_login(foreign)
        self.assertEqual(self.client.get(f"/api/v1/results/{item.pk}/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/v1/results/{item.pk}/answers/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/v1/runner/synthetic-test-token-123456789/results/").status_code, 404)

    def test_result_list_answer_read_denied_after_expiration_grace(self):
        self._approve_synthetic_version()
        item = self._make_assignment()
        item.completed_at = timezone.now() - timedelta(days=120)
        item.save(update_fields=("completed_at",))
        AssignmentSubmission.objects.create(assignment=item, version=item.version, responses={
            "versionId": str(item.version_id), "answers": [{"questionId": str(self.question.pk), "optionIds": [str(self.option.pk)]}],
        })
        self.subscription.ends_at = timezone.now() - timedelta(days=120)
        self.subscription.status = Subscription.Status.EXPIRED
        self.subscription.save(update_fields=("ends_at", "status"))
        self.client.force_login(self.owner)
        # A closed historical window denies the list, detail, and answer endpoints consistently.
        self.assertEqual(self.client.get("/api/v1/results/").status_code, 403)
        self.assertEqual(self.client.get(f"/api/v1/results/{item.pk}/").status_code, 403)
        self.assertEqual(self.client.get(f"/api/v1/results/{item.pk}/answers/").status_code, 403)

    def test_result_metadata_survives_grace_but_answers_require_active_entitlement_and_return_after_renewal(self):
        self._approve_synthetic_version()
        item = self._make_assignment()
        item.completed_at = timezone.now() - timedelta(days=10)
        item.save(update_fields=("completed_at",))
        AssignmentSubmission.objects.create(assignment=item, version=item.version, responses={
            "versionId": str(item.version_id), "answers": [{"questionId": str(self.question.pk), "optionIds": [str(self.option.pk)]}],
        })
        self.subscription.ends_at = timezone.now() - timedelta(days=10)
        self.subscription.status = Subscription.Status.EXPIRED
        self.subscription.save(update_fields=("ends_at", "status"))
        self.client.force_login(self.owner)
        listing = self.client.get("/api/v1/results/")
        self.assertEqual(listing.status_code, 200)
        self.assertTrue(listing.json()["items"][0]["capabilities"]["canViewReport"])
        assignment_listing = self.client.get("/api/v1/assignments/?status=completed")
        self.assertEqual(assignment_listing.status_code, 200)
        self.assertTrue(assignment_listing.json()["items"][0]["capabilities"]["canViewReport"])
        detail = self.client.get(f"/api/v1/results/{item.pk}/")
        self.assertEqual(detail.status_code, 200)
        self.assertFalse(detail.json()["capabilities"]["canViewAnswers"])
        self.assertEqual(self.client.get(f"/api/v1/results/{item.pk}/answers/").status_code, 403)
        self.subscription.starts_at = timezone.now() - timedelta(minutes=1)
        self.subscription.ends_at = timezone.now() + timedelta(days=30)
        self.subscription.status = Subscription.Status.ACTIVE
        self.subscription.save(update_fields=("starts_at", "ends_at", "status"))
        self.assertEqual(self.client.get(f"/api/v1/results/{item.pk}/answers/").status_code, 200)

    def test_comparison_returns_only_versioned_history_without_invented_scores(self):
        self.subscription.capabilities_snapshot["can_compare_results"] = True
        self.subscription.save(update_fields=("capabilities_snapshot",))
        self._approve_synthetic_version()
        first = self._make_assignment(token="comparison-first-token-123456789")
        first.completed_at = timezone.now() - timedelta(days=2)
        first.save(update_fields=("completed_at",))
        AssignmentSubmission.objects.create(assignment=first, version=first.version,
            responses={"versionId": str(first.version_id), "answers": []})
        second_version = AssessmentVersion.objects.create(assessment=self.assessment, number=2)
        AssessmentVersion.objects.filter(pk=second_version.pk).update(status=AssessmentVersion.Status.PUBLISHED)
        second_version.refresh_from_db()
        second = self._make_assignment(token="comparison-second-token-123456789", version=second_version)
        second.completed_at = timezone.now()
        second.save(update_fields=("completed_at",))
        AssignmentSubmission.objects.create(assignment=second, version=second_version,
            responses={"versionId": str(second_version.pk), "answers": []})
        self.client.force_login(self.owner)
        response = self.client.get(f"/api/v1/patients/{self.patient.pk}/results/comparison/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Cache-Control"], "private, no-store, no-cache, must-revalidate")
        payload = response.json()
        self.assertTrue(payload["canCompare"])
        instrument = payload["instruments"][0]
        self.assertFalse(instrument["comparable"])
        self.assertEqual(len(instrument["results"]), 2)
        self.assertTrue(all(not row["compatible"] and row["values"] == {} for row in instrument["results"]))
        self.assertEqual(self.client.get(f"/api/v1/patients/{Patient.objects.create(owner=self.other, first_name='دیگر', last_name='مصنوعی', mobile='09120000310').pk}/results/comparison/").status_code, 404)

    def test_active_answers_include_only_selected_options_and_protected_image_routes(self):
        from django.test import override_settings
        with TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            version = AssessmentVersion.objects.create(assessment=self.assessment, number=2)
            single = Question.objects.create(version=version, source_position=0, order=0,
                type=Question.Type.SINGLE, text="تک انتخابی", required=True, administration_reviewed=True)
            single_option = QuestionOption.objects.create(question=single, source_position=0, order=0, label="انتخاب تکی")
            multiple = Question.objects.create(version=version, source_position=1, order=1,
                type=Question.Type.MULTIPLE, text="چند انتخابی", required=True, selection_min=1, selection_max=2,
                administration_reviewed=True)
            first = QuestionOption.objects.create(question=multiple, source_position=0, order=0, label="انتخاب الف")
            second = QuestionOption.objects.create(question=multiple, source_position=1, order=1, label="انتخاب ب")
            image_bytes = BytesIO()
            Image.new("RGB", (2, 2), "red").save(image_bytes, format="PNG")
            image_question = Question.objects.create(version=version, source_position=2, order=2,
                type=Question.Type.IMAGE, text="کدام تصویر؟", required=True, administration_reviewed=True,
                image_alt="تصویر پرسش مصنوعی")
            optional_question = Question.objects.create(version=version, source_position=3, order=3,
                type=Question.Type.SINGLE, text="پرسش اختیاری بی‌پاسخ", required=False, administration_reviewed=True)
            QuestionOption.objects.create(question=optional_question, source_position=0, order=0, label="گزینهٔ اختیاری")
            image_question.image.save("question.png", ContentFile(image_bytes.getvalue()), save=True)
            option_bytes = BytesIO()
            Image.new("RGB", (2, 2), "blue").save(option_bytes, format="PNG")
            chosen = QuestionOption.objects.create(question=image_question, source_position=0, order=0,
                label="تصویر آبی", image_alt="گزینه آبی")
            chosen.image.save("option.png", ContentFile(option_bytes.getvalue()), save=True)
            unselected = QuestionOption.objects.create(question=image_question, source_position=1, order=1,
                label="تصویر قرمز", image_alt="گزینه قرمز")
            unselected.image.save("unselected.png", ContentFile(image_bytes.getvalue()), save=True)
            AssessmentVersion.objects.filter(pk=version.pk).update(status=AssessmentVersion.Status.PUBLISHED, is_clinically_executable=True)
            version.refresh_from_db()
            item = self._make_assignment(token="image-answer-test-token-123456789", version=version)
            AssignmentSubmission.objects.create(assignment=item, version=version, responses={
                "versionId": str(version.pk), "answers": [
                    {"questionId": str(single.pk), "optionIds": [str(single_option.pk)]},
                    {"questionId": str(multiple.pk), "optionIds": [str(first.pk), str(second.pk)]},
                    {"questionId": str(image_question.pk), "optionIds": [str(chosen.pk)]},
                ],
            })
            item.completed_at = timezone.now()
            item.save(update_fields=("completed_at",))
            self.client.force_login(self.owner)
            answers = self.client.get(f"/api/v1/results/{item.pk}/answers/?search=چند&page=1")
            self.assertEqual(answers.status_code, 200)
            self.assertEqual(answers.json()["total"], 1)
            self.assertEqual(answers.json()["items"][0]["selectedOptions"][1]["text"], "انتخاب ب")
            all_answers = self.client.get(f"/api/v1/results/{item.pk}/answers/")
            self.assertEqual(all_answers.status_code, 200)
            img_answer = next(row for row in all_answers.json()["items"] if row["questionId"] == str(image_question.pk))
            self.assertEqual(img_answer["imageAlt"], "تصویر پرسش مصنوعی")
            self.assertEqual(len(img_answer["selectedOptions"]), 1)
            self.assertEqual(img_answer["selectedOptions"][0]["text"], "تصویر آبی")
            self.assertNotIn(str(unselected.pk), all_answers.content.decode("utf-8"))
            unanswered = next(row for row in all_answers.json()["items"] if row["questionId"] == str(optional_question.pk))
            self.assertFalse(unanswered["required"])
            self.assertEqual(unanswered["answers"], [])
            for url in (img_answer["imageUrl"], img_answer["selectedOptions"][0]["imageUrl"]):
                image_response = self.client.get(url)
                self.assertEqual(image_response.status_code, 200)
                self.assertEqual(image_response["Content-Type"], "image/png")
                self.assertEqual(image_response["Cache-Control"], "private, no-store, no-cache, must-revalidate")
                self.assertEqual(image_response["X-Content-Type-Options"], "nosniff")
                b"".join(image_response.streaming_content)
                image_response.close()

    @skipUnlessDBFeature("has_select_for_update")
    def test_concurrent_submission_is_committed_once_on_locking_databases(self):
        self._approve_synthetic_version()
        self._make_assignment()
        url = reverse("runner-submit", args=["synthetic-test-token-123456789"])
        payload = json.dumps({"versionId": str(self.version.pk), "answers": [
            {"questionId": str(self.question.pk), "optionIds": [str(self.option.pk)]},
        ]})
        barrier = Barrier(2)

        def submit():
            close_old_connections()
            try:
                client = self.client_class()
                barrier.wait(timeout=10)
                return client.post(url, payload, content_type="application/json").json()["outcome"]
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(lambda _: submit(), range(2)))

        self.assertCountEqual(outcomes, ["accepted", "completed"])
        self.assertEqual(AssignmentSubmission.objects.count(), 1)
        self.assertEqual(NotificationOutbox.objects.count(), 1)

    def test_owner_scope_and_terminal_states_are_enforced(self):
        self._approve_synthetic_version()
        item = self._make_assignment()
        self.client.force_login(self.owner)
        self.assertEqual(self.client.get(reverse("assignment-list") + "?status=pending").json()["summary"]["pending"], 1)
        self.assertEqual(self.client.get(reverse("assignment-list") + "?from=not-a-date").status_code, 400)
        self.assertEqual(self.client.get(reverse("assignment-list") + "?from=2099-01-01").json()["total"], 0)
        other_client = self.client_class()
        other_client.force_login(self.other)
        self.assertEqual(other_client.get(reverse("assignment-list")).json()["total"], 0)
        self.assertEqual(other_client.post(reverse("assignment-revoke", args=[item.pk])).status_code, 404)
        item.expires_at = timezone.now() - timedelta(seconds=1)
        item.save(update_fields=("expires_at",))
        self.assertEqual(self.client.get(reverse("assignment-list") + "?status=expired").json()["total"], 1)
        state = self.client.get(reverse("runner-open", args=["synthetic-test-token-123456789"]))
        self.assertEqual(state.json()["state"], "expired")
        item.revoked_at = timezone.now()
        item.save(update_fields=("revoked_at",))
        self.assertEqual(self.client.get(reverse("assignment-list") + "?status=revoked").json()["total"], 1)
