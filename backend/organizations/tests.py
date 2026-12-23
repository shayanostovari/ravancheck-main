from datetime import date
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from django.core.exceptions import ValidationError
from django.db import close_old_connections, connections
from django.test.utils import CaptureQueriesContext
from django.test import Client, TestCase, TransactionTestCase, override_settings, skipUnlessDBFeature
from django.urls import reverse
from django.utils import timezone
import hashlib
from datetime import timedelta

from accounts.models import User
from .models import Clinic, ClinicMembership, DiscountCode, DiscountRedemption, PaymentTransaction, Subscription, SubscriptionPlan, add_calendar_months
from .services import capabilities_for_user, current_capabilities, effective_entitlement, latest_subscription, status_and_result_window


class OrganizationModelTests(TestCase):
    def test_plan_admin_edits_feature_lines_without_exposing_entitlement_capabilities(self):
        owner = User.objects.create_superuser("09120000991", "A-strong-password!99")
        plan = SubscriptionPlan.objects.create(code="admin-feature-plan", name="طرح synthetic", kind="individual", duration_months=1,
            amount=1200, visible=True, capabilities={"can_create_assignment": True}, features=["ویژگی قبلی"])
        client = Client()
        client.force_login(owner)
        url = reverse("admin:organizations_subscriptionplan_change", args=(plan.pk,))
        editor = client.get(url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "feature_lines")
        response = client.post(url, {
            "code": plan.code, "name": plan.name, "kind": "individual", "duration_months": "1", "duration_label": "یک ماه",
            "amount": "1500", "currency": "IRT", "original_amount": "", "promotional_label": "", "description": "",
            "feature_lines": "ویژگی اول\nویژگی دوم", "visible": "on", "available": "", "recommended": "", "discount_eligible": "",
            "order": "0", "capabilities": '{"can_create_assignment": false}', "_save": "Save",
        })
        self.assertEqual(response.status_code, 302)
        plan.refresh_from_db()
        self.assertEqual(plan.features, ["ویژگی اول", "ویژگی دوم"])
        self.assertEqual(plan.capabilities, {"can_create_assignment": True})
        published = client.get(reverse("public-content")).json()["plans"]
        public_plan = next(item for item in published if item["id"] == str(plan.pk))
        self.assertEqual(public_plan["features"], ["ویژگی اول", "ویژگی دوم"])
        self.assertEqual(public_plan["price"], {"amount": 1500, "currency": "IRT"})

    def test_calendar_month_clamps_month_end_and_leap_day(self):
        self.assertEqual(add_calendar_months(date(2024, 1, 31), 1), date(2024, 2, 29))
        self.assertEqual(add_calendar_months(date(2024, 2, 29), 12), date(2025, 2, 28))

    def test_owner_only_plan_snapshot_survives_future_edits(self):
        user = User.objects.create_user("09120000011", "A-strong-password!99")
        plan = SubscriptionPlan.objects.create(code="individual-3m", name="سه ماه", kind="individual", duration_months=3, amount=1500, currency="IRT")
        sub = Subscription.objects.create(owner=user, plan=plan)
        plan.name, plan.amount = "نام جدید", 3000
        plan.save()
        sub.refresh_from_db()
        self.assertEqual((sub.plan_name_snapshot, sub.amount_snapshot, sub.duration_months_snapshot), ("سه ماه", 1500, 3))
        now = timezone.now()
        sub.starts_at, sub.ends_at, sub.status = now, now + timezone.timedelta(days=1), Subscription.Status.ACTIVE
        sub.save()
        self.assertTrue(sub.is_current)

    def test_subscription_requires_one_target_and_matching_plan_type(self):
        user = User.objects.create_user("09120000012", "A-strong-password!99")
        individual = SubscriptionPlan.objects.create(code="ind-one", name="فردی", kind="individual", duration_months=1)
        clinic_plan = SubscriptionPlan.objects.create(code="clinic-one", name="کلینیکی", kind="clinic", duration_months=1)
        with self.assertRaises(ValidationError):
            Subscription.objects.create(owner=user, clinic=None, plan=clinic_plan)
        with self.assertRaises(ValidationError):
            Subscription.objects.create(owner=user, clinic=Clinic.objects.create(name="ک", code="clinic"), plan=individual)

    def test_expired_grace_keeps_only_explicit_historical_result_capabilities(self):
        user = User.objects.create_user("09120000133", "A-strong-password!99")
        plan = SubscriptionPlan.objects.create(code="history-three-months", name="آزمایشی", kind="individual", duration_months=1,
            capabilities={"can_create_assignment": True, "can_view_results": True, "can_download_pdf": True, "can_compare_results": True})
        now = timezone.now()
        subscription = Subscription.objects.create(owner=user, plan=plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timezone.timedelta(days=45), ends_at=now - timezone.timedelta(days=1))
        permissions = current_capabilities(subscription, now)
        self.assertTrue(permissions["canViewResults"])
        self.assertTrue(permissions["canDownloadAnalysisPdf"])
        self.assertFalse(permissions["canCreateAssessment"])
        self.assertFalse(permissions["canCompareResults"])
        self.assertFalse(permissions["canRegisterPatient"])

    def test_clinic_manager_is_separate_and_four_seats_are_enforced(self):
        manager = User.objects.create_user("09120000013", "A-strong-password!99", role=User.Role.CLINIC_MANAGER)
        clinic = Clinic.objects.create(name="کلینیک نمونه محلی", code="synthetic-clinic", manager=manager)
        for i in range(4):
            user = User.objects.create_user(f"0912000002{i}", "A-strong-password!99")
            ClinicMembership.objects.create(clinic=clinic, psychologist=user)
        fifth = User.objects.create_user("09120000029", "A-strong-password!99")
        with self.assertRaises(ValidationError):
            ClinicMembership.objects.create(clinic=clinic, psychologist=fifth)
        with self.assertRaises(ValidationError):
            ClinicMembership.objects.create(clinic=clinic, psychologist=manager)

    def test_pending_checkout_does_not_mask_active_individual_subscription(self):
        user = User.objects.create_user("09120000771", "A-strong-password!99")
        plan = SubscriptionPlan.objects.create(code="pending-mask-plan", name="آزمایشی", kind="individual", duration_months=1,
            capabilities={"can_register_patient": True})
        now = timezone.now()
        active = Subscription.objects.create(owner=user, plan=plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timezone.timedelta(days=1), ends_at=now + timezone.timedelta(days=20))
        Subscription.objects.create(owner=user, plan=plan, status=Subscription.Status.PENDING)
        self.assertEqual(latest_subscription(user).pk, active.pk)
        self.assertEqual(effective_entitlement(user).pk, active.pk)
        self.assertTrue(capabilities_for_user(user)["canRegisterPatient"])

    def test_future_dated_subscription_has_no_expired_grace(self):
        user = User.objects.create_user("09120000772", "A-strong-password!99")
        plan = SubscriptionPlan.objects.create(code="future-plan", name="آزمایشی", kind="individual", duration_months=1,
            capabilities={"can_register_patient": True, "can_view_results": True})
        now = timezone.now()
        future = Subscription.objects.create(owner=user, plan=plan, status=Subscription.Status.ACTIVE,
            starts_at=now + timezone.timedelta(days=10), ends_at=now + timezone.timedelta(days=40))
        self.assertEqual(status_and_result_window(future, now)[0], "none")
        self.assertFalse(current_capabilities(future, now)["canViewResults"])

    def test_active_clinic_entitlement_grants_each_member_without_sharing_patient_ownership(self):
        manager = User.objects.create_user("09120000773", "A-strong-password!99", role=User.Role.CLINIC_MANAGER)
        clinic = Clinic.objects.create(name="کلینیک پذیرش مصنوعی", code="acceptance-clinic", manager=manager)
        plan = SubscriptionPlan.objects.create(code="clinic-acceptance-plan", name="کلینیک", kind="clinic", duration_months=3,
            capabilities={"can_register_patient": True, "can_edit_patient": True, "can_create_assignment": True})
        now = timezone.now()
        Subscription.objects.create(clinic=clinic, plan=plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timezone.timedelta(days=1), ends_at=now + timezone.timedelta(days=30))
        members = [User.objects.create_user(f"0912000078{i}", "A-strong-password!99") for i in range(4)]
        from .models import ClinicMembership
        for member in members:
            ClinicMembership.objects.create(clinic=clinic, psychologist=member)
            entitlement = effective_entitlement(member, now)
            self.assertIsNotNone(entitlement)
            self.assertEqual(entitlement.clinic_id, clinic.pk)
            caps = capabilities_for_user(member, now)
            self.assertTrue(caps["canRegisterPatient"])
            self.assertTrue(caps["canCreateAssessment"])
        self.assertIsNone(effective_entitlement(manager, now))

    def test_inactive_or_ambiguous_clinic_membership_fails_closed(self):
        from .models import ClinicMembership
        user = User.objects.create_user("09120000779", "A-strong-password!99")
        plan = SubscriptionPlan.objects.create(code="clinic-ambiguous-plan", name="کلینیک", kind="clinic", duration_months=1,
            capabilities={"can_register_patient": True})
        now = timezone.now()
        clinics = [Clinic.objects.create(name=f"کلینیک {i}", code=f"clinic-ambiguous-{i}") for i in range(2)]
        for clinic in clinics:
            ClinicMembership.objects.create(clinic=clinic, psychologist=user)
            Subscription.objects.create(clinic=clinic, plan=plan, status=Subscription.Status.ACTIVE,
                starts_at=now - timezone.timedelta(days=1), ends_at=now + timezone.timedelta(days=10))
        self.assertFalse(capabilities_for_user(user, now)["canRegisterPatient"])
        ClinicMembership.objects.filter(psychologist=user, clinic=clinics[1]).update(active=False)
        clinics[0].active = False
        clinics[0].save(update_fields=("active",))
        self.assertFalse(capabilities_for_user(user, now)["canRegisterPatient"])

    def test_expired_clinic_subscription_revokes_member_entitlements(self):
        from .models import ClinicMembership
        user = User.objects.create_user("09120000770", "A-strong-password!99")
        clinic = Clinic.objects.create(name="کلینیک منقضی", code="expired-clinic-membership")
        ClinicMembership.objects.create(clinic=clinic, psychologist=user)
        plan = SubscriptionPlan.objects.create(code="expired-clinic-plan", name="کلینیک", kind="clinic", duration_months=1,
            capabilities={"can_register_patient": True})
        now = timezone.now()
        Subscription.objects.create(clinic=clinic, plan=plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timezone.timedelta(days=150), ends_at=now - timezone.timedelta(days=60))
        self.assertFalse(capabilities_for_user(user, now)["canRegisterPatient"])

    def test_expired_clinic_subscription_keeps_only_historical_result_access_in_grace(self):
        from .models import ClinicMembership
        user = User.objects.create_user("09120000767", "A-strong-password!99")
        clinic = Clinic.objects.create(name="کلینیک سوابق", code="clinic-history-grace")
        ClinicMembership.objects.create(clinic=clinic, psychologist=user)
        plan = SubscriptionPlan.objects.create(code="clinic-history-plan", name="کلینیک", kind="clinic", duration_months=1,
            capabilities={"can_register_patient": True, "can_view_results": True, "can_download_pdf": True})
        now = timezone.now()
        Subscription.objects.create(clinic=clinic, plan=plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timezone.timedelta(days=45), ends_at=now - timezone.timedelta(days=1))
        caps = capabilities_for_user(user, now)
        self.assertTrue(caps["canViewResults"])
        self.assertTrue(caps["canDownloadAnalysisPdf"])
        self.assertFalse(caps["canRegisterPatient"])

    def test_admin_early_renewal_begins_after_other_active_period(self):
        from django.urls import reverse
        owner = User.objects.create_user("09120000768", "A-strong-password!99")
        admin_user = User.objects.create_superuser("09111112228", "long-admin-password")
        plan = SubscriptionPlan.objects.create(code="admin-renewal-plan", name="آزمایشی", kind="individual", duration_months=1)
        now = timezone.now()
        active = Subscription.objects.create(owner=owner, plan=plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timezone.timedelta(days=1), ends_at=now + timezone.timedelta(days=31))
        pending = Subscription.objects.create(owner=owner, plan=plan, status=Subscription.Status.PENDING)
        client = Client()
        client.force_login(admin_user)
        response = client.post(reverse("admin:organizations_subscription_changelist"), {
            "action": "activate_selected", "_selected_action": str(pending.pk),
        }, follow=True)
        self.assertEqual(response.status_code, 200)
        pending.refresh_from_db()
        active.refresh_from_db()
        self.assertEqual(pending.starts_at, active.ends_at)
        self.assertTrue(active.is_current)


@override_settings(DEBUG=True, PAYMENT_PROVIDER="development")
class DevelopmentPaymentApiTests(TransactionTestCase):
    def setUp(self):
        self.user = User.objects.create_user("09120000131", "A-strong-password!99")
        self.plan = SubscriptionPlan.objects.create(
            code="individual-dev-3m", name="اشتراک آزمایشی سه‌ماهه", kind="individual",
            duration_months=3, amount=150000, currency="IRT", visible=True, available=True, discount_eligible=True,
            features=["ارزیابی"], capabilities={"can_create_assignment": True},
        )
        self.client.force_login(self.user)

    def quote(self):
        response = self.client.get(f"/api/v1/subscriptions/quotes/{self.plan.pk}/")
        self.assertEqual(response.status_code, 200)
        return response.json()["id"]

    def start_payment(self, quote_id):
        return self.client.post("/api/v1/subscriptions/payments/session/", data={"quoteId": quote_id}, content_type="application/json")

    def test_signed_quote_is_bound_to_owner_and_current_price(self):
        quote_id = self.quote()
        other = User.objects.create_user("09120000132", "A-strong-password!99")
        self.client.force_login(other)
        self.assertEqual(self.start_payment(quote_id).status_code, 403)
        self.client.force_login(self.user)
        quote_id = self.quote()
        SubscriptionPlan.objects.filter(pk=self.plan.pk).update(amount=151000)
        self.assertEqual(self.start_payment(quote_id).status_code, 409)

    def test_successful_early_renewal_starts_after_existing_paid_period(self):
        now = timezone.now()
        existing = Subscription.objects.create(owner=self.user, plan=self.plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timezone.timedelta(days=10), ends_at=now + timezone.timedelta(days=50))
        quote_id = self.quote()
        started = self.start_payment(quote_id)
        reference = started.json()["destination"].split("reference=", 1)[1]
        result = self.client.post(f"/api/v1/subscriptions/payments/development/{reference}/complete/",
            data={"outcome": "success"}, content_type="application/json")
        self.assertEqual(result.status_code, 200)
        renewed = PaymentTransaction.objects.get(provider_reference=reference).subscription
        self.assertEqual(renewed.starts_at, existing.ends_at)
        self.assertGreater(renewed.ends_at, renewed.starts_at)
        self.assertTrue(existing.is_current)

    def test_discount_quote_is_authoritative_snapshotted_and_redeemed_once(self):
        code = DiscountCode.objects.create(code=" spring20 ", kind=DiscountCode.Kind.PERCENT, value=20, active=True, max_uses=1)
        code.eligible_plans.add(self.plan)
        applied = self.client.post("/api/v1/subscriptions/discounts/apply/",
            data={"planId": str(self.plan.pk), "code": "spring20"}, content_type="application/json")
        self.assertEqual(applied.status_code, 200, applied.content)
        body = applied.json()
        self.assertEqual(body["status"], "applied")
        self.assertEqual(body["quote"]["discountAmount"]["amount"], 30000)
        self.assertEqual(body["quote"]["payableAmount"]["amount"], 120000)
        started = self.start_payment(body["quote"]["id"])
        reference = started.json()["destination"].split("reference=", 1)[1]
        complete_url = f"/api/v1/subscriptions/payments/development/{reference}/complete/"
        complete = self.client.post(complete_url, data={"outcome": "success"}, content_type="application/json")
        self.assertEqual(complete.status_code, 200, complete.content)
        item = PaymentTransaction.objects.get(provider_reference=reference)
        self.assertEqual((item.amount, item.base_amount, item.discount_amount), (120000, 150000, 30000))
        self.assertEqual(item.discount_code_id, code.pk)
        self.assertEqual(item.discount_code_snapshot, "SPRING20")
        self.assertEqual(DiscountRedemption.objects.filter(discount=code, owner=self.user).count(), 1)
        self.assertEqual(self.client.post(complete_url, data={"outcome": "success"}, content_type="application/json").status_code, 200)
        self.assertEqual(DiscountRedemption.objects.filter(discount=code, owner=self.user).count(), 1)

    def test_discount_is_rejected_when_plan_or_usage_is_not_eligible(self):
        code = DiscountCode.objects.create(code="ONCE", kind=DiscountCode.Kind.FIXED, value=1000, active=True, max_uses=1)
        code.eligible_plans.add(self.plan)
        self.assertEqual(self.client.post("/api/v1/subscriptions/discounts/apply/",
            data={"planId": str(self.plan.pk), "code": "ONCE"}, content_type="application/json").json()["status"], "applied")
        self.plan.discount_eligible = False
        self.plan.save()
        response = self.client.post("/api/v1/subscriptions/discounts/apply/",
            data={"planId": str(self.plan.pk), "code": "ONCE"}, content_type="application/json")
        self.assertEqual(response.json()["status"], "notApplicable")

    def test_successful_development_result_activates_once_from_csrf_protected_post(self):
        quote_id = self.quote()
        strict_client = Client(enforce_csrf_checks=True)
        strict_client.force_login(self.user)
        endpoint = "/api/v1/subscriptions/payments/session/"
        body = {"quoteId": quote_id}
        self.assertEqual(strict_client.post(endpoint, data=body, content_type="application/json").status_code, 403)
        strict_client.get("/api/v1/auth/context/")
        csrf = strict_client.cookies["csrftoken"].value
        response = strict_client.post(endpoint, data=body, content_type="application/json", HTTP_X_CSRFTOKEN=csrf)
        self.assertEqual(response.status_code, 200, response.content)
        duplicate_start = self.start_payment(quote_id)
        self.assertEqual(duplicate_start.status_code, 200)
        self.assertEqual(duplicate_start.json()["orderId"], response.json()["orderId"])
        reference = response.json()["destination"].split("reference=", 1)[1]
        transaction = PaymentTransaction.objects.get(provider_reference=reference)
        self.assertEqual(PaymentTransaction.objects.filter(owner=self.user).count(), 1)
        self.assertEqual(transaction.status, PaymentTransaction.Status.PENDING)
        self.assertEqual(transaction.subscription.status, Subscription.Status.PENDING)
        self.assertEqual(transaction.subscription.amount_snapshot, 150000)
        pending_result = self.client.get(f"/api/v1/subscriptions/payments/results/{reference}/").json()
        self.assertTrue(pending_result["developmentSimulationAvailable"])
        self.assertEqual(self.client.get("/api/v1/subscriptions/payments/results/not-a-reference/").status_code, 404)

        complete = f"/api/v1/subscriptions/payments/development/{reference}/complete/"
        result = self.client.post(complete, data={"outcome": "success"}, content_type="application/json")
        self.assertEqual(result.status_code, 200, result.content)
        transaction.refresh_from_db()
        self.assertEqual(transaction.status, PaymentTransaction.Status.VERIFIED)
        self.assertEqual(transaction.subscription.status, Subscription.Status.ACTIVE)
        self.assertEqual(transaction.subscription.plan_name_snapshot, "اشتراک آزمایشی سه‌ماهه")
        self.assertEqual(self.client.post(complete, data={"outcome": "success"}, content_type="application/json").status_code, 200)
        self.assertEqual(Subscription.objects.filter(owner=self.user).count(), 1)

    @skipUnlessDBFeature("has_select_for_update")
    def test_concurrent_checkout_for_same_quote_creates_one_order(self):
        quote_id = self.quote()
        barrier = Barrier(2)

        def start_checkout():
            close_old_connections()
            try:
                client = self.client_class()
                client.force_login(self.user)
                barrier.wait(timeout=10)
                response = client.post(
                    "/api/v1/subscriptions/payments/session/",
                    data={"quoteId": quote_id},
                    content_type="application/json",
                )
                return response.status_code, response.json()
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(lambda _: start_checkout(), range(2)))

        self.assertEqual([status for status, _ in outcomes], [200, 200])
        self.assertEqual(outcomes[0][1]["orderId"], outcomes[1][1]["orderId"])
        self.assertEqual(PaymentTransaction.objects.filter(owner=self.user).count(), 1)
        self.assertEqual(Subscription.objects.filter(owner=self.user).count(), 1)

    def test_failed_cancelled_and_non_development_paths_never_activate(self):
        for index, outcome, expected in (
            (1, "failed", PaymentTransaction.Status.FAILED),
            (2, "cancelled", PaymentTransaction.Status.CANCELLED),
        ):
            self.plan.code = f"individual-dev-{index}m"
            self.plan.duration_months = index
            self.plan.save()
            quote_id = self.quote()
            started = self.start_payment(quote_id)
            self.assertEqual(started.status_code, 200)
            reference = started.json()["destination"].split("reference=", 1)[1]
            result = self.client.post(f"/api/v1/subscriptions/payments/development/{reference}/complete/",
                data={"outcome": outcome}, content_type="application/json")
            self.assertEqual(result.status_code, 200)
            payment = PaymentTransaction.objects.get(provider_reference=reference)
            self.assertEqual(payment.status, expected)
            self.assertEqual(payment.subscription.status, Subscription.Status.CANCELLED)
            self.assertIsNone(payment.subscription.starts_at)
        with override_settings(DEBUG=False):
            self.assertEqual(self.start_payment(self.quote()).status_code, 503)

    def test_failed_new_checkout_does_not_revoke_an_existing_active_subscription(self):
        now = timezone.now()
        active = Subscription.objects.create(owner=self.user, plan=self.plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timezone.timedelta(days=3), ends_at=now + timezone.timedelta(days=40))
        reference = self.start_payment(self.quote()).json()["destination"].split("reference=", 1)[1]
        response = self.client.post(f"/api/v1/subscriptions/payments/development/{reference}/complete/",
            data={"outcome": "failed"}, content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(latest_subscription(self.user).pk, active.pk)
        self.assertTrue(capabilities_for_user(self.user)["canCreateAssessment"])
        self.assertTrue(active.is_current)


class ClinicReadOnlyApiTests(TestCase):
    def setUp(self):
        from assessments.models import Assessment, AssessmentCategory, AssessmentVersion
        from assignments.models import Assignment, AssignmentSubmission
        from content.models import DashboardEditorial
        from patients.models import Patient
        self.manager = User.objects.create_user("09120000141", "A-strong-password!99", role=User.Role.CLINIC_MANAGER,
            first_name="مدیر", last_name="نمونه")
        self.clinic = Clinic.objects.create(name="کلینیک خصوصی آزمایشی", code="private-clinic-test", manager=self.manager)
        self.member = User.objects.create_user("09120000142", "A-strong-password!99", first_name="روان", last_name="شناس")
        ClinicMembership.objects.create(clinic=self.clinic, psychologist=self.member)
        self.patient = Patient.objects.create(owner=self.member, first_name="مراجع", last_name="مصنوعی", mobile="09120000143")
        self.other = User.objects.create_user("09120000144", "A-strong-password!99", first_name="خارج", last_name="کلینیک")
        self.other_patient = Patient.objects.create(owner=self.other, first_name="نباید", last_name="نمایش", mobile="09120000145")
        category = AssessmentCategory.objects.create(code="clinic-test", name="آزمون مصنوعی")
        assessment = Assessment.objects.create(code="clinic-test-form", title="فرم آزمایشی", category=category, published=True)
        self.version = AssessmentVersion.objects.create(assessment=assessment, number=1)
        AssessmentVersion.objects.filter(pk=self.version.pk).update(status=AssessmentVersion.Status.PUBLISHED, is_clinically_executable=True)
        self.version.refresh_from_db()
        self.assignment = Assignment.objects.create(owner=self.member, patient=self.patient, version=self.version,
            token_hash=hashlib.sha256(b"private-clinic-test-token").hexdigest(), expires_at=timezone.now() + timedelta(hours=1))
        self.assignment.completed_at = timezone.now()
        self.assignment.save(update_fields=("completed_at",))
        AssignmentSubmission.objects.create(assignment=self.assignment, version=self.version, responses={"private_answer": "secret"})
        self.Assignment = Assignment
        self.DashboardEditorial = DashboardEditorial
        self.client.force_login(self.manager)

    def test_anonymous_clinic_requests_return_json_401(self):
        self.client.logout()
        paths = (
            "/api/v1/clinic/overview/",
            "/api/v1/clinic/psychologists/",
            f"/api/v1/clinic/psychologists/{self.member.pk}/",
            "/api/v1/clinic/patients/",
            f"/api/v1/clinic/patients/{self.patient.pk}/",
            "/api/v1/clinic/assignments/",
            "/api/v1/clinic/results/",
        )
        for path in paths:
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 401)
                self.assertEqual(response.json(), {"error": {"kind": "unauthenticated"}})
                self.assertIn("no-store", response["Cache-Control"])

    def test_manager_overview_and_lists_are_read_only_redacted_and_private(self):
        now = timezone.now()
        pending = self.Assignment.objects.create(
            owner=self.member,
            patient=self.patient,
            version=self.version,
            token_hash=hashlib.sha256(b"pending-clinic-test-token").hexdigest(),
            expires_at=now + timedelta(hours=12),
        )
        outside = self.Assignment.objects.create(
            owner=self.other,
            patient=self.other_patient,
            version=self.version,
            token_hash=hashlib.sha256(b"outside-clinic-test-token").hexdigest(),
            expires_at=now + timedelta(hours=12),
        )
        self.DashboardEditorial.objects.create(
            audience=self.DashboardEditorial.Audience.CLINIC_MANAGER,
            welcome_text="محتوای تنظیم‌شده",
            help_text="راهنمای تنظیم‌شده",
            announcements=[{"id": "notice-1", "title": "اطلاعیه", "text": "متن اطلاعیه", "visible": True}],
            page_descriptions={"overview": "شرح داشبورد", "private": "نباید ارسال شود"},
            sections=[{"id": "section-1", "title": "بخش اطلاع‌رسانی", "text": "متن بخش", "order": 0, "visible": True}],
        )
        overview = self.client.get("/api/v1/clinic/overview/")
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview["Cache-Control"], "private, no-store, no-cache, must-revalidate")
        self.assertEqual(overview["Referrer-Policy"], "no-referrer")
        self.assertFalse(overview.json()["capabilities"]["canViewPatientContact"])
        self.assertFalse(overview.json()["capabilities"]["canViewReports"])
        self.assertEqual(overview.json()["statistics"]["patients"], 1)
        self.assertEqual(overview.json()["statistics"]["assigned"], 2)
        self.assertEqual(overview.json()["statistics"]["completed"], 1)
        self.assertEqual(overview.json()["charts"]["periodLabel"], "۷ روز گذشته")
        self.assertEqual(sum(row["assigned"] for row in overview.json()["charts"]["activity"]), 2)
        self.assertEqual(sum(row["completed"] for row in overview.json()["charts"]["activity"]), 1)
        self.assertEqual(overview.json()["charts"]["categories"][0]["count"], 2)
        self.assertEqual(overview.json()["charts"]["psychologists"][0]["assigned"], 2)
        self.assertTrue(overview.json()["activity"])
        self.assertEqual(overview.json()["content"]["welcomeText"], "محتوای تنظیم‌شده")
        self.assertEqual(overview.json()["content"]["pageDescriptions"], {"overview": "شرح داشبورد"})
        self.assertEqual(overview.json()["content"]["sections"][0]["id"], "section-1")
        self.assertEqual(overview.json()["content"]["announcements"][0]["id"], "notice-1")
        payload_text = overview.content.decode("utf-8")
        self.assertNotIn(str(outside.pk), payload_text)
        self.assertNotIn("outside-clinic-test-token", payload_text)
        self.assertNotIn("private_answer", payload_text)

        member_response = self.client.get("/api/v1/clinic/psychologists/").json()["items"][0]
        member = member_response
        self.assertIsNone(member["licenseNumber"])
        self.assertNotIn("mobile", member)
        self.assertIsNotNone(member["lastActivityAt"])
        detail = self.client.get(f"/api/v1/clinic/psychologists/{self.member.pk}/").json()
        self.assertTrue(detail["recentActivity"])
        self.assertIn("assignmentCreated", {item["type"] for item in detail["recentActivity"]})

        patients = self.client.get("/api/v1/clinic/patients/").json()
        self.assertEqual([row["id"] for row in patients["items"]], [str(self.patient.pk)])
        self.assertIsNone(patients["items"][0]["mobile"])
        self.assertEqual(patients["items"][0]["details"], [])
        self.assertEqual(self.client.get(f"/api/v1/clinic/patients/{self.other_patient.pk}/").status_code, 404)

        assignments = self.client.get("/api/v1/clinic/assignments/").json()
        self.assertEqual(len(assignments["items"]), 2)
        self.assertIsNone(assignments["items"][0]["resultId"])
        self.assertNotIn("url", assignments["items"][0])
        results = self.client.get("/api/v1/clinic/results/").json()
        self.assertEqual(results["items"][0]["analysisStatus"], "unavailable")
        self.assertFalse(results["items"][0]["capabilities"]["canViewReport"])
        self.assertNotIn("responses", results["items"][0])

    def test_psychologist_cannot_read_clinic_aggregate_or_directory(self):
        self.client.force_login(self.member)
        self.assertEqual(self.client.get("/api/v1/clinic/overview/").status_code, 403)
        self.assertEqual(self.client.get("/api/v1/clinic/patients/").status_code, 403)

    def test_newer_pending_clinic_subscription_does_not_hide_active_clinic_entitlement(self):
        plan = SubscriptionPlan.objects.create(code="clinic-current-plan", name="اشتراک کلینیک جاری", kind="clinic", duration_months=3)
        now = timezone.now()
        active = Subscription.objects.create(clinic=self.clinic, plan=plan, status=Subscription.Status.ACTIVE,
            starts_at=now - timedelta(days=1), ends_at=now + timedelta(days=60))
        Subscription.objects.create(clinic=self.clinic, plan=plan, status=Subscription.Status.PENDING)
        response = self.client.get("/api/v1/clinic/overview/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["subscription"]["status"], "active")
        self.assertEqual(response.json()["subscription"]["planName"], active.plan_name_snapshot)

    def test_psychologist_directory_query_count_does_not_grow_per_member(self):
        with CaptureQueriesContext(connections["default"]) as initial_queries:
            initial = self.client.get("/api/v1/clinic/psychologists/")
        self.assertEqual(initial.status_code, 200)
        self.assertEqual(initial.json()["items"][0]["patientCount"], 1)
        self.assertEqual(initial.json()["items"][0]["assignedCount"], 1)
        self.assertEqual(initial.json()["items"][0]["completedCount"], 1)

        for index in range(3):
            user = User.objects.create_user(f"0912000080{index}", "A-strong-password!99")
            ClinicMembership.objects.create(clinic=self.clinic, psychologist=user)
        with CaptureQueriesContext(connections["default"]) as expanded_queries:
            expanded = self.client.get("/api/v1/clinic/psychologists/")
        self.assertEqual(expanded.status_code, 200)
        self.assertEqual(expanded.json()["total"], 4)
        self.assertEqual(len(expanded_queries), len(initial_queries))
