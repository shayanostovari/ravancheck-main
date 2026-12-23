"""Private staging profile. Never use as a public production configuration."""

import os

from .base import *  # noqa: F403
from pathlib import Path

DEBUG = False
if not os.getenv("DJANGO_SECRET_KEY"):
    raise RuntimeError("DJANGO_SECRET_KEY is required in staging.")
if not (os.getenv("DATABASE_URL") or os.getenv("DATABASE_URL_FILE")):
    raise RuntimeError("A PostgreSQL DATABASE_URL is required in staging.")
if os.getenv("SMS_PROVIDER", "unavailable") != "unavailable":
    raise RuntimeError("Staging must keep SMS_PROVIDER=unavailable.")
if os.getenv("PAYMENT_PROVIDER", "unavailable") != "unavailable":
    raise RuntimeError("Staging must keep PAYMENT_PROVIDER=unavailable.")

PUBLIC_REGISTRATION_ENABLED = False
ALLOW_LOOPBACK_HTTP_PUBLIC_SITE_URL = True
ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION = False
ALLOW_STAGING_SYNTHETIC_ASSESSMENT_EXECUTION = True
BLOCK_CLINICAL_ASSESSMENT_EXECUTION = True
SMS_PROVIDER = "unavailable"
PAYMENT_PROVIDER = "unavailable"
def _env_bool(name: str, default: str = "false") -> bool:
    return os.getenv(name, default).strip().lower() in {"1", "true", "yes", "on"}


# Domain security is opt-in in the image and is explicitly enabled by the
# Phase 5D Compose environment only after HTTPS and the staging gate exist.
SECURE_SSL_REDIRECT = _env_bool("DJANGO_SECURE_SSL_REDIRECT")
SESSION_COOKIE_SECURE = _env_bool("DJANGO_SESSION_COOKIE_SECURE")
CSRF_COOKIE_SECURE = _env_bool("DJANGO_CSRF_COOKIE_SECURE")
SECURE_HSTS_SECONDS = int(os.getenv("DJANGO_SECURE_HSTS_SECONDS", "0"))
SECURE_HSTS_INCLUDE_SUBDOMAINS = _env_bool("DJANGO_SECURE_HSTS_INCLUDE_SUBDOMAINS")
SECURE_HSTS_PRELOAD = False
SECURE_PROXY_SSL_HEADER = (
    ("HTTP_X_FORWARDED_PROTO", "https")
    if _env_bool("DJANGO_TRUST_X_FORWARDED_PROTO")
    else None
)
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_TRUSTED_ORIGINS = [value.strip() for value in os.getenv("DJANGO_CSRF_TRUSTED_ORIGINS", "http://localhost:18080,http://127.0.0.1:18080").split(",") if value.strip()]
ALLOWED_HOSTS = [value.strip() for value in os.getenv("DJANGO_ALLOWED_HOSTS", "localhost,127.0.0.1").split(",") if value.strip()]
STATIC_ROOT = Path(os.getenv("DJANGO_STATIC_ROOT", "/app/staticfiles"))
MEDIA_ROOT = Path(os.getenv("DJANGO_MEDIA_ROOT", "/app/private-media"))
STATIC_URL = "/static/"
