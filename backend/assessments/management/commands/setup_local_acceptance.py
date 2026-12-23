from datetime import timedelta

from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from accounts.models import User
from assessments.models import Assessment, AssessmentCategory, AssessmentVersion, Question, QuestionOption
from organizations.models import Clinic, ClinicMembership, Subscription, SubscriptionPlan
from patients.models import Patient
from support.models import SupportCategory


class Command(BaseCommand):
    help = "Create idempotent synthetic local acceptance fixtures (development only)."

    def add_arguments(self, parser):
        parser.add_argument("--psychologist-mobile", required=True)
        parser.add_argument("--clinic-manager-mobile")
        parser.add_argument("--clinic-psychologist-mobiles", nargs=4, metavar="MOBILE")
        parser.add_argument("--include-support-category", action="store_true")

    def handle(self, *args, **options):
        local_allowed = settings.DEBUG and getattr(settings, "ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION", False)
        staging_allowed = (not settings.DEBUG) and getattr(settings, "ALLOW_STAGING_SYNTHETIC_ASSESSMENT_EXECUTION", False)
        if not (local_allowed or staging_allowed):
            raise CommandError("This command is available only with the explicit development settings.")
        if bool(options["clinic_manager_mobile"]) != bool(options["clinic_psychologist_mobiles"]):
            raise CommandError("Clinic setup requires --clinic-manager-mobile and exactly four --clinic-psychologist-mobiles.")
        with transaction.atomic():
            psychologist, created = self._account(options["psychologist_mobile"], User.Role.PSYCHOLOGIST, "روان‌شناس پذیرش")
            patient, _ = Patient.objects.get_or_create(owner=psychologist, first_name="آزمون", last_name="مراجع مصنوعی پذیرش", mobile="09129999991",
                defaults={"mobile": "09129999991", "demographics": {}})
            category, _ = AssessmentCategory.objects.get_or_create(code="synthetic-acceptance", defaults={
                "name": "آزمون مصنوعی پذیرش محلی", "description": "محتوای غیر بالینی برای بررسی فنی runner.", "visible": False})
            if category.visible:
                raise CommandError("Synthetic category is visible publicly; disable it before using this command.")
            plan, _ = SubscriptionPlan.objects.get_or_create(code="synthetic-acceptance-individual", defaults={
                "name": "اشتراک مصنوعی پذیرش محلی", "kind": SubscriptionPlan.Kind.INDIVIDUAL,
                "duration_months": 3, "amount": 0, "visible": False, "available": False,
                "features": ["آزمون فنی مصنوعی"], "capabilities": {
                    "can_create_assignment": True, "can_register_patient": True, "can_edit_patient": True,
                    "can_upload_documents": True, "can_view_results": True,
                }})
            if plan.kind != SubscriptionPlan.Kind.INDIVIDUAL:
                raise CommandError("Existing acceptance plan has an incompatible type; no records were changed.")
            if plan.visible or plan.available:
                raise CommandError("Synthetic plan must remain hidden and unavailable; it was not changed.")
            now = timezone.now()
            subscription, sub_created = Subscription.objects.get_or_create(owner=psychologist, plan=plan, defaults={
                "status": Subscription.Status.ACTIVE, "starts_at": now, "ends_at": now + timedelta(days=90)})
            if not subscription.is_current:
                raise CommandError("Existing synthetic subscription is not currently active; it was not renewed or modified.")
            assessment, assessment_created = Assessment.objects.get_or_create(code="synthetic-acceptance-harmless", defaults={
                "title": "فرم فنی غیر بالینی پذیرش محلی", "english_title": "Local Non-clinical Acceptance Form",
                "category": category, "description": "فقط محتوای آزمایشی غیر بالینی؛ بدون امتیازدهی یا تحلیل.",
                "instructions": "این فرم فقط برای آزمون فنی محیط محلی است.", "published": True, "is_development_fixture": True})
            if not assessment.is_development_fixture or assessment.category_id != category.pk:
                raise CommandError("Acceptance assessment code is already used by a non-fixture record; no records were changed.")
            version, version_created = AssessmentVersion.objects.get_or_create(assessment=assessment, number=1, defaults={
                "status": AssessmentVersion.Status.DRAFT, "instructions": "فقط برای بررسی فنی محلی."})
            if version_created:
                prompts = (
                    ("برای بررسی ظاهر این فرم، کدام گزینه را انتخاب می‌کنید؟", ("گزینهٔ نمونهٔ یک", "گزینهٔ نمونهٔ دو")),
                    ("آیا متن پرسش در دستگاه شما خواناست؟", ("بله", "خیر")),
                    ("آیا می‌خواهید این پاسخ آزمایشی ثبت شود؟", ("بله", "خیر")),
                )
                for position, (text, labels) in enumerate(prompts):
                    question = Question.objects.create(version=version, source_id=f"synthetic-{position + 1}",
                        source_position=position, order=position, type=Question.Type.SINGLE, text=text,
                        required=True, administration_reviewed=True)
                    for option_position, label in enumerate(labels):
                        QuestionOption.objects.create(question=question, source_id=f"synthetic-{position + 1}-{option_position + 1}",
                            source_position=option_position, order=option_position, label=label)
                version.status = AssessmentVersion.Status.PUBLISHED
                version.save()
                AssessmentVersion.objects.filter(pk=version.pk).update(is_development_executable=True)
            elif version.status == AssessmentVersion.Status.PUBLISHED and version.is_development_executable:
                pass
            else:
                raise CommandError("Acceptance version exists but is not the expected published fixture; no changes were made.")

            clinic_info = "not requested"
            if options["clinic_manager_mobile"]:
                manager, manager_created = self._account(options["clinic_manager_mobile"], User.Role.CLINIC_MANAGER, "مدیر پذیرش")
                clinic, clinic_created = Clinic.objects.get_or_create(code="synthetic-acceptance-clinic", defaults={
                    "name": "کلینیک مصنوعی پذیرش", "manager": manager, "psychologist_capacity": 4, "active": True})
                if clinic.manager_id != manager.pk:
                    raise CommandError("Synthetic clinic already belongs to another account; it was not changed.")
                if not clinic.active:
                    raise CommandError("Synthetic clinic is inactive; it was not reactivated.")
                clinic_plan, _ = SubscriptionPlan.objects.get_or_create(code="synthetic-acceptance-clinic-plan", defaults={
                    "name": "اشتراک مصنوعی کلینیک پذیرش", "kind": SubscriptionPlan.Kind.CLINIC,
                    "duration_months": 3, "amount": 0, "visible": False, "available": False,
                    "features": ["آزمون فنی مصنوعی"], "capabilities": plan.capabilities})
                if clinic_plan.kind != SubscriptionPlan.Kind.CLINIC:
                    raise CommandError("Synthetic clinic plan has an incompatible type.")
                if clinic_plan.visible or clinic_plan.available:
                    raise CommandError("Synthetic clinic plan must remain hidden and unavailable.")
                clinic_subscription, _ = Subscription.objects.get_or_create(clinic=clinic, plan=clinic_plan, defaults={
                    "status": Subscription.Status.ACTIVE, "starts_at": now, "ends_at": now + timedelta(days=90)})
                if not clinic_subscription.is_current:
                    raise CommandError("Synthetic clinic subscription is not active; it was not modified.")
                for mobile in options["clinic_psychologist_mobiles"]:
                    member, _ = self._account(mobile, User.Role.PSYCHOLOGIST, "روان‌شناس پذیرش کلینیک")
                    membership, _ = ClinicMembership.objects.get_or_create(clinic=clinic, psychologist=member, defaults={"active": True})
                    if not membership.active:
                        raise CommandError("Synthetic clinic membership is inactive; it was not reactivated.")
                clinic_info = f"clinic={clinic.pk}; manager={'created' if manager_created else 'existing'}; seats=4"
            if options["include_support_category"]:
                SupportCategory.objects.get_or_create(title="پشتیبانی پذیرش محلی", defaults={
                    "description": "دستهٔ مصنوعی برای آزمون تیکت در محیط توسعه.", "visible": False, "available": False})

        self.stdout.write(self.style.SUCCESS(
            "Synthetic local acceptance data ready: "
            f"psychologist={'created' if created else 'existing'}, patient={patient.pk}, "
            f"subscription={'created' if sub_created else 'existing'}, assessment={'created' if assessment_created else 'existing'}, "
            f"version={version.number}, questions={version.questions.count()}, options={QuestionOption.objects.filter(question__version=version).count()}, {clinic_info}."
        ))
        self.stdout.write("No imported assessment was changed; no password was set; no analysis or scoring is performed.")

    @staticmethod
    def _account(mobile, role, first_name):
        try:
            user = User.objects.filter(mobile=mobile).first()
        except Exception as exc:
            raise CommandError("Mobile number was not valid.") from exc
        if user:
            if user.role != role:
                raise CommandError("The supplied account exists with another role; it was not changed.")
            if user.first_name != first_name or user.last_name != "مصنوعی":
                raise CommandError("The supplied account is not marked as a command-created synthetic account; it was not changed.")
            return user, False
        user = User.objects.create_user(mobile=mobile, password=None, role=role, first_name=first_name, last_name="مصنوعی")
        return user, True
