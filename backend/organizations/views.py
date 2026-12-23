import math
import json
import secrets
import hashlib
from functools import wraps
from datetime import date, datetime, time, timedelta
import uuid

from django.conf import settings
from core.decorators import api_login_required
from django.core import signing
from django.db import IntegrityError, transaction
from django.core.paginator import Paginator
from django.db.models import Count, Max, OuterRef, Q, Subquery
from django.db.models.functions import TruncDate
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.cache import cache_control
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_POST

from accounts.models import User
from content.models import DashboardEditorial
from .models import Clinic, DiscountCode, DiscountRedemption, PaymentTransaction, Subscription, SubscriptionPlan, add_calendar_months
from .services import best_clinic_subscription, plan_catalog, status_and_result_window, subscription_overview


def _role_ok(request):
    return bool(request.user.is_authenticated and request.user.is_active and request.user.role == User.Role.PSYCHOLOGIST)


def _development_payment_enabled():
    return bool(settings.DEBUG and getattr(settings, "PAYMENT_PROVIDER", "unavailable") == "development")


def _manager_clinic(request):
    if not (request.user.is_authenticated and request.user.is_active and request.user.role == User.Role.CLINIC_MANAGER):
        return None
    return Clinic.objects.filter(manager=request.user, active=True).first()


def _private_clinic_endpoint(view):
    @wraps(view)
    @require_GET
    @cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
    def wrapped(request, *args, **kwargs):
        response = view(request, *args, **kwargs)
        response["Referrer-Policy"] = "no-referrer"
        response["X-Robots-Tag"] = "noindex, nofollow, noarchive"
        return response
    # Keep anonymous API behavior consistent with the shared Django contract:
    # callers without a session receive JSON 401; authenticated users who do
    # not hold the clinic-manager capability still receive the view's 403.
    return api_login_required(wrapped)


def _clinic_members(clinic, *, active_only=False):
    from .models import ClinicMembership
    from assignments.models import Assignment
    from patients.models import Patient

    member_ids = OuterRef("psychologist_id")
    latest_patient = Patient.objects.filter(owner_id=member_ids).order_by("-created_at").values("created_at")[:1]
    latest_assignment = Assignment.objects.filter(owner_id=member_ids).order_by("-created_at").values("created_at")[:1]
    latest_completion = Assignment.objects.filter(owner_id=member_ids, completed_at__isnull=False).order_by("-completed_at").values("completed_at")[:1]
    rows = ClinicMembership.objects.filter(clinic=clinic).select_related("psychologist").annotate(
        patient_count=Count("psychologist__patients", distinct=True),
        assigned_count=Count("psychologist__assessment_assignments", distinct=True),
        completed_count=Count("psychologist__assessment_assignments", filter=Q(
            psychologist__assessment_assignments__completed_at__isnull=False), distinct=True),
        last_patient_activity=Subquery(latest_patient),
        last_assignment_activity=Subquery(latest_assignment),
        last_completion_activity=Subquery(latest_completion),
    )
    return rows.filter(active=True) if active_only else rows


def _person_name(user):
    return f"{user.first_name} {user.last_name}".strip() or "نام ثبت نشده"


def _clinic_psychologist_json(membership):
    user = membership.psychologist
    last_activity = max((value for value in (
        membership.last_patient_activity,
        membership.last_assignment_activity,
        membership.last_completion_activity,
    ) if value is not None), default=None)
    return {
        "id": str(user.pk), "firstName": user.first_name, "lastName": user.last_name,
        "initials": (user.first_name[:1] + user.last_name[:1]), "photo": None, "licenseNumber": None,
        "membership": {"status": "active" if membership.active else "inactive", "statusLabel": None,
            "roleLabel": "روان‌شناس", "joinedAt": membership.joined_at.isoformat(), "endedAt": None},
        "patientCount": membership.patient_count if membership.active else None,
        "assignedCount": membership.assigned_count if membership.active else None,
        "completedCount": membership.completed_count if membership.active else None,
        "lastActivityAt": last_activity.isoformat() if last_activity else None,
    }


def _clinic_recent_activity(clinic, *, psychologist_id=None, limit=20):
    from assignments.models import Assignment
    from patients.models import Patient

    member_ids = _clinic_members(clinic, active_only=True).values_list("psychologist_id", flat=True)
    patients = Patient.objects.filter(owner_id__in=member_ids)
    assignments = Assignment.objects.filter(owner_id__in=member_ids).select_related(
        "patient", "owner", "version__assessment"
    )
    if psychologist_id is not None:
        patients = patients.filter(owner_id=psychologist_id)
        assignments = assignments.filter(owner_id=psychologist_id)

    events = []
    for patient in patients.select_related("owner").order_by("-created_at")[:limit]:
        events.append((patient.created_at, {
            "id": f"patient-registered:{patient.pk}",
            "type": "patientRegistered",
            "psychologistId": str(patient.owner_id),
            "psychologistName": _person_name(patient.owner),
            "assessmentName": None,
            "occurredAt": patient.created_at.isoformat(),
            "target": {"kind": "patient", "id": str(patient.pk)},
        }))
    for assignment in assignments.order_by("-created_at")[:limit]:
        events.append((assignment.created_at, {
            "id": f"assignment-created:{assignment.pk}",
            "type": "assignmentCreated",
            "psychologistId": str(assignment.owner_id),
            "psychologistName": _person_name(assignment.owner),
            "assessmentName": assignment.version.assessment.title,
            "occurredAt": assignment.created_at.isoformat(),
            "target": {"kind": "patient", "id": str(assignment.patient_id)},
        }))
    completed = assignments.filter(completed_at__isnull=False).order_by("-completed_at")[:limit]
    for assignment in completed:
        events.append((assignment.completed_at, {
            "id": f"assessment-completed:{assignment.pk}",
            "type": "assessmentCompleted",
            "psychologistId": str(assignment.owner_id),
            "psychologistName": _person_name(assignment.owner),
            "assessmentName": assignment.version.assessment.title,
            "occurredAt": assignment.completed_at.isoformat(),
            "target": {"kind": "patient", "id": str(assignment.patient_id)},
        }))
    events.sort(key=lambda event: event[0], reverse=True)
    return [payload for _, payload in events[:limit]]


def _clinic_patient_json(patient):
    last_activity = getattr(patient, "last_assignment_activity", None)
    return {
        "id": str(patient.pk), "firstName": patient.first_name, "lastName": patient.last_name,
        "initials": patient.first_name[:1] + patient.last_name[:1], "code": "",
        "psychologist": {"id": str(patient.owner_id), "name": _person_name(patient.owner)},
        "registeredAt": patient.created_at.isoformat(), "assessmentCount": getattr(patient, "assignment_count", 0),
        "completedCount": getattr(patient, "completed_assignment_count", 0),
        "lastActivityAt": last_activity.isoformat() if last_activity else None,
        "mobile": None, "details": [], "capabilities": {"canViewDocuments": False, "canCompareResults": False},
    }


@_private_clinic_endpoint
def clinic_overview(request):
    from assignments.models import Assignment
    from patients.models import Patient
    clinic = _manager_clinic(request)
    if not clinic:
        return JsonResponse({"detail": "دسترسی به کلینیک مجاز نیست."}, status=403)
    now = timezone.now()
    members = _clinic_members(clinic, active_only=True)
    member_ids = members.values_list("psychologist_id", flat=True)
    patient_count = Patient.objects.filter(owner_id__in=member_ids).count()
    assignment_qs = Assignment.objects.filter(owner_id__in=member_ids)
    subscription = best_clinic_subscription(clinic, now)
    subscription_status, _ = status_and_result_window(subscription, now)
    status = {"active": "active", "expiredGrace": "expiredGrace", "expiredClosed": "expiredClosed"}.get(subscription_status, "none")
    remaining = max(0, math.ceil((subscription.ends_at - now).total_seconds() / 86400)) if subscription and subscription.ends_at and status == "active" else None
    progress = None
    if subscription and subscription.starts_at and subscription.ends_at and status == "active":
        total = (subscription.ends_at - subscription.starts_at).total_seconds()
        progress = max(0, min(100, round((now - subscription.starts_at).total_seconds() * 100 / total))) if total > 0 else None
    member_json = [_clinic_psychologist_json(m) for m in members]
    today = timezone.localdate()
    week_start = today - timedelta(days=6)
    assigned_by_day = {
        row["day"]: row["count"]
        for row in assignment_qs.filter(created_at__date__gte=week_start, created_at__date__lte=today)
        .annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(count=Count("pk"))
    }
    completed_by_day = {
        row["day"]: row["count"]
        for row in assignment_qs.filter(
            completed_at__isnull=False,
            completed_at__date__gte=week_start,
            completed_at__date__lte=today,
        )
        .annotate(day=TruncDate("completed_at"))
        .values("day")
        .annotate(count=Count("pk"))
    }
    weekday_names = ("دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه", "یکشنبه")
    chart_activity = [{
        "label": weekday_names[day.weekday()],
        "assigned": assigned_by_day.get(day, 0),
        "completed": completed_by_day.get(day, 0),
    } for offset in range(7) if (day := week_start + timedelta(days=offset)) <= today]
    category_rows = assignment_qs.filter(version__assessment__category__isnull=False).values(
        "version__assessment__category_id", "version__assessment__category__name",
    ).annotate(count=Count("pk")).order_by("-count", "version__assessment__category__name")[:10]
    editorial = DashboardEditorial.objects.filter(audience=DashboardEditorial.Audience.CLINIC_MANAGER).first()
    descriptions = editorial.page_descriptions if editorial and isinstance(editorial.page_descriptions, dict) else {}
    page_keys = {"overview", "psychologists", "patients", "assignments", "results", "subscription"}
    descriptions = {key: value for key, value in descriptions.items() if key in page_keys and isinstance(value, str)}
    return JsonResponse({
        "account": {"role": "clinicManager"},
        "clinic": {"id": str(clinic.pk), "name": clinic.name, "logo": None, "contact": None},
        "manager": {"displayName": _person_name(request.user), "initials": request.user.first_name[:1] + request.user.last_name[:1],
            "accountLabel": "مدیر کلینیک", "photo": None},
        "capabilities": {"canViewPsychologists": True, "canViewPatients": True, "canViewPatientContact": False,
            "canViewAssignments": True, "canViewResults": True, "canViewReports": False, "canViewAnswers": False,
            "canDownloadPdf": False, "canViewDocuments": False, "canDownloadDocuments": False,
            "canCompareResults": False, "canViewSubscription": True, "canAccessSupport": True, "canManageClinicLogo": False},
        "subscription": {
            "planName": subscription.plan_name_snapshot if subscription else None, "status": status,
            "durationLabel": f"{subscription.duration_months_snapshot} ماه" if subscription else None,
            "activatedAt": subscription.starts_at.isoformat() if subscription and subscription.starts_at else None,
            "expiresAt": subscription.ends_at.isoformat() if subscription and subscription.ends_at else None,
            "remainingDays": remaining, "progressPercent": progress, "includedSeats": clinic.psychologist_capacity,
            "assignedSeats": len(member_json), "managerAccountIncluded": True,
            "benefits": subscription.features_snapshot if subscription else [], "notices": [],
            "accessMessage": "مدیریت اشتراک کلینیک فقط از طریق مدیر سامانه انجام می‌شود.",
            "assignedPsychologists": [{"id": row["id"], "name": f"{row['firstName']} {row['lastName']}".strip(),
                "membershipStatus": row["membership"]["status"], "membershipLabel": None} for row in member_json],
        },
        "statistics": {"psychologists": len(member_json), "patients": patient_count,
            "assigned": assignment_qs.count(), "completed": assignment_qs.filter(completed_at__isnull=False).count(), "additional": []},
        "charts": {"periodLabel": "۷ روز گذشته", "activity": chart_activity,
            "categories": [{"id": str(row["version__assessment__category_id"]),
                "name": row["version__assessment__category__name"], "count": row["count"]} for row in category_rows],
            "psychologists": [{"id": row["id"], "name": f"{row['firstName']} {row['lastName']}".strip(),
                "assigned": row["assignedCount"], "completed": row["completedCount"]} for row in member_json]},
        "activity": _clinic_recent_activity(clinic),
        "content": {
            "welcomeText": editorial.welcome_text if editorial else None,
            "helpText": editorial.help_text if editorial else None,
            "announcements": editorial.announcements if editorial and isinstance(editorial.announcements, list) else [],
            "pageDescriptions": descriptions,
            "sections": editorial.sections if editorial and isinstance(editorial.sections, list) else [],
        },
    })


@_private_clinic_endpoint
def clinic_psychologists(request):
    clinic = _manager_clinic(request)
    if not clinic:
        return JsonResponse({"detail": "دسترسی به روان‌شناس‌های این کلینیک مجاز نیست."}, status=403)
    rows = _clinic_members(clinic)
    search = request.GET.get("search", "")[:100].strip()
    if search:
        rows = rows.filter(Q(psychologist__first_name__icontains=search) | Q(psychologist__last_name__icontains=search))
    status = request.GET.get("status", "all")
    if status == "active":
        rows = rows.filter(active=True)
    elif status == "inactive":
        rows = rows.filter(active=False)
    try:
        page = max(1, int(request.GET.get("page", "1")))
    except ValueError:
        return JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400)
    page_obj = Paginator(rows.order_by("psychologist__last_name", "psychologist__first_name"), 20).get_page(page)
    return JsonResponse({"items": [_clinic_psychologist_json(row) for row in page_obj.object_list],
        "total": page_obj.paginator.count, "page": page_obj.number, "pageSize": 20, "statuses": ["active", "inactive"]})


@_private_clinic_endpoint
def clinic_psychologist_detail(request, psychologist_id):
    clinic = _manager_clinic(request)
    membership = _clinic_members(clinic).filter(psychologist_id=psychologist_id).first() if clinic else None
    if not membership:
        return JsonResponse({"detail": "روان‌شناس پیدا نشد."}, status=404)
    return JsonResponse({**_clinic_psychologist_json(membership),
        "recentActivity": _clinic_recent_activity(clinic, psychologist_id=membership.psychologist_id, limit=10)})


@_private_clinic_endpoint
def clinic_patients(request):
    from patients.models import Patient
    clinic = _manager_clinic(request)
    if not clinic:
        return JsonResponse({"detail": "دسترسی به پرونده‌های این کلینیک مجاز نیست."}, status=403)
    member_ids = _clinic_members(clinic, active_only=True).values_list("psychologist_id", flat=True)
    qs = Patient.objects.filter(owner_id__in=member_ids).select_related("owner").annotate(
        assignment_count=Count("assignments"), completed_assignment_count=Count("assignments", filter=Q(assignments__completed_at__isnull=False)),
        last_assignment_activity=Max("assignments__completed_at"))
    search = request.GET.get("search", "")[:100].strip()
    if search:
        qs = qs.filter(Q(first_name__icontains=search) | Q(last_name__icontains=search))
    psychologist_id = request.GET.get("psychologist", "")
    if psychologist_id:
        try:
            psychologist_id = str(uuid.UUID(psychologist_id))
        except ValueError:
            return JsonResponse({"detail": "شناسهٔ روان‌شناس معتبر نیست."}, status=400)
        qs = qs.filter(owner_id=psychologist_id)
    for key, lookup in (("from", "created_at__date__gte"), ("to", "created_at__date__lte")):
        value = request.GET.get(key, "")
        if value:
            try:
                qs = qs.filter(**{lookup: date.fromisoformat(value)})
            except ValueError:
                return JsonResponse({"detail": "تاریخ فیلتر معتبر نیست."}, status=400)
    sort = request.GET.get("sort", "recent")
    qs = qs.order_by("last_name", "first_name") if sort == "name" else qs.order_by("-last_assignment_activity", "-created_at") if sort == "activity" else qs.order_by("-created_at")
    try:
        page = max(1, int(request.GET.get("page", "1")))
    except ValueError:
        return JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400)
    page_obj = Paginator(qs, 20).get_page(page)
    members = _clinic_members(clinic, active_only=True).select_related("psychologist")
    return JsonResponse({"items": [_clinic_patient_json(row) for row in page_obj.object_list], "total": page_obj.paginator.count,
        "page": page_obj.number, "pageSize": 20, "filters": {"psychologists": [{"id": str(m.psychologist_id), "name": _person_name(m.psychologist)} for m in members]}})


@_private_clinic_endpoint
def clinic_patient_detail(request, patient_id):
    from patients.models import Patient
    clinic = _manager_clinic(request)
    member_ids = _clinic_members(clinic, active_only=True).values_list("psychologist_id", flat=True) if clinic else []
    patient = Patient.objects.filter(pk=patient_id, owner_id__in=member_ids).select_related("owner").annotate(
        assignment_count=Count("assignments"), completed_assignment_count=Count("assignments", filter=Q(assignments__completed_at__isnull=False)),
        last_assignment_activity=Max("assignments__completed_at")).first()
    if not patient:
        return JsonResponse({"detail": "پرونده پیدا نشد."}, status=404)
    return JsonResponse(_clinic_patient_json(patient))


def _clinic_assignment_queryset(clinic):
    from assignments.models import Assignment
    member_ids = _clinic_members(clinic, active_only=True).values_list("psychologist_id", flat=True)
    return Assignment.objects.filter(owner_id__in=member_ids).select_related("patient", "owner", "version__assessment")


def _clinic_assignment_status_filter(qs, status):
    now = timezone.now()
    if status == "completed":
        return qs.filter(completed_at__isnull=False)
    if status == "revoked":
        return qs.filter(revoked_at__isnull=False)
    if status == "expired":
        return qs.filter(completed_at__isnull=True, revoked_at__isnull=True, expires_at__lte=now)
    if status == "pending":
        return qs.filter(completed_at__isnull=True, revoked_at__isnull=True, expires_at__gt=now)
    return qs


@_private_clinic_endpoint
def clinic_assignments(request):
    clinic = _manager_clinic(request)
    if not clinic:
        return JsonResponse({"detail": "دسترسی به ارجاع‌های این کلینیک مجاز نیست."}, status=403)
    base_qs = _clinic_assignment_queryset(clinic)
    qs = base_qs
    search = request.GET.get("search", "")[:100].strip()
    if search:
        qs = qs.filter(Q(patient__first_name__icontains=search) | Q(patient__last_name__icontains=search)
            | Q(version__assessment__title__icontains=search) | Q(version__assessment__code__icontains=search))
    for key, lookup in (("psychologist", "owner_id"), ("assessment", "version__assessment_id"), ("patient", "patient_id")):
        value = request.GET.get(key, "")
        if value:
            try:
                value = str(uuid.UUID(value))
            except ValueError:
                return JsonResponse({"detail": "شناسهٔ فیلتر معتبر نیست."}, status=400)
            qs = qs.filter(**{lookup: value})
    status = request.GET.get("status", "all")
    if status in {"pending", "completed", "expired", "revoked"}:
        qs = _clinic_assignment_status_filter(qs, status)
    elif status != "all":
        qs = qs.none()
    for key, lookup in (("from", "created_at__date__gte"), ("to", "created_at__date__lte")):
        value = request.GET.get(key, "")
        if value:
            try:
                qs = qs.filter(**{lookup: date.fromisoformat(value)})
            except ValueError:
                return JsonResponse({"detail": "تاریخ فیلتر معتبر نیست."}, status=400)
    ordering = {"oldest": "created_at", "expires": "expires_at"}.get(request.GET.get("sort"), "-created_at")
    try:
        page = max(1, int(request.GET.get("page", "1")))
    except ValueError:
        return JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400)
    page_obj = Paginator(qs.order_by(ordering, "pk"), 20).get_page(page)
    now = timezone.now()
    counts = base_qs.aggregate(total=Count("pk"), completed=Count("pk", filter=Q(completed_at__isnull=False)),
        pending=Count("pk", filter=Q(completed_at__isnull=True, revoked_at__isnull=True, expires_at__gt=now)),
        expired=Count("pk", filter=Q(completed_at__isnull=True, revoked_at__isnull=True, expires_at__lte=now)))
    items = []
    for item in page_obj.object_list:
        items.append({
            "id": str(item.pk), "patientId": str(item.patient_id),
            "patientName": f"{item.patient.first_name} {item.patient.last_name}",
            "patientInitials": item.patient.first_name[:1] + item.patient.last_name[:1],
            "psychologist": {"id": str(item.owner_id), "name": _person_name(item.owner)},
            "assessmentId": str(item.version.assessment_id), "assessmentName": item.version.assessment.title,
            "assessmentCode": item.version.assessment.code, "assignedAt": item.created_at.isoformat(),
            "expiresAt": item.expires_at.isoformat(), "completedAt": item.completed_at.isoformat() if item.completed_at else None,
            "status": item.state, "analysisStatus": "unavailable", "resultId": None,
            "capabilities": {"canViewPatient": True, "canViewReport": False},
        })
    members = _clinic_members(clinic, active_only=True).select_related("psychologist")
    assessments = base_qs.order_by().values("version__assessment_id", "version__assessment__title").distinct()
    patients = base_qs.order_by().values("patient_id", "patient__first_name", "patient__last_name").distinct()
    return JsonResponse({"items": items, "total": page_obj.paginator.count, "page": page_obj.number, "pageSize": 20,
        "summary": counts, "filters": {"psychologists": [{"id": str(m.psychologist_id), "name": _person_name(m.psychologist)} for m in members],
            "assessments": [{"id": str(row["version__assessment_id"]), "name": row["version__assessment__title"]} for row in assessments],
            "patients": [{"id": str(row["patient_id"]), "name": f"{row['patient__first_name']} {row['patient__last_name']}"} for row in patients]}})


@_private_clinic_endpoint
def clinic_results(request):
    clinic = _manager_clinic(request)
    if not clinic:
        return JsonResponse({"detail": "دسترسی به نمای نتایج کلینیک مجاز نیست."}, status=403)
    base_qs = _clinic_assignment_queryset(clinic).filter(completed_at__isnull=False, submission__isnull=False)
    qs = base_qs
    search = request.GET.get("search", "")[:100].strip()
    if search:
        qs = qs.filter(Q(patient__first_name__icontains=search) | Q(patient__last_name__icontains=search)
            | Q(version__assessment__title__icontains=search) | Q(version__assessment__code__icontains=search))
    for key, lookup in (("psychologist", "owner_id"), ("assessment", "version__assessment_id"), ("patient", "patient_id")):
        value = request.GET.get(key, "")
        if value:
            try:
                value = str(uuid.UUID(value))
            except ValueError:
                return JsonResponse({"detail": "شناسهٔ فیلتر معتبر نیست."}, status=400)
            qs = qs.filter(**{lookup: value})
    if request.GET.get("status", "all") not in {"all", "unavailable"}:
        qs = qs.none()
    for key, lookup in (("from", "completed_at__date__gte"), ("to", "completed_at__date__lte")):
        value = request.GET.get(key, "")
        if value:
            try:
                qs = qs.filter(**{lookup: date.fromisoformat(value)})
            except ValueError:
                return JsonResponse({"detail": "تاریخ فیلتر معتبر نیست."}, status=400)
    ordering = {"oldest": "completed_at", "patient": "patient__last_name"}.get(request.GET.get("sort"), "-completed_at")
    try:
        page = max(1, int(request.GET.get("page", "1")))
    except ValueError:
        return JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400)
    page_obj = Paginator(qs.order_by(ordering, "pk"), 20).get_page(page)
    items = []
    for item in page_obj.object_list:
        patient_name = f"{item.patient.first_name} {item.patient.last_name}"
        items.append({
            "id": str(item.pk), "patientId": str(item.patient_id), "patientName": patient_name,
            "patientInitials": item.patient.first_name[:1] + item.patient.last_name[:1], "patientCode": "",
            "assessmentId": str(item.version.assessment_id), "assessmentName": item.version.assessment.title,
            "assessmentCode": item.version.assessment.code, "completedAt": item.completed_at.isoformat(),
            "analysisStatus": "unavailable", "resultTypeLabel": None,
            "capabilities": {"canViewReport": False, "canViewPatient": True, "canDownloadPdf": False},
            "restrictionReason": "پاسخ‌ها ثبت شده‌اند، اما تحلیل تخصصی این آزمون هنوز در دسترس نیست.",
            "psychologist": {"id": str(item.owner_id), "name": _person_name(item.owner)},
        })
    members = _clinic_members(clinic, active_only=True).select_related("psychologist")
    assessments = base_qs.order_by().values("version__assessment_id", "version__assessment__title").distinct()
    patients = base_qs.order_by().values("patient_id", "patient__first_name", "patient__last_name").distinct()
    return JsonResponse({"items": items, "total": page_obj.paginator.count, "page": page_obj.number, "pageSize": 20,
        "summary": {"completed": base_qs.count(), "ready": 0, "processing": 0, "failed": 0},
        "filters": {"psychologists": [{"id": str(m.psychologist_id), "name": _person_name(m.psychologist)} for m in members],
            "assessments": [{"id": str(row["version__assessment_id"]), "name": row["version__assessment__title"]} for row in assessments],
            "patients": [{"id": str(row["patient_id"]), "name": f"{row['patient__first_name']} {row['patient__last_name']}"} for row in patients]}})


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def overview(request):
    if not _role_ok(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    return JsonResponse(subscription_overview(request.user))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def plans(request):
    if not _role_ok(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    return JsonResponse(plan_catalog(payment_available=_development_payment_enabled()))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def transactions(request):
    if not _role_ok(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    qs = PaymentTransaction.objects.filter(owner=request.user, plan__kind=SubscriptionPlan.Kind.INDIVIDUAL).select_related("plan")
    search = request.GET.get("search", "")[:100].strip()
    if search:
        qs = qs.filter(Q(plan__name__icontains=search) | Q(provider_reference__icontains=search))
    status = request.GET.get("status", "all")
    statuses = {"success": PaymentTransaction.Status.VERIFIED, "failed": PaymentTransaction.Status.FAILED, "pending": PaymentTransaction.Status.PENDING, "cancelled": PaymentTransaction.Status.CANCELLED}
    if status in statuses:
        qs = qs.filter(status=statuses[status])
    plan = request.GET.get("plan", "")
    if plan:
        qs = qs.filter(plan_id=plan)
    sort = request.GET.get("sort", "recent")
    ordering = {"oldest": "created_at", "amountAsc": "amount", "amountDesc": "-amount"}.get(sort, "-created_at")
    qs = qs.order_by(ordering)
    try:
        page = max(1, int(request.GET.get("page", "1")))
    except ValueError:
        return JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400)
    paginator = Paginator(qs, 20)
    page_obj = paginator.get_page(page)
    items = [_transaction_json(item) for item in page_obj.object_list]
    return JsonResponse({"items": items, "total": paginator.count, "page": page_obj.number, "pageSize": 20,
        "filters": {"plans": list(SubscriptionPlan.objects.filter(kind=SubscriptionPlan.Kind.INDIVIDUAL, transactions__owner=request.user).distinct().values("id", "name"))}})


def _transaction_json(item):
    state = {"verified": "success", "failed": "failed", "pending": "pending", "cancelled": "cancelled"}[item.status]
    base_money = {"amount": item.base_amount if item.base_amount is not None else item.amount, "currency": item.currency}
    discount_money = {"amount": item.discount_amount, "currency": item.currency} if item.discount_amount else None
    final_money = {"amount": item.amount, "currency": item.currency}
    plan_name = item.subscription.plan_name_snapshot if item.subscription_id else item.plan.name
    return {"id": str(item.pk), "planId": str(item.plan_id), "planName": plan_name,
        "paidAt": item.verified_at.isoformat() if item.verified_at else None,
        "originalAmount": base_money, "discountAmount": discount_money,
        "finalAmount": final_money if item.status == PaymentTransaction.Status.VERIFIED else None,
        "status": state, "paymentReference": item.provider_reference or None}


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def transaction_detail(request, transaction_id):
    if not _role_ok(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    item = PaymentTransaction.objects.filter(pk=transaction_id, owner=request.user, plan__kind=SubscriptionPlan.Kind.INDIVIDUAL).select_related("plan").first()
    if not item:
        return JsonResponse({"detail": "تراکنش پیدا نشد."}, status=404)
    state = {"verified": "verified", "failed": "failed", "pending": "pending", "cancelled": "cancelled"}[item.status]
    return JsonResponse({**_transaction_json(item), "orderId": str(item.pk), "trackingNumber": item.provider_reference or None, "verificationStatus": state})


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def quote(request, plan_id):
    if not _role_ok(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    plan = SubscriptionPlan.objects.filter(pk=plan_id, kind=SubscriptionPlan.Kind.INDIVIDUAL, visible=True).first()
    if not plan:
        return JsonResponse({"detail": "طرح پیدا نشد."}, status=404)
    if plan.amount is None:
        return JsonResponse({"detail": "قیمت طرح تنظیم نشده است."}, status=503)
    amount = {"amount": plan.amount, "currency": plan.currency}
    payment_available = bool(plan.available and _development_payment_enabled())
    quote_id = signing.dumps({"user": str(request.user.pk), "plan": str(plan.pk), "amount": plan.amount,
        "currency": plan.currency, "duration": plan.duration_months, "name": plan.name,
        "features": plan.features, "capabilities": plan.capabilities,
        "discount_code": "", "discount_amount": 0, "nonce": secrets.token_urlsafe(12)}, salt="ravancheck.dev-payment-quote")
    notices = ["این پیش‌فاکتور از قیمت و واحد پول ثبت‌شده در Django ساخته شده است."]
    if payment_available:
        notices.append("فقط شبیه‌ساز پرداخت محلیِ محیط توسعه فعال است؛ هیچ وجه واقعی جابه‌جا نمی‌شود.")
    else:
        notices.append("پرداخت تا فعال‌شدن ارائه‌دهندهٔ مجاز در دسترس نیست.")
    return JsonResponse({"id": quote_id, "planId": str(plan.pk), "baseAmount": amount, "discountAmount": None,
        "payableAmount": amount, "discountCode": None, "paymentAvailable": payment_available,
        "paymentUnavailableReason": None if payment_available else "ارائه‌دهندهٔ پرداخت در این محیط پیکربندی نشده است.",
        "notices": notices})


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def apply_discount(request):
    if not _role_ok(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    try:
        data = json.loads(request.body)
        plan_id, raw_code = data.get("planId"), data.get("code")
        if not isinstance(raw_code, str) or not isinstance(plan_id, str):
            raise ValueError
    except (json.JSONDecodeError, UnicodeDecodeError, AttributeError, ValueError):
        return JsonResponse({"status": "invalid", "message": "کد یا طرح معتبر نیست.", "quote": None}, status=400)
    plan = SubscriptionPlan.objects.filter(pk=plan_id, kind=SubscriptionPlan.Kind.INDIVIDUAL,
        visible=True, amount__isnull=False).first()
    if not plan:
        return JsonResponse({"status": "notApplicable", "message": "این طرح برای کد تخفیف قابل استفاده نیست.", "quote": None})
    now = timezone.now()
    code = raw_code.strip().upper()[:40]
    discount = DiscountCode.objects.filter(code=code).first()
    if not discount:
        return JsonResponse({"status": "invalid", "message": "کد تخفیف معتبر نیست.", "quote": None})
    if not discount.active or (discount.valid_from and discount.valid_from > now) or (discount.valid_until and discount.valid_until <= now):
        return JsonResponse({"status": "expired", "message": "کد تخفیف در این تاریخ فعال نیست.", "quote": None})
    if not plan.discount_eligible or (discount.eligible_plans.exists() and not discount.eligible_plans.filter(pk=plan.pk).exists()):
        return JsonResponse({"status": "notApplicable", "message": "این کد برای طرح انتخاب‌شده قابل استفاده نیست.", "quote": None})
    if DiscountRedemption.objects.filter(discount=discount, owner=request.user).exists():
        return JsonResponse({"status": "usageLimit", "message": "این کد قبلاً در این حساب استفاده شده است.", "quote": None})
    if discount.max_uses is not None and discount.redemptions.count() >= discount.max_uses:
        return JsonResponse({"status": "usageLimit", "message": "ظرفیت استفاده از این کد تکمیل شده است.", "quote": None})
    if discount.kind == DiscountCode.Kind.FIXED and discount.currency != plan.currency:
        return JsonResponse({"status": "notApplicable", "message": "واحد پول کد با طرح یکسان نیست.", "quote": None})
    raw_amount = plan.amount * discount.value // 100 if discount.kind == DiscountCode.Kind.PERCENT else discount.value
    discount_amount = min(plan.amount, raw_amount)
    payable = plan.amount - discount_amount
    quote_id = signing.dumps({"user": str(request.user.pk), "plan": str(plan.pk), "amount": plan.amount,
        "currency": plan.currency, "duration": plan.duration_months, "name": plan.name,
        "features": plan.features, "capabilities": plan.capabilities, "discount_code": discount.code,
        "discount_amount": discount_amount, "nonce": secrets.token_urlsafe(12)}, salt="ravancheck.dev-payment-quote")
    payment_available = bool(plan.available and _development_payment_enabled())
    quote_data = {"id": quote_id, "planId": str(plan.pk), "baseAmount": {"amount": plan.amount, "currency": plan.currency},
        "discountAmount": {"amount": discount_amount, "currency": plan.currency},
        "payableAmount": {"amount": payable, "currency": plan.currency}, "discountCode": discount.code,
        "paymentAvailable": payment_available,
        "paymentUnavailableReason": None if payment_available else "ارائه‌دهندهٔ پرداخت در این محیط پیکربندی نشده است.",
        "notices": ["مبلغ تخفیف و قیمت نهایی را سرور تعیین کرده است."]}
    return JsonResponse({"status": "applied", "message": "کد تخفیف برای این پیش‌فاکتور اعمال شد.", "quote": quote_data})


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def payment_result(request, reference):
    if not _role_ok(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    item = PaymentTransaction.objects.filter(provider_reference=reference, owner=request.user,
        plan__kind=SubscriptionPlan.Kind.INDIVIDUAL).select_related("plan", "subscription").first()
    if not item:
        return JsonResponse({"detail": "نتیجه پرداخت پیدا نشد."}, status=404)
    state = {"verified": "success", "failed": "failed", "pending": "pending", "cancelled": "cancelled"}[item.status]
    plan_name = item.subscription.plan_name_snapshot if item.subscription_id else item.plan.name
    return JsonResponse({"reference": reference, "status": state,
        "amount": {"amount": item.amount, "currency": item.currency}, "planName": plan_name,
        "paidAt": item.verified_at.isoformat() if item.verified_at else None,
        "activationMessage": "اشتراک تأییدشده است." if item.status == PaymentTransaction.Status.VERIFIED else None,
        "reason": None, "developmentSimulationAvailable": bool(_development_payment_enabled() and item.status == PaymentTransaction.Status.PENDING)})


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def payment_session(request):
    if not _role_ok(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    if not _development_payment_enabled():
        return JsonResponse({"status": "unavailable", "destination": None, "message": "درگاه پرداخت پیکربندی نشده است."}, status=503)
    try:
        data = json.loads(request.body)
        quote_id = data.get("quoteId") if isinstance(data, dict) else None
        quote_data = signing.loads(quote_id, salt="ravancheck.dev-payment-quote", max_age=600)
    except (json.JSONDecodeError, UnicodeDecodeError, signing.BadSignature, TypeError):
        return JsonResponse({"detail": "پیش‌فاکتور نامعتبر یا منقضی است."}, status=400)
    if quote_data.get("user") != str(request.user.pk):
        return JsonResponse({"detail": "این پیش‌فاکتور به این حساب تعلق ندارد."}, status=403)
    plan = SubscriptionPlan.objects.filter(pk=quote_data.get("plan"), kind=SubscriptionPlan.Kind.INDIVIDUAL,
        visible=True, available=True).first()
    if (not plan or plan.amount != quote_data.get("amount") or plan.currency != quote_data.get("currency")
            or plan.duration_months != quote_data.get("duration") or plan.name != quote_data.get("name")
            or plan.features != quote_data.get("features") or plan.capabilities != quote_data.get("capabilities")):
        return JsonResponse({"detail": "قیمت یا وضعیت طرح تغییر کرده است؛ پیش‌فاکتور تازه بگیرید."}, status=409)
    discount_code = quote_data.get("discount_code") or ""
    discount_amount = quote_data.get("discount_amount", 0)
    discount = None
    if not isinstance(discount_amount, int) or discount_amount < 0 or discount_amount > plan.amount:
        return JsonResponse({"detail": "مبلغ تخفیف پیش‌فاکتور معتبر نیست."}, status=400)
    if discount_code:
        discount = DiscountCode.objects.filter(code=discount_code, active=True).first()
        now = timezone.now()
        if (not discount or (discount.valid_from and discount.valid_from > now)
                or (discount.valid_until and discount.valid_until <= now)
                or not plan.discount_eligible
                or (discount.eligible_plans.exists() and not discount.eligible_plans.filter(pk=plan.pk).exists())
                or DiscountRedemption.objects.filter(discount=discount, owner=request.user).exists()
                or (discount.max_uses is not None and discount.redemptions.count() >= discount.max_uses)):
            return JsonResponse({"detail": "کد تخفیف دیگر قابل استفاده نیست؛ پیش‌فاکتور را تازه کنید."}, status=409)
        expected = min(plan.amount, plan.amount * discount.value // 100 if discount.kind == DiscountCode.Kind.PERCENT else discount.value)
        if expected != discount_amount or (discount.kind == DiscountCode.Kind.FIXED and discount.currency != plan.currency):
            return JsonResponse({"detail": "قواعد کد تخفیف تغییر کرده است؛ پیش‌فاکتور تازه بگیرید."}, status=409)
    elif discount_amount:
        return JsonResponse({"detail": "پیش‌فاکتور بدون کد تخفیف مبلغ ناسازگار دارد."}, status=400)
    fingerprint = hashlib.sha256(quote_id.encode("utf-8")).hexdigest()
    existing = PaymentTransaction.objects.filter(owner=request.user, provider="development", quote_fingerprint=fingerprint).select_related("subscription").first()
    if existing:
        if existing.status in {PaymentTransaction.Status.FAILED, PaymentTransaction.Status.CANCELLED}:
            return JsonResponse({"detail": "این پیش‌فاکتور قبلاً مصرف شده است؛ پیش‌فاکتور تازه بگیرید."}, status=409)
        return JsonResponse({"orderId": str(existing.subscription_id), "status": "ready",
            "destination": f"/dashboard/payment/result?reference={existing.provider_reference}",
            "message": "جلسهٔ پرداخت موجود بازیابی شد؛ سفارش تکراری ساخته نشد."})
    reference = secrets.token_urlsafe(24)
    now = timezone.now()
    try:
        with transaction.atomic():
            # Snapshot plan terms at order creation so later admin edits cannot change this order.
            subscription = Subscription.objects.create(owner=request.user, plan=plan, status=Subscription.Status.PENDING)
            PaymentTransaction.objects.create(owner=request.user, plan=plan, subscription=subscription,
                amount=plan.amount - discount_amount, base_amount=plan.amount, discount_amount=discount_amount or None,
                discount_code_snapshot=discount.code if discount else "",
                currency=plan.currency, discount_code=discount, provider="development", provider_reference=reference,
                quote_fingerprint=fingerprint)
    except IntegrityError:
        existing = PaymentTransaction.objects.filter(owner=request.user, provider="development", quote_fingerprint=fingerprint).select_related("subscription").first()
        if not existing or existing.status in {PaymentTransaction.Status.FAILED, PaymentTransaction.Status.CANCELLED}:
            return JsonResponse({"detail": "پیش‌فاکتور قابل مصرف نیست؛ یک پیش‌فاکتور تازه بگیرید."}, status=409)
        return JsonResponse({"orderId": str(existing.subscription_id), "status": "ready",
            "destination": f"/dashboard/payment/result?reference={existing.provider_reference}",
            "message": "جلسهٔ پرداخت موجود بازیابی شد؛ سفارش تکراری ساخته نشد."})
    return JsonResponse({"orderId": str(subscription.pk), "status": "ready",
        "destination": f"/dashboard/payment/result?reference={reference}",
        "message": "جلسهٔ پرداخت آزمایشی محلی ساخته شد؛ اشتراک هنوز فعال نیست."})


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def development_payment_complete(request, reference):
    if not _role_ok(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    if not _development_payment_enabled():
        return JsonResponse({"detail": "شبیه‌ساز پرداخت فقط در محیط توسعه فعال است."}, status=503)
    try:
        payload = json.loads(request.body)
        outcome = payload.get("outcome") if isinstance(payload, dict) else None
    except (json.JSONDecodeError, UnicodeDecodeError):
        outcome = None
    if outcome not in {"success", "failed", "cancelled"}:
        return JsonResponse({"detail": "نتیجهٔ شبیه‌سازی معتبر نیست."}, status=400)
    with transaction.atomic():
        User.objects.select_for_update().get(pk=request.user.pk)
        item = PaymentTransaction.objects.select_for_update(of=("self",)).filter(owner=request.user, provider="development",
            provider_reference=reference, plan__kind=SubscriptionPlan.Kind.INDIVIDUAL).select_related("plan", "subscription").first()
        if not item:
            return JsonResponse({"detail": "تراکنش آزمایشی پیدا نشد."}, status=404)
        if item.status == PaymentTransaction.Status.PENDING:
            if outcome == "success":
                discount = None
                if item.discount_amount:
                    # Serialize all redemptions of this code and enforce limits at commit time.
                    discount = DiscountCode.objects.select_for_update().filter(pk=item.discount_code_id, active=True).first()
                    now = timezone.now()
                    if (not discount or (discount.valid_from and discount.valid_from > now)
                            or (discount.valid_until and discount.valid_until <= now)
                            or DiscountRedemption.objects.filter(discount=discount, owner=request.user).exists()
                            or (discount.max_uses is not None and discount.redemptions.count() >= discount.max_uses)):
                        return JsonResponse({"detail": "اطلاعات کد تخفیف سفارش در دسترس نیست."}, status=409)
                now = timezone.now()
                # Renewal starts after any currently paid individual period; a new checkout
                # must never overlap and silently discard the remainder of an active term.
                paid_through = Subscription.objects.filter(owner=request.user, status=Subscription.Status.ACTIVE,
                    starts_at__lte=now, ends_at__gt=now).exclude(pk=item.subscription_id).aggregate(value=Max("ends_at"))["value"]
                anchor = paid_through or now
                end_date = add_calendar_months(timezone.localtime(anchor).date(), item.subscription.duration_months_snapshot)
                end = timezone.make_aware(datetime.combine(end_date, time.min), timezone.get_current_timezone())
                item.subscription.starts_at = anchor
                item.subscription.ends_at = end
                item.subscription.status = Subscription.Status.ACTIVE
                item.subscription.save(update_fields=("starts_at", "ends_at", "status"))
                item.status = PaymentTransaction.Status.VERIFIED
                item.verified_at = now
                if discount:
                    DiscountRedemption.objects.create(discount=discount, owner=request.user, transaction=item)
            else:
                item.status = PaymentTransaction.Status.FAILED if outcome == "failed" else PaymentTransaction.Status.CANCELLED
                item.subscription.status = Subscription.Status.CANCELLED
                item.subscription.save(update_fields=("status",))
            item.save(update_fields=("status", "verified_at"))
    state = {"verified": "success", "failed": "failed", "pending": "pending", "cancelled": "cancelled"}[item.status]
    plan_name = item.subscription.plan_name_snapshot if item.subscription_id else item.plan.name
    return JsonResponse({"reference": reference, "status": state,
        "amount": {"amount": item.amount, "currency": item.currency}, "planName": plan_name,
        "paidAt": item.verified_at.isoformat() if item.verified_at else None,
        "activationMessage": "اشتراک آزمایشی محلی فعال شد." if item.status == PaymentTransaction.Status.VERIFIED else None,
        "reason": "هیچ پرداخت واقعی انجام نشده است؛ این فقط شبیه‌ساز توسعه است.",
        "developmentSimulationAvailable": bool(_development_payment_enabled() and item.status == PaymentTransaction.Status.PENDING)})
