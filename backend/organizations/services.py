import math
from datetime import datetime, time

from django.conf import settings
from django.utils import timezone

from .models import ClinicMembership, Subscription, SubscriptionPlan, add_calendar_months


CAPABILITY_KEYS = {
    "can_create_assignment": "canCreateAssessment",
    "can_register_patient": "canRegisterPatient",
    "can_edit_patient": "canEditPatient",
    "can_upload_documents": "canUploadDocuments",
    "can_view_results": "canViewResults",
    "can_download_pdf": "canDownloadAnalysisPdf",
    "can_compare_results": "canCompareResults",
}


def status_and_result_window(subscription, now=None):
    now = now or timezone.now()
    if not subscription:
        return "none", None
    if subscription.status == Subscription.Status.CANCELLED:
        return "expiredClosed", None
    if subscription.status == Subscription.Status.PENDING:
        return "none", None
    if subscription.status == Subscription.Status.ACTIVE and subscription.starts_at and subscription.ends_at:
        if subscription.starts_at > now:
            # A scheduled subscription is not expired and must not receive historical grace.
            return "none", None
        if now < subscription.ends_at:
            return "active", None
    end = subscription.ends_at
    if not end or end > now:
        return "none", None
    end_date = timezone.localtime(end).date()
    result_end_date = add_calendar_months(end_date, 3)
    result_end = timezone.make_aware(datetime.combine(result_end_date, time.min), timezone.get_current_timezone())
    return ("expiredGrace", result_end) if now < result_end else ("expiredClosed", result_end)


def _best_subscription(queryset, now):
    rows = list(queryset.select_related("plan").order_by("-starts_at", "-created_at"))
    active = [row for row in rows if status_and_result_window(row, now)[0] == "active"]
    if active:
        # If legacy data overlaps, the most recently started entitlement is the least permissive.
        return active[0]
    grace = [row for row in rows if status_and_result_window(row, now)[0] == "expiredGrace"]
    return max(grace, key=lambda row: row.ends_at) if grace else None


def latest_subscription(user):
    """Return the best individual subscription; pending/failed checkout never masks access."""
    if not user or not getattr(user, "is_authenticated", False):
        return None
    return _best_subscription(Subscription.objects.filter(owner=user), timezone.now())


def best_clinic_subscription(clinic, now=None):
    return _best_subscription(Subscription.objects.filter(clinic=clinic), now or timezone.now())


def effective_entitlement(user, now=None):
    """Resolve authoritative permissions from an individual or one unambiguous active clinic.

    Individual access takes precedence. A psychologist attached to multiple active clinics is
    denied clinic-derived access until an administrator resolves the ambiguity.
    """
    now = now or timezone.now()
    individual = _best_subscription(Subscription.objects.filter(owner=user), now)
    if individual and status_and_result_window(individual, now)[0] == "active":
        return individual
    memberships = list(ClinicMembership.objects.filter(
        psychologist=user, active=True, clinic__active=True,
    ).select_related("clinic"))
    if len(memberships) != 1:
        return individual
    clinic = memberships[0].clinic
    clinic_subscription = best_clinic_subscription(clinic, now)
    if clinic_subscription and status_and_result_window(clinic_subscription, now)[0] in {"active", "expiredGrace"}:
        return clinic_subscription
    return individual


def capabilities_for_user(user, now=None):
    return current_capabilities(effective_entitlement(user, now), now)


def current_capabilities(subscription, now=None):
    now = now or timezone.now()
    status, _ = status_and_result_window(subscription, now)
    active = status == "active"
    historical = status == "expiredGrace"
    snapshot = subscription.capabilities_snapshot if (active or historical) and isinstance(subscription.capabilities_snapshot, dict) else {}
    values = {client: bool(snapshot.get(key, False)) for key, client in CAPABILITY_KEYS.items()}
    if historical:
        for key in CAPABILITY_KEYS.values():
            if key not in {"canViewResults", "canDownloadAnalysisPdf"}:
                values[key] = False
    payment_available = bool(settings.DEBUG and getattr(settings, "PAYMENT_PROVIDER", "unavailable") == "development")
    values["canPurchaseSubscription"] = payment_available
    values["canRenewSubscription"] = payment_available
    values["canAccessSupport"] = True
    return values


def subscription_overview(user):
    now = timezone.now()
    individual_items = list(Subscription.objects.filter(owner=user).select_related("plan").order_by("-created_at"))
    current = effective_entitlement(user, now)
    status, result_end = status_and_result_window(current, now)
    caps = current_capabilities(current, now)
    plan = None
    if current:
        plan = {
            "id": str(current.plan_id), "name": current.plan_name_snapshot, "description": current.plan.description,
            "durationLabel": current.plan.duration_label or f"{current.duration_months_snapshot} ماه",
            "accountType": "clinicMember" if current.clinic_id else "individual", "price": {"amount": current.amount_snapshot, "currency": current.currency_snapshot} if current.amount_snapshot is not None else None,
            "originalPrice": None, "promotionalLabel": None, "features": current.features_snapshot,
            "available": False, "displayOrder": current.plan.order, "recommended": current.plan.recommended,
            "current": status == "active", "discountEligible": current.plan.discount_eligible,
        }
    remaining = max(0, math.ceil((current.ends_at - now).total_seconds() / 86400)) if current and current.ends_at and status == "active" else None
    progress = None
    if current and current.starts_at and current.ends_at and status == "active":
        total = (current.ends_at - current.starts_at).total_seconds()
        progress = max(0, min(100, round((now - current.starts_at).total_seconds() * 100 / total))) if total > 0 else None
    account_type_label = "عضو کلینیک" if current and current.clinic_id else ("کلینیک" if user.role == "clinic_manager" else "فردی")
    account_type = "clinicMember" if current and current.clinic_id else "individual"
    access_message = "پشتیبانی حساب در دسترس است." if status == "none" else None
    if status == "expiredGrace":
        access_message = "دسترسی به نتایج قبلی تا پایان بازهٔ سه‌ماهه پس از انقضا برقرار است؛ دسترسی‌های دیگر فقط با مجوز روشن می‌شوند."
    elif status == "expiredClosed":
        access_message = "اشتراک پایان یافته است؛ برای دسترسی مجدد باید تمدید انجام شود."
    history = [{
        "id": str(item.pk), "planName": item.plan_name_snapshot,
        "activatedAt": item.starts_at.isoformat() if item.starts_at else item.created_at.isoformat(),
        "expiresAt": item.ends_at.isoformat() if item.ends_at else item.created_at.isoformat(),
        "status": "active" if item.is_current else "expired",
        "transactionReference": item.transactions.filter(status="verified").values_list("provider_reference", flat=True).first(),
    } for item in individual_items]
    return {
        "current": {
            "plan": plan, "accountType": account_type, "accountTypeLabel": account_type_label,
            "status": status, "activatedAt": current.starts_at.isoformat() if current and current.starts_at else None,
            "expiresAt": current.ends_at.isoformat() if current and current.ends_at else None,
            "resultAccessEndsAt": result_end.isoformat() if result_end else None,
            "remainingDays": remaining, "progressPercent": progress, "accessMessage": access_message,
            "features": current.features_snapshot if current else [], "capabilities": caps,
        },
        "history": history,
    }


def plan_catalog(*, payment_available=False):
    plans = []
    for item in SubscriptionPlan.objects.filter(visible=True, kind=SubscriptionPlan.Kind.INDIVIDUAL).order_by("order", "duration_months"):
        plans.append({
            "id": str(item.pk), "name": item.name, "description": item.description,
            "durationLabel": item.duration_label or f"{item.duration_months} ماه", "accountType": "individual",
            "price": {"amount": item.amount, "currency": item.currency} if item.amount is not None else None,
            "originalPrice": {"amount": item.original_amount, "currency": item.currency} if item.original_amount is not None else None,
            "promotionalLabel": item.promotional_label or None, "features": item.features,
            "available": bool(payment_available and item.available), "displayOrder": item.order, "recommended": item.recommended,
            "current": False, "discountEligible": item.discount_eligible,
        })
    return {"plans": plans, "individualFeatures": [], "clinicFeatures": [], "comparison": []}
