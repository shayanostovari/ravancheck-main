from datetime import timedelta

from core.decorators import api_login_required
from django.db.models import Count, Q
from django.http import JsonResponse
from django.db.models.functions import TruncDate
from django.views.decorators.cache import cache_control
from django.views.decorators.http import require_GET
from django.utils import timezone

from accounts.models import User
from assignments.models import Assignment
from content.models import DashboardEditorial
from organizations.services import subscription_overview
from patients.models import Patient


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def psychologist_overview(request):
    user = request.user
    if user.role != User.Role.PSYCHOLOGIST or not user.is_active:
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    sub = subscription_overview(user)["current"]
    can_view_results = sub["capabilities"]["canViewResults"]
    editorial = DashboardEditorial.objects.filter(audience=DashboardEditorial.Audience.PSYCHOLOGIST).first()
    patient_rows = list(
        Patient.objects.filter(owner=user)
        .annotate(assignment_count=Count("assignments", filter=Q(assignments__owner=user), distinct=True))
        .order_by("-created_at")[:8]
    )
    patients = [{
        "id": str(item.pk), "name": item.first_name + " " + item.last_name,
        "initials": item.first_name[:1] + item.last_name[:1], "code": str(item.pk)[:8].upper(),
        "registeredAt": item.created_at.isoformat(), "assessmentCount": item.assignment_count,
    } for item in patient_rows]
    now = timezone.now()
    owned_assignments = Assignment.objects.filter(owner=user).select_related("patient", "version__assessment")
    counts = owned_assignments.aggregate(
        completed=Count("pk", filter=Q(completed_at__isnull=False, revoked_at__isnull=True)),
        pending=Count("pk", filter=Q(completed_at__isnull=True, revoked_at__isnull=True, expires_at__gt=now)),
    )
    today = timezone.localdate()
    week_start = today - timedelta(days=6)
    assigned_by_day = {
        row["day"]: row["count"]
        for row in owned_assignments.filter(created_at__date__gte=week_start, created_at__date__lte=today)
        .annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(count=Count("pk"))
    }
    completed_by_day = {
        row["day"]: row["count"]
        for row in owned_assignments.filter(
            completed_at__isnull=False, revoked_at__isnull=True,
            completed_at__date__gte=week_start, completed_at__date__lte=today,
        )
        .annotate(day=TruncDate("completed_at"))
        .values("day")
        .annotate(count=Count("pk"))
    }
    weekday_names = ("دوشنبه", "سه‌شنبه", "چهارشنبه", "پنجشنبه", "جمعه", "شنبه", "یکشنبه")
    activity = [{
        "label": weekday_names[day.weekday()],
        "assigned": assigned_by_day.get(day, 0),
        "completed": completed_by_day.get(day, 0),
    } for offset in range(7) if (day := week_start + timedelta(days=offset)) <= today]
    assignment_rows = owned_assignments.select_related("submission").order_by("-created_at")[:10]
    assignments = [{
        "id": str(item.pk),
        "patientId": str(item.patient_id),
        "patientName": f"{item.patient.first_name} {item.patient.last_name}",
        "patientInitials": item.patient.first_name[:1] + item.patient.last_name[:1],
        "assessmentName": item.version.assessment.title,
        "assessmentCode": item.version.assessment.code,
        "assignedAt": item.created_at.isoformat(),
        "completedAt": item.completed_at.isoformat() if item.completed_at else None,
        "status": item.state,
        "analysisStatus": "unavailable",
        "capabilities": {
            "canCopy": False,
            "canViewPatient": True,
            "canViewReport": bool(
                can_view_results and item.completed_at and getattr(item, "submission", None)
                and item.submission.version_id == item.version_id
            ),
        },
        "url": None,
    } for item in assignment_rows]
    return JsonResponse({
        "content": {
            "welcomeText": editorial.welcome_text if editorial else None,
            "helpText": editorial.help_text if editorial else None,
            "announcements": editorial.announcements if editorial and isinstance(editorial.announcements, list) else [],
            "pageDescriptions": editorial.page_descriptions if editorial and isinstance(editorial.page_descriptions, dict) else {},
            "sections": editorial.sections if editorial and isinstance(editorial.sections, list) else [],
        },
        "profile": {
            "name": " ".join(part for part in (user.first_name, user.last_name) if part).strip() or user.mobile,
            "initials": (user.first_name[:1] + user.last_name[:1]) or user.mobile[-2:],
            "accountLabel": "روان‌شناس", "role": "psychologist",
        },
        "capabilities": {
            "canAssign": sub["capabilities"]["canCreateAssessment"],
            "canViewPatients": True, "canViewReports": False,
            "canViewResults": can_view_results,
            "canRegisterPatient": sub["capabilities"]["canRegisterPatient"],
            "canEditPatient": sub["capabilities"]["canEditPatient"],
            "canUploadDocuments": sub["capabilities"]["canUploadDocuments"],
        },
        "statistics": {
            "patients": Patient.objects.filter(owner=user).count(),
            "completed": counts["completed"],
            "pending": counts["pending"],
        },
        "subscription": {
            "name": sub["plan"]["name"] if sub["plan"] else "بدون اشتراک",
            "status": sub["status"],
            "remainingDays": sub["remainingDays"], "startsAt": sub["activatedAt"], "expiresAt": sub["expiresAt"],
            "progressPercent": sub["progressPercent"], "accessMessage": sub["accessMessage"],
        },
        # Assignment records and completion metadata are real; clinical analysis remains unavailable.
        "activity": activity, "assignments": assignments, "patients": patients,
    })
