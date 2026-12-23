from datetime import datetime, time

from django.contrib import admin, messages
from django import forms
from django.core.exceptions import ValidationError
from django.db import transaction
from django.utils import timezone

from .models import Clinic, ClinicMembership, DiscountCode, DiscountRedemption, PaymentTransaction, Subscription, SubscriptionPlan, add_calendar_months


class SubscriptionPlanAdminForm(forms.ModelForm):
    feature_lines = forms.CharField(label="ویژگی‌های نمایشی (هر مورد در یک سطر)", required=False, widget=forms.Textarea(attrs={"rows": 6}))

    class Meta:
        model = SubscriptionPlan
        exclude = ("features",)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        values = self.instance.features if isinstance(self.instance.features, list) else []
        self.fields["feature_lines"].initial = "\n".join(value for value in values if isinstance(value, str))

    def clean_feature_lines(self):
        values = [value.strip() for value in self.cleaned_data["feature_lines"].splitlines() if value.strip()]
        if len(values) > 40 or any(len(value) > 300 for value in values):
            raise forms.ValidationError("حداکثر ۴۰ ویژگی با طول حداکثر ۳۰۰ نویسه مجاز است.")
        return values

    def save(self, commit=True):
        obj = super().save(commit=False)
        obj.features = self.cleaned_data.get("feature_lines", [])
        if commit:
            obj.save()
            self.save_m2m()
        return obj


class OwnerOnlyAdmin(admin.ModelAdmin):
    def has_module_permission(self, request):
        return bool(request.user.is_superuser)
    def has_view_permission(self, request, obj=None):
        return bool(request.user.is_superuser)
    def has_add_permission(self, request):
        return bool(request.user.is_superuser)
    def has_change_permission(self, request, obj=None):
        return bool(request.user.is_superuser)
    def has_delete_permission(self, request, obj=None):
        return bool(request.user.is_superuser)


@admin.register(SubscriptionPlan)
class SubscriptionPlanAdmin(OwnerOnlyAdmin):
    form = SubscriptionPlanAdminForm
    list_display = ("name", "kind", "duration_months", "amount", "currency", "visible", "available", "order")
    list_filter = ("kind", "visible", "available")
    list_editable = ("visible", "available", "order")
    search_fields = ("name", "code")
    ordering = ("order", "duration_months")
    readonly_fields = ("capabilities",)
    fieldsets = (
        ("اطلاعات طرح", {"fields": ("code", "name", "kind", "duration_months", "duration_label", "description", "feature_lines", "promotional_label", "recommended")} ),
        ("قیمت و نمایش", {"fields": ("amount", "original_amount", "currency", "visible", "available", "discount_eligible", "order")} ),
        ("قابلیت‌های دسترسی (فقط‌خواندنی)", {"fields": ("capabilities",), "description": "متن معرفی طرح، قواعد دسترسی را تغییر نمی‌دهد."}),
    )


@admin.register(Clinic)
class ClinicAdmin(OwnerOnlyAdmin):
    list_display = ("name", "code", "manager", "psychologist_capacity", "active", "created_at")
    list_filter = ("active",)
    search_fields = ("name", "code", "manager__mobile")
    readonly_fields = ("id", "created_at")


@admin.register(ClinicMembership)
class ClinicMembershipAdmin(OwnerOnlyAdmin):
    list_display = ("clinic", "psychologist", "active", "joined_at")
    list_filter = ("clinic", "active")
    search_fields = ("psychologist__mobile", "clinic__name")
    readonly_fields = ("joined_at",)


@admin.register(Subscription)
class SubscriptionAdmin(OwnerOnlyAdmin):
    list_display = ("target", "plan_name_snapshot", "status", "starts_at", "ends_at", "amount_snapshot", "currency_snapshot")
    list_filter = ("status", "plan__kind")
    search_fields = ("owner__mobile", "clinic__name", "plan_name_snapshot")
    readonly_fields = ("id", "plan_name_snapshot", "duration_months_snapshot", "amount_snapshot", "currency_snapshot", "features_snapshot", "capabilities_snapshot", "created_at")
    actions = ("activate_selected", "expire_selected")

    @admin.display(description="حساب/کلینیک")
    def target(self, obj):
        return obj.owner or obj.clinic

    @admin.action(description="فعال‌سازی اشتراک با ثبت رسمی مدیر سامانه")
    def activate_selected(self, request, queryset):
        for item in queryset.select_related("plan"):
            with transaction.atomic():
                now = timezone.now()
                if item.owner_id:
                    from accounts.models import User
                    User.objects.select_for_update().get(pk=item.owner_id)
                else:
                    Clinic.objects.select_for_update().get(pk=item.clinic_id)
                target = {"owner": item.owner, "clinic": None} if item.owner_id else {"clinic": item.clinic, "owner": None}
                paid_through = Subscription.objects.select_for_update().filter(**target, status=Subscription.Status.ACTIVE,
                    starts_at__lte=now, ends_at__gt=now).exclude(pk=item.pk).order_by("-ends_at").values_list("ends_at", flat=True).first()
                item_end = item.ends_at if item.status == Subscription.Status.ACTIVE and item.ends_at and item.ends_at > now else None
                anchor = max(value for value in (paid_through, item_end, now) if value is not None)
                item.starts_at = anchor
                # Renewal starts after existing paid time; end-of-month clamping is preserved.
                end_date = add_calendar_months(timezone.localtime(anchor).date(), item.duration_months_snapshot)
                item.ends_at = timezone.make_aware(datetime.combine(end_date, time.min), timezone.get_current_timezone())
                item.status = Subscription.Status.ACTIVE
                try:
                    item.save()
                except ValidationError as exc:
                    self.message_user(request, f"{item}: {exc}", messages.ERROR)
                else:
                    self.message_user(request, f"اشتراک {item} فعال شد.", messages.SUCCESS)

    @admin.action(description="ثبت انقضای اشتراک‌های انتخاب‌شده")
    def expire_selected(self, request, queryset):
        queryset.update(status=Subscription.Status.EXPIRED)


@admin.register(PaymentTransaction)
class PaymentTransactionAdmin(OwnerOnlyAdmin):
    list_display = ("owner", "plan", "amount", "currency", "status", "provider", "created_at")
    list_filter = ("status", "currency", "provider")
    search_fields = ("owner__mobile", "provider_reference")
    readonly_fields = tuple(field.name for field in PaymentTransaction._meta.fields)
    def has_add_permission(self, request):
        return False
    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(DiscountCode)
class DiscountCodeAdmin(OwnerOnlyAdmin):
    list_display = ("code", "kind", "value", "active", "valid_from", "valid_until", "max_uses")
    list_filter = ("active", "kind", "currency")
    search_fields = ("code",)
    filter_horizontal = ("eligible_plans",)
    readonly_fields = ("created_at",)


@admin.register(DiscountRedemption)
class DiscountRedemptionAdmin(OwnerOnlyAdmin):
    list_display = ("discount", "owner", "transaction", "created_at")
    search_fields = ("discount__code", "owner__mobile", "transaction__provider_reference")
    readonly_fields = tuple(field.name for field in DiscountRedemption._meta.fields)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
