import hashlib
import hmac
import json
import math
import secrets
from datetime import timedelta
from io import BytesIO

from django.conf import settings
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.hashers import check_password, make_password
from django.contrib.auth.password_validation import validate_password
from django.core.cache import cache
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.http import Http404
from django.utils import timezone
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_protect, ensure_csrf_cookie
from rest_framework.authentication import SessionAuthentication
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAdminUser
from rest_framework.response import Response
from rest_framework.views import APIView
from PIL import Image, UnidentifiedImageError
from content.models import AuthenticationEditorial, LegalAcknowledgement, LegalDocument, RegistrationPolicy

from .models import AuthContext, OtpChallenge, OtpRequestWindow, User
from .normalization import normalize_iranian_mobile
from .sms import SmsUnavailable, send_otp

CODE_LENGTH = 6
CODE_TTL = timedelta(minutes=5)
CONTEXT_TTL = timedelta(minutes=10)
RESEND_DELAY = 60
MAX_CODE_ATTEMPTS = 5
MAX_CODES_PER_HOUR = 5


def _no_store(response):
    response["Cache-Control"] = "no-store, private"
    response["Pragma"] = "no-cache"
    response["Referrer-Policy"] = "no-referrer"
    return response


def _error(kind, *, status=400, field_errors=None, retry_after=None):
    body = {"error": {"kind": kind}}
    if field_errors:
        body["error"]["fieldErrors"] = field_errors
    response = Response(body, status=status)
    if retry_after is not None:
        response["Retry-After"] = str(retry_after)
        body["error"]["retryAfterSeconds"] = retry_after
    return _no_store(response)


def _session_payload(user):
    if not user or not user.is_authenticated:
        return {"state": "unauthenticated", "account": None}
    if not user.is_active:
        return {"state": "restricted", "account": None}
    role = {
        User.Role.PSYCHOLOGIST: "psychologist",
        User.Role.CLINIC_MANAGER: "clinicManager",
    }.get(user.role)
    if role is None:
        return {"state": "unauthorized", "account": None}
    return {
        "state": "authenticated",
        "account": {
            "displayName": " ".join(part for part in (user.first_name, user.last_name) if part).strip() or user.mobile,
            "role": role,
            "capabilities": {
                "canAccessDashboard": role == "psychologist",
                "canAccessClinic": role == "clinicManager",
            },
        },
    }


def _context_token():
    token = secrets.token_urlsafe(32)
    return token, hashlib.sha256(token.encode("utf-8")).hexdigest()


def _new_auth_context(*, mobile, purpose, user=None):
    token, token_hash = _context_token()
    AuthContext.objects.create(
        token_hash=token_hash,
        mobile=mobile,
        purpose=purpose,
        user=user,
        expires_at=timezone.now() + CONTEXT_TTL,
    )
    return token


def _mobile(payload):
    try:
        return normalize_iranian_mobile(str(payload.get("mobile", "")))
    except ValueError:
        raise ValueError("شمارهٔ همراه معتبر نیست.")


def _required_registration_documents():
    policy = RegistrationPolicy.objects.first()
    if not policy:
        return []
    documents = []
    for required, kind in ((policy.require_terms, LegalDocument.Kind.TERMS), (policy.require_privacy, LegalDocument.Kind.PRIVACY)):
        if not required:
            continue
        document = LegalDocument.objects.filter(kind=kind, published=True).order_by("-created_at").first()
        if not document:
            return None
        documents.append(document)
    return documents


def _request_code(request, purpose):
    try:
        mobile = _mobile(request.data)
    except ValueError as exc:
        return _error("validation", field_errors={"mobile": str(exc)})
    now = timezone.now()
    rate_key = hmac.new(
        settings.SECRET_KEY.encode("utf-8"), f"otp:{mobile}".encode("utf-8"), hashlib.sha256,
    ).hexdigest()
    with transaction.atomic():
        window, created = OtpRequestWindow.objects.select_for_update().get_or_create(
            rate_key=rate_key,
            defaults={"window_started_at": now, "last_requested_at": now, "request_count": 1},
        )
        if not created:
            if window.last_requested_at > now - timedelta(seconds=RESEND_DELAY):
                retry = max(1, math.ceil((window.last_requested_at + timedelta(seconds=RESEND_DELAY) - now).total_seconds()))
                return _error("resendRestricted", status=429, retry_after=retry)
            if window.window_started_at <= now - timedelta(hours=1):
                window.window_started_at, window.request_count = now, 0
            if window.request_count >= MAX_CODES_PER_HOUR:
                retry = max(1, math.ceil((window.window_started_at + timedelta(hours=1) - now).total_seconds()))
                return _error("tooManyAttempts", status=429, retry_after=retry)
            window.request_count += 1
            window.last_requested_at = now
            window.save(update_fields=("window_started_at", "last_requested_at", "request_count"))
    code = "".join(secrets.choice("0123456789") for _ in range(CODE_LENGTH))
    challenge = OtpChallenge.objects.create(
        mobile=mobile,
        purpose=purpose,
        code_hash=make_password(code),
        expires_at=now + CODE_TTL,
    )
    try:
        send_otp(challenge_id=challenge.pk, mobile=mobile, code=code)
    except SmsUnavailable:
        challenge.delete()
        return _error("unavailable", status=503)
    response = Response({
        "challengeId": str(challenge.pk),
        "codeLength": CODE_LENGTH,
        "resendAfterSeconds": RESEND_DELAY,
        "destinationHint": f"••••••{mobile[-4:]}",
    }, status=200)
    return _no_store(response)


def _verify(request, purpose):
    challenge_id = request.data.get("challengeId")
    code = request.data.get("code")
    if not isinstance(challenge_id, str) or not isinstance(code, str) or len(code) > 10:
        return None, _error("validation", field_errors={"code": "کد واردشده معتبر نیست."})
    try:
        with transaction.atomic():
            challenge = OtpChallenge.objects.select_for_update().get(pk=challenge_id, purpose=purpose)
            now = timezone.now()
            if challenge.consumed_at:
                return None, _error("invalidCode")
            if challenge.expires_at <= now:
                return None, _error("expiredCode")
            if challenge.attempts >= MAX_CODE_ATTEMPTS:
                return None, _error("tooManyAttempts", status=429, retry_after=CODE_TTL.seconds)
            if not check_password(code, challenge.code_hash):
                challenge.attempts += 1
                challenge.save(update_fields=("attempts",))
                if challenge.attempts >= MAX_CODE_ATTEMPTS:
                    return None, _error("tooManyAttempts", status=429, retry_after=CODE_TTL.seconds)
                return None, _error("invalidCode")
            challenge.consumed_at = now
            challenge.save(update_fields=("consumed_at",))
    except OtpChallenge.DoesNotExist:
        return None, _error("invalidCode")
    cache.delete(f"dev-sms-outbox:{challenge.pk}")
    return challenge, None


def _password_requirements():
    return {
        "items": [
            {"id": "minimum-length", "text": "حداقل ۱۲ نویسه"},
            {"id": "not-common", "text": "از رمزهای عبور رایج استفاده نکنید"},
        ],
        "minLength": 12,
    }


class PrivateAPIView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = [SessionAuthentication]

    def finalize_response(self, request, response, *args, **kwargs):
        response = super().finalize_response(request, response, *args, **kwargs)
        return _no_store(response)


class AuthContextView(PrivateAPIView):
    @method_decorator(ensure_csrf_cookie)
    def get(self, request):
        empty_page = {"title": None, "description": None, "helpText": None, "notices": []}
        editorial = AuthenticationEditorial.objects.first()
        pages = {key: empty_page for key in ("login", "register", "forgotPassword", "resetPassword")}
        if editorial and isinstance(editorial.pages, dict):
            for key in pages:
                configured = editorial.pages.get(key)
                if isinstance(configured, dict):
                    pages[key] = configured
        return Response({
            "content": {
                "pages": pages,
                "image": {"url": editorial.image.url, "alt": ""} if editorial and editorial.image else None,
                "sections": editorial.sections if editorial and isinstance(editorial.sections, list) else [],
                "supportLinks": editorial.support_links if editorial and isinstance(editorial.support_links, list) else [],
                "contactNote": (editorial.contact_note or None) if editorial else None,
            },
            "capabilities": {
                "otpLogin": True,
                "passwordLogin": True,
                "registration": settings.PUBLIC_REGISTRATION_ENABLED,
                "passwordRecovery": True,
            },
        })


class SessionView(PrivateAPIView):
    def get(self, request):
        return Response(_session_payload(request.user))


@method_decorator(csrf_protect, name="dispatch")
class OtpRequestView(PrivateAPIView):
    purpose = None

    def post(self, request):
        return _request_code(request, self.purpose)


class LoginOtpRequestView(OtpRequestView):
    purpose = OtpChallenge.Purpose.LOGIN


class RegistrationOtpRequestView(OtpRequestView):
    purpose = OtpChallenge.Purpose.REGISTRATION

    def post(self, request):
        if not settings.PUBLIC_REGISTRATION_ENABLED:
            raise Http404
        return super().post(request)


class RecoveryOtpRequestView(OtpRequestView):
    purpose = OtpChallenge.Purpose.RECOVERY


@method_decorator(csrf_protect, name="dispatch")
class LoginOtpVerifyView(PrivateAPIView):
    def post(self, request):
        challenge, error = _verify(request, OtpChallenge.Purpose.LOGIN)
        if error:
            return error
        user = User.objects.filter(mobile=challenge.mobile).first()
        if not user:
            return _error("invalidCredentials", status=401)
        if not user.is_active:
            return _error("restricted", status=403)
        user.is_mobile_verified = True
        user.save(update_fields=("is_mobile_verified",))
        login(request, user, backend="django.contrib.auth.backends.ModelBackend")
        return Response({"session": _session_payload(user)})


@method_decorator(csrf_protect, name="dispatch")
class PasswordLoginView(PrivateAPIView):
    def post(self, request):
        try:
            mobile = _mobile(request.data)
        except ValueError:
            return _error("invalidCredentials", status=401)
        password = request.data.get("password")
        if not isinstance(password, str) or len(password) > 1024:
            return _error("invalidCredentials", status=401)
        user = authenticate(request, username=mobile, password=password)
        if user is None:
            return _error("invalidCredentials", status=401)
        login(request, user)
        return Response({"session": _session_payload(user)})


@method_decorator(csrf_protect, name="dispatch")
class RegistrationOtpVerifyView(PrivateAPIView):
    def post(self, request):
        if not settings.PUBLIC_REGISTRATION_ENABLED:
            raise Http404
        challenge, error = _verify(request, OtpChallenge.Purpose.REGISTRATION)
        if error:
            return error
        if User.objects.filter(mobile=challenge.mobile).exists():
            return Response({"outcome": "existingAccount"})
        legal_docs = _required_registration_documents()
        if legal_docs is None:
            return _error("registrationClosed", status=503)
        context = _new_auth_context(mobile=challenge.mobile, purpose=AuthContext.Purpose.REGISTRATION)
        return Response({
            "outcome": "verified",
            "registrationContext": context,
            "mobile": challenge.mobile,
            "form": {
                "licenseField": "optional",
                "photo": {"accept": "image/jpeg,image/png,image/webp", "restrictions": ["حداکثر ۵ مگابایت"], "maxSizeBytes": 5 * 1024 * 1024},
                "legal": {
                    "required": bool(legal_docs), "label": "شرایط استفاده و حریم خصوصی",
                    "documents": [{"kind": doc.kind, "label": doc.get_kind_display(), "version": doc.version} for doc in legal_docs],
                },
            },
        })


@method_decorator(csrf_protect, name="dispatch")
class RegistrationCompleteView(PrivateAPIView):
    parser_classes = [JSONParser, MultiPartParser, FormParser]

    def post(self, request):
        if not settings.PUBLIC_REGISTRATION_ENABLED:
            raise Http404
        token = request.data.get("registrationContext")
        if not isinstance(token, str) or not token:
            return _error("invalidContext", status=403)
        digest = hashlib.sha256(token.encode("utf-8")).hexdigest()
        try:
            with transaction.atomic():
                context = AuthContext.objects.select_for_update().get(
                    token_hash=digest, purpose=AuthContext.Purpose.REGISTRATION, consumed_at__isnull=True,
                )
                if context.expires_at <= timezone.now():
                    return _error("expiredContext", status=410)
                legal_docs = _required_registration_documents()
                if legal_docs is None:
                    return _error("registrationClosed", status=503)
                accepted = request.data.get("acceptedDocuments", [])
                # The browser sends registration completion as multipart so an
                # optional photo can accompany the form. Structured fields are
                # JSON-encoded by the frontend and arrive as strings here.
                if isinstance(accepted, str):
                    try:
                        accepted = json.loads(accepted)
                    except (TypeError, ValueError):
                        accepted = None
                if not isinstance(accepted, list):
                    return _error("validation", field_errors={"acceptedDocuments": "پذیرش اسناد را تأیید کنید."})
                accepted_set = set()
                for item in accepted:
                    if not isinstance(item, dict) or not isinstance(item.get("kind"), str) or not isinstance(item.get("version"), str):
                        return _error("validation", field_errors={"acceptedDocuments": "پذیرش اسناد را تأیید کنید."})
                    accepted_set.add((item["kind"], item["version"]))
                expected_set = {(doc.kind, doc.version) for doc in legal_docs}
                if len(accepted_set) != len(accepted) or accepted_set != expected_set:
                    return _error("validation", field_errors={"acceptedDocuments": "نسخهٔ جاری اسناد را بپذیرید."})
                first_name = str(request.data.get("firstName", "")).strip()
                last_name = str(request.data.get("lastName", "")).strip()
                field_errors = {}
                if not first_name or len(first_name) > 150:
                    field_errors["firstName"] = "نام را به‌درستی وارد کنید."
                if not last_name or len(last_name) > 150:
                    field_errors["lastName"] = "نام خانوادگی را به‌درستی وارد کنید."
                license_number = str(request.data.get("licenseNumber") or "").strip()
                if len(license_number) > 100:
                    field_errors["licenseNumber"] = "شمارهٔ پروانه بیش از حد طولانی است."
                photo = request.FILES.get("photo")
                if photo:
                    try:
                        if photo.size > 5 * 1024 * 1024:
                            raise ValueError
                        image = Image.open(BytesIO(photo.read()))
                        if image.format not in {"JPEG", "PNG", "WEBP"}:
                            raise ValueError
                        image.verify()
                    except (ValueError, UnidentifiedImageError, OSError):
                        field_errors["photo"] = "قالب یا حجم تصویر پذیرفته نیست."
                    finally:
                        photo.seek(0)
                if field_errors:
                    return _error("validation", field_errors=field_errors)
                try:
                    with transaction.atomic():
                        user = User.objects.create_user(
                            mobile=context.mobile,
                            password=None,
                            first_name=first_name,
                            last_name=last_name,
                            license_number=license_number,
                            is_mobile_verified=True,
                            role=User.Role.PSYCHOLOGIST,
                            photo=photo,
                        )
                except IntegrityError:
                    return _error("existingAccount", status=409)
                context.user = user
                context.consumed_at = timezone.now()
                context.save(update_fields=("user", "consumed_at"))
                LegalAcknowledgement.objects.bulk_create(
                    [LegalAcknowledgement(user=user, document=doc) for doc in legal_docs],
                    ignore_conflicts=False,
                )
        except AuthContext.DoesNotExist:
            return _error("invalidContext", status=403)
        return Response({"outcome": "created", "session": None}, status=201)


@method_decorator(csrf_protect, name="dispatch")
class RecoveryOtpVerifyView(PrivateAPIView):
    def post(self, request):
        challenge, error = _verify(request, OtpChallenge.Purpose.RECOVERY)
        if error:
            return error
        user = User.objects.filter(mobile=challenge.mobile, is_active=True).first()
        context = _new_auth_context(mobile=challenge.mobile, purpose=AuthContext.Purpose.RECOVERY, user=user)
        return Response({"recoveryContext": context, "requirements": _password_requirements()})


@method_decorator(csrf_protect, name="dispatch")
class PasswordResetView(PrivateAPIView):
    def post(self, request):
        token = request.data.get("recoveryContext")
        new_password = request.data.get("newPassword")
        confirm_password = request.data.get("confirmPassword")
        if not isinstance(token, str) or not token:
            return _error("invalidContext", status=403)
        if not isinstance(new_password, str) or new_password != confirm_password:
            return _error("validation", field_errors={"newPassword": "رمز عبور و تکرار آن یکسان نیست."})
        digest = hashlib.sha256(token.encode("utf-8")).hexdigest()
        try:
            with transaction.atomic():
                context = AuthContext.objects.select_for_update(of=("self",)).select_related("user").get(
                    token_hash=digest, purpose=AuthContext.Purpose.RECOVERY, consumed_at__isnull=True,
                )
                if context.expires_at <= timezone.now():
                    return _error("expiredContext", status=410)
                if context.user:
                    try:
                        validate_password(new_password, user=context.user)
                    except ValidationError as exc:
                        return _error("validation", field_errors={"newPassword": " ".join(exc.messages)})
                    context.user.set_password(new_password)
                    context.user.save(update_fields=("password",))
                context.consumed_at = timezone.now()
                context.save(update_fields=("consumed_at",))
        except AuthContext.DoesNotExist:
            return _error("invalidContext", status=403)
        return Response({"outcome": "reset", "session": None})


@method_decorator(csrf_protect, name="dispatch")
class LogoutView(PrivateAPIView):
    def post(self, request):
        if request.user.is_authenticated:
            logout(request)
        return Response({"outcome": "loggedOut"})


class DevOtpOutboxView(PrivateAPIView):
    permission_classes = [IsAdminUser]

    def get(self, request, challenge_id):
        if not settings.DEBUG:
            raise Http404
        code = cache.get(f"dev-sms-outbox:{challenge_id}")
        if code is None:
            raise Http404
        return Response({"code": code})
