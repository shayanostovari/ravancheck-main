import json
import re

from core.decorators import api_login_required
from django.core.exceptions import ValidationError
from django.db.models import Count, Max, Q
from django.http import FileResponse, JsonResponse
from django.views.decorators.cache import cache_control
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_http_methods, require_POST

from accounts.models import User
from accounts.normalization import normalize_iranian_mobile
from organizations.services import capabilities_for_user
from .models import Patient, PatientDocument


def _role_required(request):
    return bool(request.user.is_authenticated and request.user.is_active and request.user.role == User.Role.PSYCHOLOGIST)


def _patient_json(patient):
    return {"id": str(patient.pk), "firstName": patient.first_name, "lastName": patient.last_name,
        "initials": (patient.first_name[:1] + patient.last_name[:1]), "mobile": patient.mobile,
        "code": str(patient.pk)[:8].upper(), "registeredAt": patient.created_at.isoformat(),
        "assessmentCount": getattr(patient, "assessment_count", 0),
        "completedCount": getattr(patient, "completed_assignment_count", 0),
        "lastActivityAt": getattr(patient, "last_assignment_activity", None).isoformat()
            if getattr(patient, "last_assignment_activity", None) else None,
        "demographics": patient.demographics}


def _patients_with_activity(queryset):
    return queryset.annotate(
        assessment_count=Count("assignments"),
        completed_assignment_count=Count(
            "assignments", filter=Q(assignments__completed_at__isnull=False),
        ),
        last_assignment_activity=Max("assignments__completed_at"),
    )


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def patients(request):
    if not _role_required(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    qs = _patients_with_activity(Patient.objects.filter(owner=request.user))
    search = request.GET.get("search", "")[:100].strip()
    if search:
        qs = qs.filter(Q(first_name__icontains=search) | Q(last_name__icontains=search) | Q(mobile__contains=search))
    sort = request.GET.get("sort", "recent")
    qs = qs.order_by("last_name", "first_name") if sort == "name" else qs.order_by("-updated_at", "-created_at")
    try:
        page = max(1, min(int(request.GET.get("page", "1")), 10000))
    except ValueError:
        return JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400)
    total, size = qs.count(), 20
    rows = qs[(page - 1) * size:page * size]
    return JsonResponse({"items": [_patient_json(item) for item in rows], "total": total, "page": page, "pageSize": size})


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def patient_detail(request, patient_id):
    if not _role_required(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    try:
        patient = _patients_with_activity(Patient.objects.filter(pk=patient_id, owner=request.user)).get()
    except (Patient.DoesNotExist, ValidationError, ValueError):
        return JsonResponse({"detail": "پرونده پیدا نشد."}, status=404)
    response = JsonResponse(_patient_json(patient))
    response["Referrer-Policy"] = "no-referrer"
    return response


def _read_input(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return None
    if not isinstance(data, dict):
        return None
    first, last = data.get("firstName"), data.get("lastName")
    demographics = data.get("demographics", {})
    if not isinstance(first, str) or not first.strip() or len(first.strip()) > 100:
        return None
    if not isinstance(last, str) or not last.strip() or len(last.strip()) > 100:
        return None
    if not isinstance(demographics, dict) or demographics:
        # Optional demographic keys remain disabled until the owner configures an approved schema.
        return None
    try:
        mobile = normalize_iranian_mobile(data.get("mobile", ""))
    except (ValueError, TypeError):
        return None
    return first.strip(), last.strip(), mobile, {}


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True)
def patient_create(request):
    if not _role_required(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    if not capabilities_for_user(request.user)["canRegisterPatient"]:
        return JsonResponse({"detail": "مجوز ثبت پرونده در اشتراک فعلی فعال نیست."}, status=403)
    values = _read_input(request)
    if not values:
        return JsonResponse({"detail": "اطلاعات پرونده معتبر نیست."}, status=400)
    first, last, mobile, demographics = values
    # No cross-owner deduplication: separate psychologists can have separate records.
    patient = Patient.objects.create(owner=request.user, first_name=first, last_name=last, mobile=mobile, demographics=demographics)
    return JsonResponse(_patient_json(patient), status=201)


@api_login_required
@csrf_protect
@require_http_methods(["PUT", "PATCH"])
@cache_control(private=True, no_store=True)
def patient_update(request, patient_id):
    if not _role_required(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    try:
        patient = Patient.objects.get(pk=patient_id, owner=request.user)
    except (Patient.DoesNotExist, ValidationError, ValueError):
        return JsonResponse({"detail": "پرونده پیدا نشد."}, status=404)
    if not capabilities_for_user(request.user)["canEditPatient"]:
        return JsonResponse({"detail": "مجوز ویرایش پرونده در اشتراک فعلی فعال نیست."}, status=403)
    values = _read_input(request)
    if not values:
        return JsonResponse({"detail": "اطلاعات پرونده معتبر نیست."}, status=400)
    patient.first_name, patient.last_name, patient.mobile, patient.demographics = values
    patient.save(update_fields=("first_name", "last_name", "mobile", "demographics", "updated_at"))
    return JsonResponse(_patient_json(patient))


@api_login_required
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def documents(request, patient_id):
    if not _role_required(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    try:
        patient = Patient.objects.get(pk=patient_id, owner=request.user)
    except (Patient.DoesNotExist, ValidationError, ValueError):
        return JsonResponse({"detail": "پرونده پیدا نشد."}, status=404)
    if not capabilities_for_user(request.user)["canUploadDocuments"]:
        return JsonResponse({"detail": "دسترسی به اسناد در اشتراک فعلی فعال نیست."}, status=403)
    if request.method == "GET":
        items = [{"id": str(doc.pk), "name": doc.original_name, "typeLabel": "PDF" if doc.content_type == "application/pdf" else "تصویر", "sizeBytes": doc.size_bytes, "uploadedAt": doc.uploaded_at.isoformat(), "canView": False, "canDownload": True} for doc in patient.documents.all()]
        return JsonResponse({"policy": {"accept": ".pdf,.png,.jpg,.jpeg", "acceptLabel": "PDF و تصویر JPG/PNG", "maxSizeBytes": 10 * 1024 * 1024}, "items": items})
    return JsonResponse({"detail": "از مسیر بارگذاری استفاده کنید."}, status=405)


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True)
def document_upload(request, patient_id):
    if not _role_required(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    if not capabilities_for_user(request.user)["canUploadDocuments"]:
        return JsonResponse({"detail": "مجوز بارگذاری سند در اشتراک فعلی فعال نیست."}, status=403)
    try:
        patient = Patient.objects.get(pk=patient_id, owner=request.user)
    except (Patient.DoesNotExist, ValidationError, ValueError):
        return JsonResponse({"detail": "پرونده پیدا نشد."}, status=404)
    upload = request.FILES.get("file")
    if not upload or upload.size > 10 * 1024 * 1024:
        return JsonResponse({"detail": "فایل خالی یا بزرگ‌تر از حد مجاز است."}, status=400)
    head = upload.read(16)
    upload.seek(0)
    if head.startswith(b"%PDF-"):
        content_type, label = "application/pdf", "PDF"
    elif head.startswith(b"\x89PNG\r\n\x1a\n"):
        content_type, label = "image/png", "PNG"
    elif head.startswith(b"\xff\xd8\xff"):
        content_type, label = "image/jpeg", "JPEG"
    else:
        return JsonResponse({"detail": "نوع واقعی فایل مجاز نیست."}, status=400)
    # Reject active/macro-prone formats and force storage names generated by the model.
    filename = re.sub(r"[^\w.\- ]", "_", upload.name.rsplit("/", 1)[-1].rsplit("\\", 1)[-1])[:180] or f"document.{label.lower()}"
    doc = PatientDocument.objects.create(patient=patient, file=upload, original_name=filename, content_type=content_type, size_bytes=upload.size)
    return JsonResponse({"id": str(doc.pk), "name": doc.original_name, "typeLabel": label, "sizeBytes": doc.size_bytes, "uploadedAt": doc.uploaded_at.isoformat(), "canView": False, "canDownload": True}, status=201)


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def document_download(request, document_id):
    if not _role_required(request):
        return JsonResponse({"detail": "مجاز نیستید."}, status=403)
    try:
        document = PatientDocument.objects.select_related("patient").get(pk=document_id, patient__owner=request.user)
    except (PatientDocument.DoesNotExist, ValidationError, ValueError):
        return JsonResponse({"detail": "سند پیدا نشد."}, status=404)
    if not capabilities_for_user(request.user)["canUploadDocuments"]:
        return JsonResponse({"detail": "دسترسی به اسناد در اشتراک فعلی فعال نیست."}, status=403)
    response = FileResponse(document.file.open("rb"), as_attachment=True, filename=document.original_name, content_type=document.content_type)
    response["X-Content-Type-Options"] = "nosniff"
    response["Referrer-Policy"] = "no-referrer"
    response["Cache-Control"] = "private, no-store"
    return response
