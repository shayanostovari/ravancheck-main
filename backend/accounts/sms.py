"""SMS adapters. The development adapter is in-process and unavailable in production."""

from django.conf import settings
from django.core.cache import cache


class SmsUnavailable(RuntimeError):
    pass


def send_otp(*, challenge_id, mobile: str, code: str) -> None:
    # Never log or persist the code. A staff-only local endpoint may inspect this short-lived
    # in-memory outbox when DEBUG is enabled; production has no fallback provider.
    provider = getattr(settings, "SMS_PROVIDER", "unavailable")
    if not settings.DEBUG and provider != "test":
        raise SmsUnavailable("No production SMS provider is configured.")
    cache.set(f"dev-sms-outbox:{challenge_id}", code, timeout=300)
