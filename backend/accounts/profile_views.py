import json
from io import BytesIO

from core.decorators import api_login_required
from django.contrib.auth import update_session_auth_hash
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.http import FileResponse, JsonResponse
from django.http.multipartparser import MultiPartParser
from django.http import QueryDict
from django.views.decorators.cache import cache_control
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_http_methods, require_POST
from PIL import Image, UnidentifiedImageError

from .models import User


PASSWORD_MIN_LENGTH = 12


def _account_access(request):
    return bool(request.user.is_authenticated and request.user.is_active and request.user.role in {User.Role.PSYCHOLOGIST, User.Role.CLINIC_MANAGER})


def _no_store(response):
    response["Cache-Control"] = "private, no-store, no-cache, must-revalidate"
    response["Referrer-Policy"] = "no-referrer"
    return response


def _asset(field, path, alt=""):
    return {"url": path, "alt": alt} if field else None


def _profile(user):
    psychologist = user.role == User.Role.PSYCHOLOGIST
    return {"firstName": user.first_name, "lastName": user.last_name, "mobile": user.mobile,
        "licenseNumber": user.license_number or None if psychologist else None,
        "photo": _asset(user.photo, "/api/v1/account/profile/photo/", "تصویر حساب"),
        "licenseField": "optional" if psychologist else "hidden",
        "capabilities": {"canEditProfile": True, "canChangePhoto": True, "canRemovePhoto": bool(user.photo)},
        "guidance": "شماره همراه شناسه ورود شماست و فقط با فرایند تأییدشده تغییر می‌کند."}


def _requirements():
    return {"items": [{"id": "minimum-length", "text": f"حداقل {PASSWORD_MIN_LENGTH} نویسه"}], "minLength": PASSWORD_MIN_LENGTH}


def _security(user):
    return {"passwordConfigured": user.has_usable_password(), "requirements": _requirements(),
        "verificationNotice": "تغییر رمز، نشست‌های دیگر حساب را از اعتبار می‌اندازد.",
        "capabilities": {"canSetPassword": not user.has_usable_password(), "canChangePassword": user.has_usable_password()}}


def _branding(user):
    allowed = user.role == User.Role.PSYCHOLOGIST
    return {"logo": _asset(user.branding_logo, "/api/v1/account/branding/logo/", "نشان اختصاصی روان‌شناس"),
        "upload": {"accept": "image/jpeg,image/png,image/webp", "restrictions": ["حداکثر ۵ مگابایت"], "maxSizeBytes": 5 * 1024 * 1024},
        "capabilities": {"canUpload": allowed, "canRemove": bool(allowed and user.branding_logo)},
        "guidance": "این فایل برای امکان گزارش در آینده نگهداری می‌شود و اکنون در گزارش یا تحلیل استفاده نمی‌شود."}


def _image_is_valid(upload):
    if not upload or upload.size > 5 * 1024 * 1024:
        return False
    try:
        image = Image.open(BytesIO(upload.read()))
        if image.format not in {"JPEG", "PNG", "WEBP"}:
            return False
        image.verify()
        return True
    except (UnidentifiedImageError, OSError, ValueError):
        return False
    finally:
        upload.seek(0)


def _image_content_type(field):
    """Derive the response MIME from decoded image bytes, not the filename."""
    formats = {"JPEG": "image/jpeg", "PNG": "image/png", "WEBP": "image/webp"}
    try:
        with field.open("rb") as source:
            image = Image.open(source)
            return formats.get(image.format, "application/octet-stream")
    except (OSError, UnidentifiedImageError, ValueError):
        return "application/octet-stream"


def _update_form(request):
    """Django only populates request.POST/request.FILES for POST by default."""
    if request.method == "POST":
        return request.POST, request.FILES
    content_type = request.META.get("CONTENT_TYPE", "")
    if content_type.startswith("multipart/form-data"):
        return MultiPartParser(request.META, request, request.upload_handlers, request.encoding).parse()
    if content_type.startswith("application/x-www-form-urlencoded"):
        return QueryDict(request.body, encoding=request.encoding), request.FILES
    return QueryDict(encoding=request.encoding), request.FILES


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def profile(request):
    if not _account_access(request):
        return _no_store(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    return _no_store(JsonResponse(_profile(request.user)))


@api_login_required
@csrf_protect
@require_http_methods(["PATCH", "PUT"])
@cache_control(private=True, no_store=True)
def profile_update(request):
    if not _account_access(request):
        return _no_store(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    form, files = _update_form(request)
    first = str(form.get("firstName", "")).strip()
    last = str(form.get("lastName", "")).strip()
    license_number = str(form.get("licenseNumber") or "").strip()
    errors = {}
    if not first or len(first) > 150:
        errors["firstName"] = "نام را به‌درستی وارد کنید."
    if not last or len(last) > 150:
        errors["lastName"] = "نام خانوادگی را به‌درستی وارد کنید."
    if request.user.role == User.Role.PSYCHOLOGIST and len(license_number) > 100:
        errors["licenseNumber"] = "شماره پروانه بیش از حد طولانی است."
    photo = files.get("photo")
    if photo and not _image_is_valid(photo):
        errors["photo"] = "قالب یا حجم تصویر پذیرفته نیست."
    if errors:
        return _no_store(JsonResponse({"error": {"kind": "validation", "fieldErrors": errors}}, status=400))
    user = request.user
    user.first_name, user.last_name = first, last
    if user.role == User.Role.PSYCHOLOGIST:
        user.license_number = license_number
    if photo:
        user.photo = photo
    elif form.get("removePhoto") == "true":
        user.photo = ""
    user.save(update_fields=("first_name", "last_name", "license_number", "photo"))
    return _no_store(JsonResponse(_profile(user)))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def profile_photo(request):
    if not _account_access(request) or not request.user.photo:
        return _no_store(JsonResponse({"detail": "تصویر پیدا نشد."}, status=404))
    response = FileResponse(request.user.photo.open("rb"), content_type=_image_content_type(request.user.photo))
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Disposition"] = "inline"
    return response


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def security(request):
    if not _account_access(request):
        return _no_store(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    return _no_store(JsonResponse(_security(request.user)))


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True)
def password_change(request):
    if not _account_access(request):
        return _no_store(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        data = {}
    if not isinstance(data, dict):
        data = {}
    current = data.get("currentPassword")
    new = data.get("newPassword")
    confirm = data.get("confirmPassword")
    errors = {}
    if request.user.has_usable_password() and (not isinstance(current, str) or not request.user.check_password(current)):
        errors["currentPassword"] = "رمز فعلی درست نیست."
    if not isinstance(new, str) or new != confirm:
        errors["newPassword"] = "رمز جدید و تکرار آن یکسان نیست."
    if errors:
        return _no_store(JsonResponse({"error": {"kind": "validation", "fieldErrors": errors}}, status=400))
    try:
        validate_password(new, user=request.user)
    except ValidationError as exc:
        return _no_store(JsonResponse({"error": {"kind": "validation", "fieldErrors": {"newPassword": " ".join(exc.messages)}}}, status=400))
    request.user.set_password(new)
    request.user.save(update_fields=("password",))
    update_session_auth_hash(request, request.user)
    return _no_store(JsonResponse(_security(request.user)))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def branding(request):
    if not _account_access(request):
        return _no_store(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    return _no_store(JsonResponse(_branding(request.user)))


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True)
def branding_upload(request):
    user = request.user
    if not _account_access(request) or user.role != User.Role.PSYCHOLOGIST:
        return _no_store(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    photo = request.FILES.get("logo")
    if not _image_is_valid(photo):
        return _no_store(JsonResponse({"error": {"kind": "validation", "fieldErrors": {"logo": "قالب یا حجم تصویر پذیرفته نیست."}}}, status=400))
    user.branding_logo = photo
    user.save(update_fields=("branding_logo",))
    return _no_store(JsonResponse(_branding(user)))


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True)
def branding_remove(request):
    user = request.user
    if not _account_access(request) or user.role != User.Role.PSYCHOLOGIST:
        return _no_store(JsonResponse({"detail": "مجاز نیستید."}, status=403))
    user.branding_logo = ""
    user.save(update_fields=("branding_logo",))
    return _no_store(JsonResponse(_branding(user)))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def branding_logo(request):
    user = request.user
    if not _account_access(request) or user.role != User.Role.PSYCHOLOGIST or not user.branding_logo:
        return _no_store(JsonResponse({"detail": "نشان پیدا نشد."}, status=404))
    response = FileResponse(user.branding_logo.open("rb"), content_type=_image_content_type(user.branding_logo))
    response["Cache-Control"] = "private, no-store"
    response["X-Content-Type-Options"] = "nosniff"
    response["Content-Disposition"] = "inline"
    return response
