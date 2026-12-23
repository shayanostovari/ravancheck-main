import os
from copy import deepcopy
from pathlib import Path

from django.utils.log import DEFAULT_LOGGING
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parents[2]
load_dotenv(BASE_DIR / ".env")

if os.getenv("DJANGO_SECRET_KEY_FILE"):
    os.environ["DJANGO_SECRET_KEY"] = Path(os.environ["DJANGO_SECRET_KEY_FILE"]).read_text(encoding="utf-8").strip()

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY") or "local-only-ravancheck-development-key"
PUBLIC_SITE_URL = os.getenv("PUBLIC_SITE_URL", "").rstrip("/")
ALLOW_LOOPBACK_HTTP_PUBLIC_SITE_URL = os.getenv("ALLOW_LOOPBACK_HTTP_PUBLIC_SITE_URL", "false").strip().lower() in {"1", "true", "yes", "on"}
ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION = False
BLOCK_CLINICAL_ASSESSMENT_EXECUTION = False
ASSESSMENT_LINK_TTL_HOURS = 24
PAYMENT_PROVIDER = os.getenv("PAYMENT_PROVIDER", "unavailable")
PUBLIC_REGISTRATION_ENABLED = os.getenv("PUBLIC_REGISTRATION_ENABLED", "true").strip().lower() in {"1", "true", "yes", "on"}
DEBUG = False
ALLOWED_HOSTS = [host.strip() for host in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1,testserver").split(",") if host.strip()]

INSTALLED_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "rest_framework",
    "accounts.apps.AccountsConfig",
    "assessments.apps.AssessmentsConfig",
    "assignments.apps.AssignmentsConfig",
    "notifications.apps.NotificationsConfig",
    "content.apps.ContentConfig",
    "patients.apps.PatientsConfig",
    "organizations.apps.OrganizationsConfig",
    "support.apps.SupportConfig",
    "core.apps.CoreConfig",
]

MIDDLEWARE = [
    # Must wrap SecurityMiddleware so this path-specific policy overrides its
    # global no-referrer header only on Django Admin responses.
    "core.middleware.AdminReferrerPolicyMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.locale.LocaleMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

LOGGING = deepcopy(DEFAULT_LOGGING)
LOGGING["filters"]["redact_runner_credential_paths"] = {
    "()": "core.logging.RedactRunnerCredentialPaths",
}
for _handler in ("console", "mail_admins", "django.server"):
    LOGGING["handlers"][_handler].setdefault("filters", []).append("redact_runner_credential_paths")
for _logger_name in ("django.request", "django.server"):
    LOGGING["loggers"].setdefault(_logger_name, {})["filters"] = ["redact_runner_credential_paths"]

ROOT_URLCONF = "config.urls"
TEMPLATES = [{
    "BACKEND": "django.template.backends.django.DjangoTemplates",
    "DIRS": [],
    "APP_DIRS": True,
    "OPTIONS": {"context_processors": [
        "django.template.context_processors.request",
        "django.contrib.auth.context_processors.auth",
        "django.contrib.messages.context_processors.messages",
    ]},
}]
WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

if os.getenv("DATABASE_URL_FILE"):
    _database_url = Path(os.environ["DATABASE_URL_FILE"]).read_text(encoding="utf-8").strip()
elif os.getenv("DATABASE_URL"):
    _database_url = os.environ["DATABASE_URL"]
else:
    _database_url = ""

if _database_url:
    from urllib.parse import urlparse
    database = urlparse(_database_url)
    if database.scheme not in {"postgres", "postgresql"}:
        raise RuntimeError("DATABASE_URL must use PostgreSQL in non-test environments.")
    DATABASES = {"default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": database.path.lstrip("/"),
        "USER": database.username or "",
        "PASSWORD": database.password or "",
        "HOST": database.hostname or "localhost",
        "PORT": database.port or 5432,
        "CONN_MAX_AGE": 60,
        "OPTIONS": {"sslmode": os.getenv("PGSSLMODE", "prefer")},
    }}
else:
    DATABASES = {"default": {"ENGINE": "django.db.backends.sqlite3", "NAME": BASE_DIR / "db.sqlite3"}}

AUTH_USER_MODEL = "accounts.User"
AUTHENTICATION_BACKENDS = ["django.contrib.auth.backends.ModelBackend"]
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator", "OPTIONS": {"min_length": 12}},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "fa"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True
STATIC_URL = "static/"
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "private-media"
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024
DATA_UPLOAD_MAX_MEMORY_SIZE = 8 * 1024 * 1024
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_HTTPONLY = False
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_REFERRER_POLICY = "no-referrer"
X_FRAME_OPTIONS = "DENY"
CSRF_TRUSTED_ORIGINS = [value.strip() for value in os.getenv("DJANGO_CSRF_TRUSTED_ORIGINS", "").split(",") if value.strip()]
SESSION_COOKIE_SECURE = not DEBUG
CSRF_COOKIE_SECURE = not DEBUG

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": ["rest_framework.authentication.SessionAuthentication"],
    "DEFAULT_PERMISSION_CLASSES": ["rest_framework.permissions.IsAuthenticated"],
    "DEFAULT_THROTTLE_CLASSES": [
        "rest_framework.throttling.AnonRateThrottle",
        "rest_framework.throttling.UserRateThrottle",
    ],
    "DEFAULT_THROTTLE_RATES": {"anon": "60/hour", "user": "1200/hour"},
    "DEFAULT_RENDERER_CLASSES": ["rest_framework.renderers.JSONRenderer"],
}
LOGIN_URL = "/login"
LOGOUT_REDIRECT_URL = "/login"
EMAIL_BACKEND = "django.core.mail.backends.console.EmailBackend"
