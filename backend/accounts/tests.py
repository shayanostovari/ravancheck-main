import json
from datetime import timedelta
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest.mock import patch
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.management import call_command
from django.db import close_old_connections, connections
from django.test import Client, TestCase, TransactionTestCase, override_settings, skipUnlessDBFeature
from django.utils import timezone
from content.models import LegalAcknowledgement, LegalDocument, RegistrationPolicy

from .models import AuthContext, OtpChallenge, OtpRequestWindow

User = get_user_model()


class AuthenticationApiTests(TestCase):
    def setUp(self):
        cache.clear()

    def issue_code(self, path, mobile):
        response = self.client.post(path, {"mobile": mobile}, content_type="application/json")
        self.assertEqual(response.status_code, 200, response.content)
        challenge_id = response.json()["challengeId"]
        code = cache.get(f"dev-sms-outbox:{challenge_id}")
        self.assertIsNotNone(code)
        challenge = OtpChallenge.objects.get(pk=challenge_id)
        self.assertNotEqual(challenge.code_hash, code)
        return challenge_id, code

    def test_context_sets_csrf_cookie_and_returns_fixed_security_capabilities(self):
        response = self.client.get("/api/v1/auth/context/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("csrftoken", response.cookies)
        self.assertEqual(set(response.json()["content"]["pages"]), {"login", "register", "forgotPassword", "resetPassword"})

    @override_settings(PUBLIC_REGISTRATION_ENABLED=False)
    def test_registration_is_hidden_and_rejected_when_public_registration_is_disabled(self):
        context = self.client.get("/api/v1/auth/context/")
        self.assertFalse(context.json()["capabilities"]["registration"])
        for path, body in (
            ("/api/v1/auth/register/otp/request/", {"mobile": "09120000000"}),
            ("/api/v1/auth/register/otp/verify/", {"challengeId": "missing", "code": "000000"}),
            ("/api/v1/auth/register/complete/", {"registrationContext": "missing"}),
        ):
            with self.subTest(path=path):
                response = self.client.post(path, body, content_type="application/json")
                self.assertEqual(response.status_code, 404)

    def test_csrf_is_required_for_anonymous_otp_requests(self):
        client = Client(enforce_csrf_checks=True)
        client.get("/api/v1/auth/context/")
        response = client.post("/api/v1/auth/login/otp/request/", {"mobile": "09111111111"}, content_type="application/json")
        self.assertEqual(response.status_code, 403)
        token = client.cookies["csrftoken"].value
        response = client.post(
            "/api/v1/auth/login/otp/request/",
            {"mobile": "09111111111"},
            content_type="application/json",
            HTTP_X_CSRFTOKEN=token,
        )
        self.assertEqual(response.status_code, 200)

    def test_otp_login_creates_session_and_one_time_code(self):
        user = User.objects.create_user(mobile="09122222222", password="long-password-1234", first_name="آزمون", last_name="نمونه")
        challenge_id, code = self.issue_code("/api/v1/auth/login/otp/request/", "+989122222222")
        response = self.client.post("/api/v1/auth/login/otp/verify/", {"challengeId": challenge_id, "code": code}, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["session"]["account"]["role"], "psychologist")
        self.assertTrue(OtpChallenge.objects.get(pk=challenge_id).consumed_at)
        replay = self.client.post("/api/v1/auth/login/otp/verify/", {"challengeId": challenge_id, "code": code}, content_type="application/json")
        self.assertEqual(replay.status_code, 400)
        self.assertEqual(self.client.get("/api/v1/auth/session/").json()["account"]["displayName"], "آزمون نمونه")
        self.assertTrue(User.objects.get(pk=user.pk).is_mobile_verified)

    def test_registration_requires_verified_context_and_does_not_auto_login(self):
        challenge_id, code = self.issue_code("/api/v1/auth/register/otp/request/", "۰۹۱۳۳۳۳۳۳۳۳")
        verified = self.client.post("/api/v1/auth/register/otp/verify/", {"challengeId": challenge_id, "code": code}, content_type="application/json").json()
        self.assertEqual(verified["outcome"], "verified")
        self.assertEqual(verified["form"]["licenseField"], "optional")
        created = self.client.post("/api/v1/auth/register/complete/", {
            "registrationContext": verified["registrationContext"],
            "firstName": "نمونه", "lastName": "آزمایشی", "licenseNumber": None,
        }, content_type="application/json")
        self.assertEqual(created.status_code, 201)
        user = User.objects.get(mobile="09133333333")
        self.assertEqual(user.role, User.Role.PSYCHOLOGIST)
        self.assertTrue(user.is_mobile_verified)
        self.assertIsNone(created.json()["session"])
        self.assertEqual(self.client.get("/api/v1/auth/session/").json()["state"], "unauthenticated")
        replay = self.client.post("/api/v1/auth/register/complete/", {
            "registrationContext": verified["registrationContext"], "firstName": "نمونه", "lastName": "آزمایشی",
        }, content_type="application/json")
        self.assertEqual(replay.status_code, 403)

    def test_registration_accepts_json_encoded_document_list_from_multipart_form(self):
        challenge_id, code = self.issue_code("/api/v1/auth/register/otp/request/", "09133333334")
        verified = self.client.post(
            "/api/v1/auth/register/otp/verify/",
            {"challengeId": challenge_id, "code": code},
            content_type="application/json",
        ).json()
        created = self.client.post("/api/v1/auth/register/complete/", {
            "registrationContext": verified["registrationContext"],
            "firstName": "نمونه", "lastName": "چندبخشی", "acceptedDocuments": "[]",
        }, format="multipart")
        self.assertEqual(created.status_code, 201, created.content)
        self.assertTrue(User.objects.filter(mobile="09133333334", is_mobile_verified=True).exists())

    def test_registration_records_exact_current_legal_versions_when_policy_requires_them(self):
        RegistrationPolicy.objects.create(require_terms=True, require_privacy=True)
        terms = LegalDocument.objects.create(kind="terms", version="terms-1", title="شرایط", published=True)
        privacy = LegalDocument.objects.create(kind="privacy", version="privacy-4", title="حریم", published=True)
        challenge_id, code = self.issue_code("/api/v1/auth/register/otp/request/", "09130000008")
        verify = self.client.post("/api/v1/auth/register/otp/verify/", {"challengeId": challenge_id, "code": code}, content_type="application/json")
        context = verify.json()["registrationContext"]
        self.assertTrue(verify.json()["form"]["legal"]["required"])
        rejected = self.client.post("/api/v1/auth/register/complete/", {
            "registrationContext": context, "firstName": "آزمون", "lastName": "حقوقی",
            "acceptedDocuments": [{"kind": "terms", "version": "old"}],
        }, content_type="application/json")
        self.assertEqual(rejected.status_code, 400)
        accepted = self.client.post("/api/v1/auth/register/complete/", {
            "registrationContext": context, "firstName": "آزمون", "lastName": "حقوقی",
            "acceptedDocuments": json.dumps([
                {"kind": "terms", "version": terms.version},
                {"kind": "privacy", "version": privacy.version},
            ]),
        }, format="multipart")
        self.assertEqual(accepted.status_code, 201)
        self.assertEqual(LegalAcknowledgement.objects.filter(user__mobile="09130000008").count(), 2)

    def test_password_login_and_verified_recovery_reset(self):
        user = User.objects.create_user(mobile="09144444444", password="old-password-1234")
        login = self.client.post("/api/v1/auth/login/password/", {"mobile": "09144444444", "password": "old-password-1234"}, content_type="application/json")
        self.assertEqual(login.status_code, 200)
        self.client.post("/api/v1/auth/logout/", {}, content_type="application/json")
        challenge_id, code = self.issue_code("/api/v1/auth/recovery/otp/request/", "09144444444")
        context = self.client.post("/api/v1/auth/recovery/otp/verify/", {"challengeId": challenge_id, "code": code}, content_type="application/json").json()
        self.assertEqual(context["requirements"]["minLength"], 12)
        reset = self.client.post("/api/v1/auth/recovery/password/reset/", {
            "recoveryContext": context["recoveryContext"], "newPassword": "new-password-5678", "confirmPassword": "new-password-5678",
        }, content_type="application/json")
        self.assertEqual(reset.status_code, 200)
        self.assertIsNone(reset.json()["session"])
        self.assertTrue(User.objects.get(pk=user.pk).check_password("new-password-5678"))

    def test_expired_django_session_loses_authentication_and_private_access(self):
        user = User.objects.create_user(mobile="09144444441", password="long-password-1234")
        self.client.force_login(user)
        self.assertEqual(self.client.get("/api/v1/auth/session/").json()["state"], "authenticated")

        session = self.client.session
        session.set_expiry(timezone.now() - timedelta(seconds=1))
        session.save()

        self.assertEqual(self.client.get("/api/v1/auth/session/").json()["state"], "unauthenticated")
        self.assertEqual(self.client.get("/api/v1/auth/profile/").status_code, 401)

    def test_expired_code_is_rejected(self):
        challenge_id, code = self.issue_code("/api/v1/auth/login/otp/request/", "09155555555")
        challenge = OtpChallenge.objects.get(pk=challenge_id)
        challenge.expires_at = timezone.now() - timedelta(seconds=1)
        challenge.save(update_fields=("expires_at",))
        response = self.client.post("/api/v1/auth/login/otp/verify/", {"challengeId": challenge_id, "code": code}, content_type="application/json")
        self.assertEqual(response.json()["error"]["kind"], "expiredCode")

    def test_otp_challenge_locks_after_five_incorrect_guesses(self):
        with patch("accounts.views.secrets.choice", return_value="1"):
            challenge_id, _ = self.issue_code("/api/v1/auth/login/otp/request/", "09155555559")
        for _ in range(4):
            response = self.client.post("/api/v1/auth/login/otp/verify/", {
                "challengeId": challenge_id, "code": "000000",
            }, content_type="application/json")
            self.assertEqual(response.status_code, 400)
            self.assertEqual(response.json()["error"]["kind"], "invalidCode")
        locked = self.client.post("/api/v1/auth/login/otp/verify/", {
            "challengeId": challenge_id, "code": "000000",
        }, content_type="application/json")
        self.assertEqual(locked.status_code, 429)
        self.assertEqual(locked.json()["error"]["kind"], "tooManyAttempts")
        self.assertEqual(OtpChallenge.objects.get(pk=challenge_id).attempts, 5)
        retry = self.client.post("/api/v1/auth/login/otp/verify/", {
            "challengeId": challenge_id, "code": "111111",
        }, content_type="application/json")
        self.assertEqual(retry.status_code, 429)

    def test_otp_resend_delay_is_enforced_by_a_mobile_free_window(self):
        challenge_id, _ = self.issue_code("/api/v1/auth/login/otp/request/", "09155555556")
        blocked = self.client.post("/api/v1/auth/login/otp/request/", {"mobile": "09155555556"}, content_type="application/json")
        self.assertEqual(blocked.status_code, 429)
        self.assertEqual(blocked.json()["error"]["kind"], "resendRestricted")
        self.assertEqual(OtpChallenge.objects.filter(mobile="09155555556").count(), 1)
        window = OtpRequestWindow.objects.get()
        self.assertNotIn("09155555556", window.rate_key)
        self.assertNotEqual(window.rate_key, challenge_id)

    def test_otp_hourly_quota_counts_successful_reservations(self):
        paths = (
            "/api/v1/auth/login/otp/request/",
            "/api/v1/auth/register/otp/request/",
            "/api/v1/auth/recovery/otp/request/",
        )
        with patch("accounts.views.RESEND_DELAY", 0), patch("accounts.views.MAX_CODES_PER_HOUR", 2):
            self.assertEqual(self.client.post(paths[0], {"mobile": "09155555557"}, content_type="application/json").status_code, 200)
            self.assertEqual(self.client.post(paths[1], {"mobile": "09155555557"}, content_type="application/json").status_code, 200)
            blocked = self.client.post(paths[2], {"mobile": "09155555557"}, content_type="application/json")
        self.assertEqual(blocked.status_code, 429)
        self.assertEqual(blocked.json()["error"]["kind"], "tooManyAttempts")
        self.assertEqual(OtpChallenge.objects.filter(mobile="09155555557").count(), 2)
        self.assertEqual(OtpRequestWindow.objects.get().request_count, 2)

    def test_otp_quota_resets_after_its_hourly_window(self):
        path = "/api/v1/auth/login/otp/request/"
        mobile = "09155555558"
        with patch("accounts.views.RESEND_DELAY", 0), patch("accounts.views.MAX_CODES_PER_HOUR", 1):
            first = self.client.post(path, {"mobile": mobile}, content_type="application/json")
            self.assertEqual(first.status_code, 200)
            window = OtpRequestWindow.objects.get()
            old_start = timezone.now() - timedelta(hours=1, seconds=5)
            window.window_started_at = old_start
            window.last_requested_at = old_start
            window.save(update_fields=("window_started_at", "last_requested_at"))
            second = self.client.post(path, {"mobile": mobile}, content_type="application/json")
        self.assertEqual(second.status_code, 200)
        window.refresh_from_db()
        self.assertEqual(window.request_count, 1)
        self.assertGreater(window.window_started_at, old_start)

    def test_expired_otp_throttle_windows_can_be_pruned(self):
        now = timezone.now()
        stale = OtpRequestWindow.objects.create(
            rate_key="a" * 64,
            window_started_at=now - timedelta(days=2), last_requested_at=now - timedelta(days=2), request_count=1,
        )
        recent = OtpRequestWindow.objects.create(
            rate_key="b" * 64,
            window_started_at=now, last_requested_at=now, request_count=1,
        )
        output = StringIO()
        call_command("prune_otp_request_windows", stdout=output)
        self.assertFalse(OtpRequestWindow.objects.filter(pk=stale.pk).exists())
        self.assertTrue(OtpRequestWindow.objects.filter(pk=recent.pk).exists())

    def test_expired_auth_artifacts_are_pruned_after_a_short_retention_period(self):
        now = timezone.now()
        cutoff_old = now - timedelta(days=2)
        stale_challenge = OtpChallenge.objects.create(
            mobile="09120000992", purpose=OtpChallenge.Purpose.LOGIN, code_hash="hashed",
            expires_at=cutoff_old,
        )
        recent_challenge = OtpChallenge.objects.create(
            mobile="09120000993", purpose=OtpChallenge.Purpose.LOGIN, code_hash="hashed",
            expires_at=now + timedelta(minutes=5),
        )
        consumed_challenge = OtpChallenge.objects.create(
            mobile="09120000996", purpose=OtpChallenge.Purpose.LOGIN, code_hash="hashed",
            expires_at=now + timedelta(minutes=5), consumed_at=cutoff_old,
        )
        stale_context = AuthContext.objects.create(
            token_hash="c" * 64, mobile="09120000994", purpose=AuthContext.Purpose.RECOVERY,
            expires_at=cutoff_old,
        )
        recent_context = AuthContext.objects.create(
            token_hash="d" * 64, mobile="09120000995", purpose=AuthContext.Purpose.RECOVERY,
            expires_at=now + timedelta(minutes=10),
        )
        consumed_context = AuthContext.objects.create(
            token_hash="e" * 64, mobile="09120000997", purpose=AuthContext.Purpose.REGISTRATION,
            expires_at=now + timedelta(minutes=10), consumed_at=cutoff_old,
        )
        output = StringIO()
        call_command("prune_expired_auth_data", stdout=output)
        self.assertFalse(OtpChallenge.objects.filter(pk=stale_challenge.pk).exists())
        self.assertTrue(OtpChallenge.objects.filter(pk=recent_challenge.pk).exists())
        self.assertFalse(OtpChallenge.objects.filter(pk=consumed_challenge.pk).exists())
        self.assertFalse(AuthContext.objects.filter(pk=stale_context.pk).exists())
        self.assertTrue(AuthContext.objects.filter(pk=recent_context.pk).exists())
        self.assertFalse(AuthContext.objects.filter(pk=consumed_context.pk).exists())

    @override_settings(DEBUG=False, SMS_PROVIDER="unavailable")
    def test_missing_production_sms_provider_fails_closed(self):
        response = self.client.post("/api/v1/auth/login/otp/request/", {"mobile": "09166666666"}, content_type="application/json")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(OtpChallenge.objects.filter(mobile="09166666666").count(), 0)
        self.assertFalse(AuthContext.objects.exists())


@skipUnlessDBFeature("has_select_for_update")
class OtpRequestConcurrencyTests(TransactionTestCase):
    def test_simultaneous_first_requests_reserve_only_one_otp_slot(self):
        barrier = Barrier(2)

        def request_code():
            close_old_connections()
            try:
                client = Client()
                barrier.wait(timeout=5)
                response = client.post(
                    "/api/v1/auth/login/otp/request/",
                    {"mobile": "09120000991"}, content_type="application/json",
                )
                return response.status_code
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            statuses = sorted(pool.map(lambda _: request_code(), range(2)))
        self.assertEqual(statuses, [200, 429])
        self.assertEqual(OtpRequestWindow.objects.count(), 1)
        self.assertEqual(OtpChallenge.objects.filter(mobile="09120000991").count(), 1)
