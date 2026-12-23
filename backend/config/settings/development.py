from .base import *  # noqa: F403

DEBUG = True
ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION = True
SMS_PROVIDER = "development"
PAYMENT_PROVIDER = "development"
ALLOWED_HOSTS = ["localhost", "127.0.0.1", "testserver"]
CSRF_TRUSTED_ORIGINS = list(dict.fromkeys([
    *CSRF_TRUSTED_ORIGINS,
    "http://localhost:8080",
    "http://127.0.0.1:8080",
]))
SESSION_COOKIE_SECURE = False
CSRF_COOKIE_SECURE = False
