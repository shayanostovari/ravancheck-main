import os

from .base import *  # noqa: F403

DEBUG = False
if not os.getenv("DJANGO_SECRET_KEY"):
    raise RuntimeError("DJANGO_SECRET_KEY is required in production.")
if not (os.getenv("DATABASE_URL") or os.getenv("DATABASE_URL_FILE")):
    raise RuntimeError("DATABASE_URL for PostgreSQL is required in production.")
if os.getenv("SMS_PROVIDER", "unavailable") in {"test", "development"}:
    raise RuntimeError("Development and test SMS providers are forbidden in production.")
if os.getenv("PAYMENT_PROVIDER", "unavailable") in {"test", "development"}:
    raise RuntimeError("Development and test payment providers are forbidden in production.")
if ALLOWED_HOSTS == ["localhost", "127.0.0.1", "testserver"]:  # noqa: F405
    raise RuntimeError("Set DJANGO_ALLOWED_HOSTS in production.")

SECURE_SSL_REDIRECT = True
SESSION_COOKIE_SECURE = True
CSRF_COOKIE_SECURE = True
SECURE_HSTS_SECONDS = 31536000
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
