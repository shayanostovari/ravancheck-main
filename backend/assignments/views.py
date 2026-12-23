import hashlib
import json
import secrets
import uuid
from datetime import date, timedelta
from urllib.parse import urlparse

from django.conf import settings
from core.decorators import api_login_required
from django.core import signing
from django.core.paginator import Paginator
from django.db import IntegrityError, transaction
from django.db.models import Count, F, Q
from django.http import FileResponse, HttpResponse, JsonResponse
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.cache import cache_control
from django.views.decorators.csrf import csrf_exempt, csrf_protect
from django.views.decorators.http import require_GET, require_POST

from accounts.models import User
from assessments.models import Assessment, AssessmentVersion, Question, QuestionOption, version_is_assignable
from assessments.media import inspect_assessment_image
from organizations.services import capabilities_for_user, effective_entitlement, status_and_result_window
from patients.models import Patient
from notifications.services import queue_assignment_completed

from .models import Assignment, AssignmentSubmission, TokenAccessWindow

RUNNER_MEDIA_SALT = "assignments.runner-media-v1"
RUNNER_MEDIA_MAX_AGE_SECONDS = 24 * 60 * 60
RUNNER_MEDIA_REQUEST_LIMIT = 240


def _private(response):
    response["Cache-Control"] = "private, no-store, no-cache, must-revalidate"
    response["Referrer-Policy"] = "no-referrer"
    response["X-Robots-Tag"] = "noindex, nofollow, noarchive"
    return response


def _psychologist(request):
    return bool(request.user.is_authenticated and request.user.is_active and request.user.role == User.Role.PSYCHOLOGIST)


def _token_hash(token):
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _by_token(token):
    if not isinstance(token, str) or not 24 <= len(token) <= 128:
        return None
    return Assignment.objects.select_related("patient", "owner", "version__assessment").filter(token_hash=_token_hash(token)).first()


def _consume_token_request(assignment, endpoint, limit):
    """Use a shared database bucket so workers enforce the same token limit."""
    now = timezone.now()
    with transaction.atomic():
        bucket, created = TokenAccessWindow.objects.select_for_update().get_or_create(
            assignment=assignment,
            endpoint=endpoint,
            defaults={"window_started_at": now, "request_count": 1},
        )
        if created:
            return True
        if bucket.window_started_at <= now - timedelta(minutes=1):
            bucket.window_started_at = now
            bucket.request_count = 1
            bucket.save(update_fields=("window_started_at", "request_count", "updated_at"))
            return True
        if bucket.request_count >= limit:
            return False
        TokenAccessWindow.objects.filter(pk=bucket.pk).update(request_count=F("request_count") + 1, updated_at=now)
        return True


def _runner_throttled(assignment, endpoint, limit, *, outcome="state"):
    if _consume_token_request(assignment, endpoint, limit):
        return None
    body = {"state": "unavailable", "content": None} if outcome == "state" else {
        "outcome": "temporary_failure", "message": None, "content": None,
    }
    response = _private(JsonResponse(body, status=429))
    response["Retry-After"] = "60"
    return response


def _origin(request=None):
    value = settings.PUBLIC_SITE_URL
    try:
        parsed = urlparse(value)
        if parsed.scheme == "https" and parsed.netloc:
            return value.rstrip("/")
        if settings.DEBUG and parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1"}:
            return value.rstrip("/")
    except (TypeError, ValueError):
        pass
    # In local proxy development, use only a browser Origin explicitly trusted by Django.
    # Never turn an arbitrary Host/Origin header into a bearer-link destination.
    if settings.DEBUG and request is not None:
        candidate = request.headers.get("Origin", "").rstrip("/")
        if candidate and candidate in getattr(settings, "CSRF_TRUSTED_ORIGINS", []):
            parsed = urlparse(candidate)
            if parsed.scheme == "http" and parsed.hostname in {"localhost", "127.0.0.1"}:
                return candidate
    if request is not None:
        try:
            return request.build_absolute_uri("/").rstrip("/")
        except Exception:
            pass
    return ""


def _assignment_json(item, *, url=None, can_view_results=False):
    state = item.state
    assessment = item.version.assessment
    submission = getattr(item, "submission", None) if item.completed_at else None
    has_versioned_submission = bool(
        submission and submission.version_id == item.version_id
    )
    return {
        "id": str(item.pk), "patientId": str(item.patient_id),
        "patientName": f"{item.patient.first_name} {item.patient.last_name}",
        "patientInitials": item.patient.first_name[:1] + item.patient.last_name[:1],
        "assessmentId": str(assessment.pk), "assessmentName": assessment.title, "assessmentCode": assessment.code,
        "assignedAt": item.created_at.isoformat(), "expiresAt": item.expires_at.isoformat(),
        "completedAt": item.completed_at.isoformat() if item.completed_at else None,
        "status": state, "analysisStatus": "unavailable",
        "capabilities": {
            "canCopy": bool(url and state == Assignment.State.PENDING),
            "canViewPatient": True,
            "canViewReport": bool(can_view_results and has_versioned_submission),
        },
        "url": url if state == Assignment.State.PENDING else None,
    }


@api_login_required
@csrf_exempt
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def assignment_list(request):
    if not _psychologist(request):
        return _private(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    result_access = capabilities_for_user(request.user).get("canViewResults", False)
    qs = Assignment.objects.filter(owner=request.user).select_related(
        "patient", "version__assessment", "submission",
    )
    search = request.GET.get("search", "")[:100].strip()
    if search:
        qs = qs.filter(Q(patient__first_name__icontains=search) | Q(patient__last_name__icontains=search) | Q(version__assessment__title__icontains=search) | Q(version__assessment__code__icontains=search))
    status = request.GET.get("status", "all")
    now = timezone.now()
    if status == "completed":
        qs = qs.filter(completed_at__isnull=False)
    elif status == "pending":
        qs = qs.filter(completed_at__isnull=True, revoked_at__isnull=True, expires_at__gt=now)
    elif status == "expired":
        qs = qs.filter(completed_at__isnull=True, revoked_at__isnull=True, expires_at__lte=now)
    elif status == "revoked":
        qs = qs.filter(revoked_at__isnull=False)
    assessment = request.GET.get("assessment", "")
    if assessment:
        qs = qs.filter(version__assessment_id=assessment)
    patient_id = request.GET.get("patientId", "")
    if patient_id:
        qs = qs.filter(patient_id=patient_id)
    for key, lookup in (("from", "created_at__date__gte"), ("to", "created_at__date__lte")):
        value = request.GET.get(key, "")
        if value:
            try:
                qs = qs.filter(**{lookup: date.fromisoformat(value)})
            except ValueError:
                return _private(JsonResponse({"detail": "تاریخ فیلتر معتبر نیست."}, status=400))
    sort = request.GET.get("sort", "recent")
    qs = qs.order_by("created_at" if sort == "oldest" else "expires_at" if sort == "expires" else "-created_at")
    try:
        page = max(1, min(int(request.GET.get("page", "1")), 10000))
    except ValueError:
        return _private(JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400))
    paginator = Paginator(qs, 20)
    page_obj = paginator.get_page(page)
    summary = Assignment.objects.filter(owner=request.user).aggregate(
        total=Count("pk"),
        pending=Count("pk", filter=Q(completed_at__isnull=True, revoked_at__isnull=True, expires_at__gt=now)),
        completed=Count("pk", filter=Q(completed_at__isnull=False)),
        expired=Count("pk", filter=Q(completed_at__isnull=True, revoked_at__isnull=True, expires_at__lte=now)),
    )
    return _private(JsonResponse({
        "items": [_assignment_json(item, can_view_results=result_access) for item in page_obj.object_list], "total": paginator.count,
        "page": page_obj.number, "pageSize": 20,
        "summary": summary,
    }))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def result_list(request):
    if not _psychologist(request):
        return _private(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    if not capabilities_for_user(request.user).get("canViewResults", False):
        return _private(JsonResponse({"detail": "دسترسی به نتایج در این حساب فعال نیست."}, status=403))
    base_qs = Assignment.objects.filter(owner=request.user, completed_at__isnull=False,
        submission__isnull=False, submission__version_id=F("version_id")).select_related("patient", "version__assessment")
    qs = base_qs
    search = request.GET.get("search", "")[:100].strip()
    if search:
        qs = qs.filter(Q(patient__first_name__icontains=search) | Q(patient__last_name__icontains=search)
            | Q(version__assessment__title__icontains=search) | Q(version__assessment__code__icontains=search))
    assessment_id = request.GET.get("assessment", "")
    if assessment_id:
        try:
            assessment_id = str(uuid.UUID(assessment_id))
        except ValueError:
            return _private(JsonResponse({"detail": "شناسهٔ آزمون معتبر نیست."}, status=400))
        qs = qs.filter(version__assessment_id=assessment_id)
    patient_id = request.GET.get("patient", "")
    if patient_id:
        try:
            patient_id = str(uuid.UUID(patient_id))
        except ValueError:
            return _private(JsonResponse({"detail": "شناسهٔ پرونده معتبر نیست."}, status=400))
        qs = qs.filter(patient_id=patient_id)
    status = request.GET.get("status", "all")
    if status not in {"all", "unavailable"}:
        qs = qs.none()
    for key, lookup in (("from", "completed_at__date__gte"), ("to", "completed_at__date__lte")):
        value = request.GET.get(key, "")
        if value:
            try:
                qs = qs.filter(**{lookup: date.fromisoformat(value)})
            except ValueError:
                return _private(JsonResponse({"detail": "تاریخ فیلتر معتبر نیست."}, status=400))
    ordering = {"oldest": "completed_at", "patient": "patient__last_name"}.get(request.GET.get("sort"), "-completed_at")
    try:
        page = max(1, min(int(request.GET.get("page", "1")), 10000))
    except ValueError:
        return _private(JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400))
    page_obj = Paginator(qs.order_by(ordering, "pk"), 20).get_page(page)
    assessments = base_qs.order_by().values("version__assessment_id", "version__assessment__title").distinct()
    patients = base_qs.order_by().values("patient_id", "patient__first_name", "patient__last_name").distinct()
    items = []
    for assignment in page_obj.object_list:
        patient_name = f"{assignment.patient.first_name} {assignment.patient.last_name}"
        assessment = assignment.version.assessment
        items.append({
            "id": str(assignment.pk), "patientId": str(assignment.patient_id), "patientName": patient_name,
            "patientInitials": assignment.patient.first_name[:1] + assignment.patient.last_name[:1],
            "patientCode": "", "assessmentId": str(assessment.pk), "assessmentName": assessment.title,
            "assessmentCode": assessment.code, "completedAt": assignment.completed_at.isoformat(),
            "analysisStatus": "unavailable", "resultTypeLabel": None,
            "capabilities": {"canViewReport": True, "canViewPatient": True, "canDownloadPdf": False},
            "restrictionReason": "پاسخ‌ها ثبت شده‌اند، اما تحلیل تخصصی این آزمون هنوز در دسترس نیست.",
        })
    summary_count = base_qs.count()
    return _private(JsonResponse({
        "items": items, "total": page_obj.paginator.count, "page": page_obj.number, "pageSize": 20,
        "summary": {"completed": summary_count, "ready": 0, "processing": 0, "failed": 0},
        "filters": {
            "assessments": [{"id": str(row["version__assessment_id"]), "name": row["version__assessment__title"]} for row in assessments],
            "patients": [{"id": str(row["patient_id"]), "name": f"{row['patient__first_name']} {row['patient__last_name']}"} for row in patients],
        },
    }))


def _result_assignment(request, assignment_id, *, answers=False):
    """Resolve a submitted result inside the psychologist's scope and current entitlement."""
    if not _psychologist(request):
        return None, _private(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    capabilities = capabilities_for_user(request.user)
    if not capabilities.get("canViewResults", False):
        return None, _private(JsonResponse({"detail": "دسترسی به نتایج در این حساب فعال نیست."}, status=403))
    if answers:
        entitlement = effective_entitlement(request.user)
        status, _ = status_and_result_window(entitlement)
        # Result metadata has the approved three-month grace; submitted answers remain restricted
        # to an active entitlement until the owner explicitly approves historical answer access.
        if status != "active":
            return None, _private(JsonResponse({"detail": "بازبینی پاسخ‌ها فقط با اشتراک فعال مجاز است."}, status=403))
    item = Assignment.objects.filter(
        pk=assignment_id, owner=request.user, completed_at__isnull=False,
        submission__isnull=False, submission__version_id=F("version_id"),
    ).select_related("patient", "version__assessment", "submission").first()
    if not item:
        return None, _private(JsonResponse({"detail": "نتیجه پیدا نشد."}, status=404))
    return item, None


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def result_detail(request, assignment_id):
    item, denied = _result_assignment(request, assignment_id)
    if denied:
        return denied
    assessment = item.version.assessment
    questions = list(item.version.questions.only("pk", "required").all())
    response_map = {
        answer["questionId"]: answer["optionIds"]
        for answer in item.submission.responses.get("answers", [])
        if isinstance(answer, dict) and isinstance(answer.get("questionId"), str)
        and isinstance(answer.get("optionIds"), list)
    } if isinstance(item.submission.responses, dict) else {}
    answered_count = sum(bool(response_map.get(str(question.pk))) for question in questions)
    return _private(JsonResponse({
        "id": str(item.pk), "assessmentId": str(assessment.pk), "assessmentName": assessment.title,
        "assessmentCode": assessment.code, "versionId": str(item.version_id),
        "versionNumber": item.version.number, "versionLabel": str(item.version.number),
        "questionCount": len(questions),
        "assessment": {"id": str(assessment.pk), "name": assessment.title, "code": assessment.code,
            "versionId": str(item.version_id), "versionNumber": item.version.number,
            "versionLabel": str(item.version.number), "questionCount": len(questions)},
        "patient": {"id": str(item.patient_id), "name": f"{item.patient.first_name} {item.patient.last_name}", "code": ""},
        "assignment": {"id": str(item.pk), "status": item.state, "assignedAt": item.created_at.isoformat(),
            "expiresAt": item.expires_at.isoformat(), "completedAt": item.completed_at.isoformat()},
        "submission": {"id": str(item.submission.pk), "status": "submitted",
            "submittedAt": item.submission.submitted_at.isoformat(), "answeredQuestionCount": answered_count,
            "questionCount": len(questions)},
        "completedAt": item.completed_at.isoformat(), "generatedAt": None,
        "analysisStatus": "unavailable", "analysis": None,
        "capabilities": {"canViewReport": True, "canDownloadPdf": False,
            "canViewAnswers": status_and_result_window(effective_entitlement(request.user))[0] == "active",
            "canViewPatient": True},
        "restriction": None,
    }))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def result_answers(request, assignment_id):
    item, denied = _result_assignment(request, assignment_id, answers=True)
    if denied:
        return denied
    raw_answers = item.submission.responses.get("answers", []) if isinstance(item.submission.responses, dict) else []
    selected = {
        answer["questionId"]: answer["optionIds"]
        for answer in raw_answers if isinstance(answer, dict) and isinstance(answer.get("questionId"), str)
        and isinstance(answer.get("optionIds"), list)
    }
    questions = list(item.version.questions.prefetch_related("options").order_by("order", "source_position"))
    question_count = len(questions)
    answered_count = sum(bool(selected.get(str(question.pk))) for question in questions)
    search = request.GET.get("search", "")[:100].strip()
    if search:
        lowered = search.casefold()
        matches = []
        for question in questions:
            position_match = search.isdecimal() and search.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")) in {str(question.source_position + 1), str(question.order)}
            id_match = str(question.pk).casefold() == lowered
            if position_match or id_match or lowered in question.text.casefold():
                matches.append(question)
        questions = matches
    try:
        page = max(1, min(int(request.GET.get("page", "1")), 10000))
    except ValueError:
        return _private(JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400))
    page_obj = Paginator(questions, 20).get_page(page)
    items = []
    for question in page_obj.object_list:
        question_id = str(question.pk)
        option_ids = selected.get(question_id, [])
        selected_options = []
        for option in question.options.all():
            if str(option.pk) not in option_ids:
                continue
            option_media = reverse("result-answer-option-media", kwargs={"assignment_id": item.pk, "question_id": question.pk, "option_id": option.pk}) if option.image else None
            selected_options.append({"id": str(option.pk), "text": option.label or "", "imageUrl": option_media, "imageAlt": option.image_alt or "تصویر گزینه"})
        question_media = reverse("result-answer-question-media", kwargs={"assignment_id": item.pk, "question_id": question.pk}) if question.image else None
        items.append({
            "number": question.source_position + 1, "questionId": question_id, "order": question.order,
            "sourcePosition": question.source_position, "question": question.text or "",
            "kind": {Question.Type.MULTIPLE: "multiple", Question.Type.IMAGE: "image"}.get(question.type, "single"),
            "answers": [option["text"] for option in selected_options if option["text"]],
            "selectedOptions": selected_options, "imageUrl": question_media,
            "imageAlt": question.image_alt or "تصویر پرسش", "required": question.required,
        })
    return _private(JsonResponse({"items": items, "total": len(questions), "page": page_obj.number,
        "pageSize": 20, "questionCount": question_count, "answeredCount": answered_count}))


def _result_answer_media(request, assignment_id, question_id, option_id=None):
    item, denied = _result_assignment(request, assignment_id, answers=True)
    if denied:
        return denied
    question = Question.objects.filter(pk=question_id, version_id=item.version_id).first()
    if not question:
        return _private(HttpResponse(status=404))
    image = question.image if option_id is None else None
    if option_id is not None:
        option = QuestionOption.objects.filter(pk=option_id, question=question).first()
        if not option or question.type != Question.Type.IMAGE:
            return _private(HttpResponse(status=404))
        response_data = item.submission.responses if isinstance(item.submission.responses, dict) else {}
        selected_ids = next((row.get("optionIds", []) for row in response_data.get("answers", [])
            if isinstance(row, dict) and row.get("questionId") == str(question.pk)), [])
        if not isinstance(selected_ids, list) or str(option.pk) not in selected_ids:
            return _private(HttpResponse(status=404))
        image = option.image
    if not image or not image.name:
        return _private(HttpResponse(status=404))
    try:
        details = inspect_assessment_image(image)
        source = image.open("rb")
    except (OSError, ValueError):
        return _private(HttpResponse(status=404))
    response = FileResponse(source, content_type=details.content_type)
    response["Content-Disposition"] = f'inline; filename="answer-image.{details.extension}"'
    response["X-Content-Type-Options"] = "nosniff"
    return _private(response)


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def result_answer_question_media(request, assignment_id, question_id):
    return _result_answer_media(request, assignment_id, question_id)


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def result_answer_option_media(request, assignment_id, question_id, option_id):
    return _result_answer_media(request, assignment_id, question_id, option_id)


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def result_comparison(request, patient_id):
    if not _psychologist(request):
        return _private(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    capabilities = capabilities_for_user(request.user)
    if not capabilities.get("canCompareResults", False) or not capabilities.get("canViewResults", False):
        return _private(JsonResponse({"detail": "مقایسه نتایج برای این حساب فعال نیست."}, status=403))
    patient = Patient.objects.filter(pk=patient_id, owner=request.user).first()
    if not patient:
        return _private(JsonResponse({"detail": "پرونده پیدا نشد."}, status=404))
    assignments = Assignment.objects.filter(owner=request.user, patient=patient,
        completed_at__isnull=False, submission__isnull=False, submission__version_id=F("version_id")) \
        .select_related("version__assessment").order_by("completed_at", "pk")
    grouped = {}
    for item in assignments:
        assessment = item.version.assessment
        row = grouped.setdefault(str(assessment.pk), {
            "assessmentId": str(assessment.pk), "name": assessment.title, "code": assessment.code,
            "scoreKindLabel": None, "comparable": False,
            "unavailableReason": "تحلیل و فرادادهٔ سازگاری علمی برای این ارسال‌ها در سامانه موجود نیست.",
            "notes": [], "limitations": ["نسخه‌های یک آزمون بدون فرادادهٔ معتبر سازگاری با هم مقایسه نمی‌شوند."],
            "scales": [], "results": [],
        })
        row["results"].append({
            "resultId": str(item.pk), "completedAt": item.completed_at.isoformat(),
            "formVersion": str(item.version.number), "compatible": False,
            "incompatibilityReason": "سازگاری این نسخه برای مقایسه از سوی سامانه تأیید نشده است.",
            "values": {},
        })
    return _private(JsonResponse({
        "patient": {"id": str(patient.pk), "name": f"{patient.first_name} {patient.last_name}",
            "code": "", "initials": patient.first_name[:1] + patient.last_name[:1]},
        "canCompare": True, "restriction": None, "instruments": list(grouped.values()),
    }))


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True)
def assignment_create(request):
    if not _psychologist(request):
        return _private(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    if not capabilities_for_user(request.user)["canCreateAssessment"]:
        return _private(JsonResponse({"detail": "مجوز ساخت ارجاع در اشتراک فعلی فعال نیست."}, status=403))
    try:
        data = json.loads(request.body)
        patient_id, assessment_id = data.get("patientId"), data.get("assessmentId")
        patient = Patient.objects.get(pk=patient_id, owner=request.user)
        assessment = Assessment.objects.get(pk=assessment_id, published=True)
    except (json.JSONDecodeError, UnicodeDecodeError, AttributeError, Patient.DoesNotExist, Assessment.DoesNotExist, ValueError, TypeError):
        return _private(JsonResponse({"detail": "پرونده یا آزمون منتشرشده معتبر نیست."}, status=404))
    version = assessment.current_version
    # This gate remains false for every importer-created version until separate approval.
    if not version or not version_is_assignable(version):
        return _private(JsonResponse({"detail": "اجرای این نسخه هنوز از سوی مالک سامانه مجاز نشده است."}, status=403))
    token = secrets.token_urlsafe(32)
    now = timezone.now()
    ttl = max(1, min(int(getattr(settings, "ASSESSMENT_LINK_TTL_HOURS", 24)), 168))
    item = Assignment.objects.create(owner=request.user, patient=patient, version=version,
        token_hash=_token_hash(token), expires_at=now + timedelta(hours=ttl))
    link = f"{_origin(request)}/assessment/{token}" if _origin(request) else None
    return _private(JsonResponse(_assignment_json(item, url=link), status=201))


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True)
def assignment_revoke(request, assignment_id):
    if not _psychologist(request):
        return _private(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    item = Assignment.objects.filter(pk=assignment_id, owner=request.user).first()
    if not item:
        return _private(JsonResponse({"detail": "ارجاع پیدا نشد."}, status=404))
    if item.state == Assignment.State.PENDING:
        item.revoked_at = timezone.now()
        item.save(update_fields=("revoked_at",))
    return _private(JsonResponse(_assignment_json(item)))


def _status_payload(item):
    return item.state if item else "invalid"


def _runner_media_asset(item, question=None, *, kind, option=None):
    if kind == "cover":
        image, alt = item.version.cover, item.version.cover_alt
        question_id = None
    elif kind == "question" and question is not None:
        image, alt = question.image, question.image_alt
        question_id = str(question.pk)
    elif kind == "option" and question is not None and option is not None:
        image, alt = option.image, option.image_alt
        question_id = str(question.pk)
    else:
        return None
    if not image or not image.name:
        return None
    grant = signing.dumps({
        "assignment": str(item.pk),
        "version": str(item.version_id),
        "question": question_id,
        "kind": kind,
        "option": str(option.pk) if option else None,
    }, salt=RUNNER_MEDIA_SALT, compress=True)
    fallback_alt = {"cover": "جلد آزمون", "question": "تصویر سؤال", "option": "تصویر گزینه"}[kind]
    return {
        "url": reverse("runner-media", kwargs={"signed_ref": grant}),
        "alt": alt or fallback_alt,
        "width": None,
        "height": None,
    }


@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def runner_media(request, signed_ref):
    try:
        grant = signing.loads(signed_ref, salt=RUNNER_MEDIA_SALT, max_age=RUNNER_MEDIA_MAX_AGE_SECONDS)
    except signing.BadSignature:
        return _private(HttpResponse(status=404))
    if not isinstance(grant, dict) or set(grant) != {"assignment", "version", "question", "kind", "option"}:
        return _private(HttpResponse(status=404))
    if not all(isinstance(grant.get(key), str) for key in ("assignment", "version", "kind")):
        return _private(HttpResponse(status=404))

    item = Assignment.objects.select_related("version").filter(
        pk=grant["assignment"], version_id=grant["version"],
    ).first()
    if not item or item.state != Assignment.State.PENDING:
        return _private(HttpResponse(status=404))
    if grant["kind"] == "cover" and grant["question"] is None and grant["option"] is None:
        image = item.version.cover
    elif grant["kind"] in {"question", "option"} and isinstance(grant["question"], str):
        question = Question.objects.filter(pk=grant["question"], version_id=item.version_id).first()
        if not question:
            return _private(HttpResponse(status=404))
        if grant["kind"] == "question" and grant["option"] is None:
            image = question.image
        elif grant["kind"] == "option" and isinstance(grant["option"], str) and question.type == Question.Type.IMAGE:
            option = QuestionOption.objects.filter(pk=grant["option"], question=question).first()
            if not option:
                return _private(HttpResponse(status=404))
            image = option.image
        else:
            return _private(HttpResponse(status=404))
    else:
        return _private(HttpResponse(status=404))
    if not image or not image.name:
        return _private(HttpResponse(status=404))

    throttled = _runner_throttled(item, TokenAccessWindow.Endpoint.MEDIA, RUNNER_MEDIA_REQUEST_LIMIT)
    if throttled:
        return throttled
    try:
        details = inspect_assessment_image(image)
        source = image.open("rb")
    except (OSError, ValueError):
        return _private(HttpResponse(status=404))
    response = FileResponse(source, content_type=details.content_type)
    response["Content-Disposition"] = f'inline; filename="stimulus.{details.extension}"'
    response["X-Content-Type-Options"] = "nosniff"
    return _private(response)


@csrf_exempt
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def runner_status(request, token):
    item = _by_token(token)
    if item:
        throttled = _runner_throttled(item, TokenAccessWindow.Endpoint.STATUS, 60)
        if throttled:
            return throttled
    return _private(JsonResponse({"state": _status_payload(item)}))


@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def runner_open(request, token):
    item = _by_token(token)
    if item:
        throttled = _runner_throttled(item, TokenAccessWindow.Endpoint.OPEN, 30)
        if throttled:
            return throttled
    if not item:
        return _private(JsonResponse({"state": "invalid", "content": None}))
    state = item.state
    if state != Assignment.State.PENDING:
        return _private(JsonResponse({"state": state, "content": None}))
    version = item.version
    if not version_is_assignable(version):
        return _private(JsonResponse({"state": "unavailable", "content": None}))
    questions = list(version.questions.prefetch_related("options").order_by("order", "source_position"))
    if not questions:
        return _private(JsonResponse({"state": "unavailable", "content": None}))
    return _private(JsonResponse({
        "state": "valid", "content": None,
        "assessment": {
            "versionId": str(version.pk), "titleFa": version.assessment.title,
            "titleEn": version.assessment.english_title or None, "description": version.assessment.description or None,
            "instructions": version.instructions or version.assessment.instructions or None,
            "estimatedMinutes": version.assessment.estimated_duration_minutes, "questionCount": len(questions), "cover": _runner_media_asset(item, kind="cover"), "notices": [],
            "questions": [{
                "id": str(question.pk), "type": question.type, "text": question.text or None,
                "instructions": question.instructions or None,
                "image": _runner_media_asset(item, question, kind="question"), "required": question.required,
                "order": question.order, "selectionMin": question.selection_min, "selectionMax": question.selection_max,
                "presentation": None,
                "options": [{"id": str(option.pk), "label": option.label or None,
                             "image": _runner_media_asset(item, question, kind="option", option=option)
                                 if question.type == Question.Type.IMAGE else None,
                             "order": option.order}
                            for option in question.options.all()],
            } for question in questions],
        },
    }))


def _validate_responses(item, data):
    if not isinstance(data, dict) or set(data) != {"versionId", "answers"} or data.get("versionId") != str(item.version_id) or not isinstance(data.get("answers"), list):
        return None
    ordered_questions = list(item.version.questions.prefetch_related("options").order_by("order", "source_position"))
    questions = {str(q.pk): q for q in ordered_questions}
    answers = {}
    for answer in data["answers"]:
        if not isinstance(answer, dict) or set(answer) != {"questionId", "optionIds"}:
            return None
        qid, option_ids = answer["questionId"], answer["optionIds"]
        if not isinstance(qid, str) or qid not in questions or qid in answers or not isinstance(option_ids, list):
            return None
        if not all(isinstance(option_id, str) for option_id in option_ids) or len(option_ids) != len(set(option_ids)):
            return None
        question = questions[qid]
        allowed = {str(option.pk) for option in question.options.all()}
        if not set(option_ids) <= allowed:
            return None
        if question.type != Question.Type.MULTIPLE and len(option_ids) > 1:
            return None
        if question.required and not option_ids:
            return None
        if question.selection_min is not None and len(option_ids) < question.selection_min:
            return None
        if question.selection_max is not None and len(option_ids) > question.selection_max:
            return None
        answers[qid] = option_ids
    for qid, question in questions.items():
        if question.required and qid not in answers:
            return None
    # Store only versioned identifiers; no clinical calculation is performed.
    return {"versionId": str(item.version_id), "answers": [{"questionId": str(question.pk), "optionIds": answers[str(question.pk)]} for question in ordered_questions if str(question.pk) in answers]}


@csrf_exempt
@require_POST
@cache_control(private=True, no_store=True)
def runner_submit(request, token):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        data = None
    try:
        token_digest = _token_hash(token)
    except (AttributeError, UnicodeEncodeError):
        token_digest = ""
    known_assignment = Assignment.objects.filter(token_hash=token_digest).first() if token_digest else None
    if known_assignment:
        throttled = _runner_throttled(known_assignment, TokenAccessWindow.Endpoint.SUBMIT, 10, outcome="submit")
        if throttled:
            return throttled
    try:
        with transaction.atomic():
            item = Assignment.objects.select_for_update().filter(token_hash=token_digest).first()
            if not item:
                return _private(JsonResponse({"outcome": "invalid", "message": None, "content": None}))
            if item.state == Assignment.State.EXPIRED:
                return _private(JsonResponse({"outcome": "expired", "message": None, "content": None}))
            if item.state in {Assignment.State.COMPLETED, Assignment.State.REVOKED}:
                return _private(JsonResponse({"outcome": "completed" if item.completed_at else "invalid", "message": None, "content": None}))
            if not version_is_assignable(item.version):
                return _private(JsonResponse({"outcome": "invalid", "message": None, "content": None}))
            responses = _validate_responses(item, data)
            if responses is None:
                return _private(JsonResponse({"outcome": "validation_error", "message": "پاسخ‌ها با نسخهٔ ارجاع سازگار نیستند.", "content": None}, status=400))
            AssignmentSubmission.objects.create(assignment=item, version=item.version, responses=responses)
            item.completed_at = timezone.now()
            item.save(update_fields=("completed_at",))
            queue_assignment_completed(item)
    except IntegrityError:
        return _private(JsonResponse({"outcome": "completed", "message": None, "content": None}))
    return _private(JsonResponse({"outcome": "accepted", "message": None, "content": None}))
