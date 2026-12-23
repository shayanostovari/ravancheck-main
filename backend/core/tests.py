from datetime import timedelta

from django.contrib import admin
from django.contrib.auth.models import Permission
from django.conf import settings
from django.test import Client, SimpleTestCase, TestCase
from django.urls import reverse
from django.utils import timezone

from accounts.models import User
from assessments.models import Assessment, AssessmentCategory, AssessmentVersion
from assignments.models import Assignment, AssignmentSubmission
from organizations.models import Subscription, SubscriptionPlan
from patients.models import Patient


class RunnerCredentialLogRedactionTests(SimpleTestCase):
    def test_django_http_logs_redact_runner_and_media_bearer_paths(self):
        credentials = (
            "synthetic-runner-secret-987654321",
            "signed-media-grant-secret-123456789",
        )
        requests = (
            (f"/api/v1/runner/{credentials[0]}/unknown/", credentials[0]),
            (f"/api/v1/runner/media/{credentials[1]}/", credentials[1]),
        )
        for path, credential in requests:
            with self.subTest(path_kind="media" if "/media/" in path else "runner"):
                with self.assertLogs("django.request", level="WARNING") as captured:
                    self.client.get(path)
                output = "\n".join(captured.output)
                self.assertNotIn(credential, output)
                self.assertIn("[redacted]", output)

    def test_redaction_filter_is_attached_to_builtin_http_loggers_and_handlers(self):
        filter_name = "redact_runner_credential_paths"
        for logger_name in ("django.request", "django.server"):
            with self.subTest(logger=logger_name):
                self.assertIn(filter_name, settings.LOGGING["loggers"][logger_name]["filters"])
        for handler_name in ("console", "mail_admins", "django.server"):
            with self.subTest(handler=handler_name):
                self.assertIn(filter_name, settings.LOGGING["handlers"][handler_name]["filters"])


class HealthEndpointTests(TestCase):
    def test_local_health_endpoint_is_no_store(self):
        response = self.client.get("/api/v1/health/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"status": "ok", "database": "ok"})
        self.assertEqual(response["Cache-Control"], "no-store")


class AdminLoginCsrfSecurityTests(TestCase):
    password = "A-strong-password!99"

    def setUp(self):
        self.owner = User.objects.create_superuser("09120000871", self.password)
        self.client = Client(enforce_csrf_checks=True)

    def _login_form_token(self):
        response = self.client.get("/admin/login/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Referrer-Policy"], "same-origin")
        self.assertIn("csrftoken", self.client.cookies)
        return self.client.cookies["csrftoken"].value

    def test_same_origin_admin_login_accepts_valid_csrf_and_sets_session(self):
        token = self._login_form_token()
        response = self.client.post(
            "/admin/login/",
            {
                "username": self.owner.mobile,
                "password": self.password,
                "csrfmiddlewaretoken": token,
            },
            HTTP_ORIGIN="http://testserver",
        )

        self.assertEqual(response.status_code, 302)
        self.assertIn("sessionid", self.client.cookies)
        self.assertEqual(str(self.client.session.get("_auth_user_id")), str(self.owner.pk))

    def test_admin_login_rejects_missing_csrf_token(self):
        self._login_form_token()
        response = self.client.post(
            "/admin/login/",
            {"username": self.owner.mobile, "password": self.password},
            HTTP_ORIGIN="http://testserver",
        )
        self.assertEqual(response.status_code, 403)

    def test_admin_login_rejects_null_origin_even_with_valid_csrf_token(self):
        token = self._login_form_token()
        response = self.client.post(
            "/admin/login/",
            {
                "username": self.owner.mobile,
                "password": self.password,
                "csrfmiddlewaretoken": token,
            },
            HTTP_ORIGIN="null",
        )
        self.assertEqual(response.status_code, 403)

    def test_admin_login_rejects_untrusted_cross_origin_even_with_valid_csrf_token(self):
        token = self._login_form_token()
        response = self.client.post(
            "/admin/login/",
            {
                "username": self.owner.mobile,
                "password": self.password,
                "csrfmiddlewaretoken": token,
            },
            HTTP_ORIGIN="https://attacker.example",
        )
        self.assertEqual(response.status_code, 403)

    def test_admin_referrer_override_does_not_change_runner_no_referrer(self):
        response = self.client.get("/api/v1/runner/not-a-real-token/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response["Referrer-Policy"], "no-referrer")

    def test_csrf_middleware_and_cookie_policy_remain_enabled(self):
        self.assertIn("django.middleware.csrf.CsrfViewMiddleware", settings.MIDDLEWARE)
        self.assertEqual(settings.CSRF_COOKIE_SAMESITE, "Lax")
        self.assertEqual(settings.SESSION_COOKIE_SAMESITE, "Lax")
        self.assertEqual(settings.SECURE_REFERRER_POLICY, "no-referrer")


class ApiAuthenticationBoundaryTests(TestCase):
    def test_anonymous_api_reads_return_json_401_instead_of_html_redirects(self):
        paths = (
            "/api/v1/patients/",
            "/api/v1/auth/profile/",
            "/api/v1/assignments/",
            "/api/v1/support/tickets/",
            "/api/v1/subscriptions/plans/",
            "/api/v1/transactions/",
            "/api/v1/dashboard/overview/",
        )
        for path in paths:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response["Content-Type"], "application/json")
                self.assertEqual(response.json(), {"error": {"kind": "unauthenticated"}})
                self.assertEqual(
                    response["Cache-Control"],
                    "private, no-store, no-cache, must-revalidate",
                )

    def test_anonymous_state_changing_api_is_denied_before_csrf_or_html_redirect(self):
        client = Client(enforce_csrf_checks=True)
        client.get("/api/v1/auth/context/")
        token = client.cookies["csrftoken"].value
        response = client.post(
            "/api/v1/patients/create/",
            data="{}",
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response["Content-Type"], "application/json")
        self.assertEqual(response.json(), {"error": {"kind": "unauthenticated"}})

    def test_auth_session_remains_anonymous_json_and_private_role_denial_stays_403(self):
        session = self.client.get("/api/v1/auth/session/")
        self.assertEqual(session.status_code, 200)
        self.assertEqual(session.json()["state"], "unauthenticated")

        manager = User.objects.create_user(
            "09120000983",
            "A-strong-password!99",
            role=User.Role.CLINIC_MANAGER,
        )
        self.client.force_login(manager)
        denied = self.client.get("/api/v1/dashboard/overview/")
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(denied["Content-Type"], "application/json")


class PlatformOwnerAdminPermissionTests(TestCase):
    admin_routes = tuple(
        f"admin:{model._meta.app_label}_{model._meta.model_name}_changelist"
        for model in admin.site._registry
    )

    def test_staff_with_every_model_permission_still_cannot_open_admin_data(self):
        staff = User.objects.create_user("09120000981", "A-strong-password!99", is_staff=True)
        staff.user_permissions.set(Permission.objects.all())
        self.client.force_login(staff)

        for route_name in self.admin_routes:
            with self.subTest(route=route_name):
                response = self.client.get(reverse(route_name))
                self.assertEqual(response.status_code, 403)

    def test_platform_superuser_can_open_owner_admin_pages(self):
        owner = User.objects.create_superuser("09120000982", "A-strong-password!99")
        self.client.force_login(owner)
        for route_name in self.admin_routes:
            with self.subTest(route=route_name):
                response = self.client.get(reverse(route_name))
                self.assertEqual(response.status_code, 200)
from django.test import TestCase
from django.urls import reverse

from accounts.models import User
from patients.models import Patient


class PsychologistOverviewTests(TestCase):
    def test_overview_uses_owned_assignment_counts_and_unavailable_analysis(self):
        user = User.objects.create_user("09120000041", "A-strong-password!99", first_name="مینا", last_name="نمونه")
        other = User.objects.create_user("09120000042", "A-strong-password!99")
        patient = Patient.objects.create(owner=user, first_name="واقعی محلی", last_name="آزمایش", mobile="09120000043")
        other_patient = Patient.objects.create(owner=other, first_name="خصوصی", last_name="دیگر", mobile="09120000044")
        category = AssessmentCategory.objects.create(code="overview-tests", name="آزمون‌ها")
        assessment = Assessment.objects.create(code="overview-test", title="آزمون محلی", category=category)
        version = AssessmentVersion.objects.create(assessment=assessment, number=1)
        now = timezone.now()
        for token_hash, target, completed_at, revoked_at in (
            ("a" * 64, patient, None, None),
            ("b" * 64, patient, now, None),
            ("c" * 64, other_patient, None, None),
        ):
            Assignment.objects.create(
                owner=other if target == other_patient else user,
                patient=target,
                version=version,
                token_hash=token_hash,
                expires_at=now + timedelta(hours=12),
                completed_at=completed_at,
                revoked_at=revoked_at,
            )
        self.client.force_login(user)
        response = self.client.get(reverse("psychologist-overview"))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["statistics"]["patients"], 1)
        self.assertEqual(body["statistics"]["completed"], 1)
        self.assertEqual(body["statistics"]["pending"], 1)
        self.assertEqual([x["name"] for x in body["patients"]], ["واقعی محلی آزمایش"])
        self.assertEqual(body["patients"][0]["assessmentCount"], 2)
        self.assertEqual(len(body["activity"]), 7)
        self.assertEqual(sum(row["assigned"] for row in body["activity"]), 2)
        self.assertEqual(sum(row["completed"] for row in body["activity"]), 1)
        self.assertEqual(len(body["assignments"]), 2)
        self.assertTrue(all(item["url"] is None and not item["capabilities"]["canCopy"] for item in body["assignments"]))
        self.assertNotIn("token", response.content.decode("utf-8").lower())
        self.assertFalse(body["capabilities"]["canViewReports"])
        self.assertFalse(body["capabilities"]["canViewResults"])
        self.assertEqual(body["subscription"]["status"], "none")
        self.assertEqual(response["Cache-Control"], "private, no-store, no-cache, must-revalidate")

    def test_overview_result_actions_require_entitlement_and_exact_submission_version(self):
        user = User.objects.create_user("09120000051", "A-strong-password!99")
        patient = Patient.objects.create(owner=user, first_name="مراجع", last_name="مصنوع", mobile="09120000052")
        category = AssessmentCategory.objects.create(code="overview-result-tests", name="آزمون فنی")
        assessment = Assessment.objects.create(code="overview-result", title="فرم فنی", category=category)
        assigned_version = AssessmentVersion.objects.create(assessment=assessment, number=1)
        changed_version = AssessmentVersion.objects.create(assessment=assessment, number=2)
        now = timezone.now()
        entitled = Assignment.objects.create(owner=user, patient=patient, version=assigned_version,
            token_hash="d" * 64, expires_at=now + timedelta(hours=12), completed_at=now)
        mismatch = Assignment.objects.create(owner=user, patient=patient, version=assigned_version,
            token_hash="e" * 64, expires_at=now + timedelta(hours=12), completed_at=now)
        AssignmentSubmission.objects.create(assignment=entitled, version=assigned_version,
            responses={"versionId": str(assigned_version.pk), "answers": []})
        # A corrupt/mismatched legacy row must never expose a result action.
        AssignmentSubmission.objects.create(assignment=mismatch, version=changed_version,
            responses={"versionId": str(changed_version.pk), "answers": []})
        plan = SubscriptionPlan.objects.create(code="overview-result-plan", name="طرح فنی", kind="individual",
            duration_months=1, amount=1, capabilities={"can_view_results": True})
        Subscription.objects.create(owner=user, plan=plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timedelta(minutes=1), ends_at=now + timedelta(days=30))
        self.client.force_login(user)

        response = self.client.get(reverse("psychologist-overview"))
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertTrue(payload["capabilities"]["canViewResults"])
        self.assertFalse(payload["capabilities"]["canViewReports"])
        actions = {row["id"]: row["capabilities"]["canViewReport"] for row in payload["assignments"]}
        self.assertTrue(actions[str(entitled.pk)])
        self.assertFalse(actions[str(mismatch.pk)])

    def test_manager_cannot_open_psychologist_dashboard(self):
        user = User.objects.create_user("09120000045", "A-strong-password!99", role=User.Role.CLINIC_MANAGER)
        self.client.force_login(user)
        self.assertEqual(self.client.get(reverse("psychologist-overview")).status_code, 403)
