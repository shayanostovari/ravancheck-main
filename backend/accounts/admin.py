from django.contrib import admin
from django.contrib.auth.admin import GroupAdmin as DjangoGroupAdmin
from django.contrib.auth.admin import UserAdmin as DjangoUserAdmin
from django.contrib.auth.models import Group

from core.admin import PlatformOwnerOnlyAdminMixin
from .models import AuthContext, OtpChallenge, User


admin.site.unregister(Group)


@admin.register(Group)
class PlatformOwnerGroupAdmin(PlatformOwnerOnlyAdminMixin, DjangoGroupAdmin):
    pass


@admin.register(User)
class UserAdmin(PlatformOwnerOnlyAdminMixin, DjangoUserAdmin):
    ordering = ("mobile",)
    list_display = ("mobile", "first_name", "last_name", "role", "is_mobile_verified", "is_active", "is_staff")
    list_filter = ("role", "is_active", "is_mobile_verified", "is_staff")
    search_fields = ("mobile", "first_name", "last_name", "license_number")
    fieldsets = (
        (None, {"fields": ("mobile", "password")}),
        ("اطلاعات فردی", {"fields": ("first_name", "last_name", "license_number", "photo", "role", "is_mobile_verified")}),
        ("دسترسی", {"fields": ("is_active", "is_staff", "is_superuser", "groups", "user_permissions")}),
        ("زمان‌ها", {"fields": ("last_login", "date_joined")}),
    )
    add_fieldsets = ((None, {"classes": ("wide",), "fields": ("mobile", "password1", "password2", "role")}),)
    readonly_fields = ("date_joined", "last_login")


@admin.register(OtpChallenge)
class OtpChallengeAdmin(PlatformOwnerOnlyAdminMixin, admin.ModelAdmin):
    list_display = ("mobile", "purpose", "requested_at", "expires_at", "attempts", "consumed_at")
    list_filter = ("purpose", "requested_at", "consumed_at")
    search_fields = ("mobile",)
    readonly_fields = tuple(field.name for field in OtpChallenge._meta.fields)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AuthContext)
class AuthContextAdmin(PlatformOwnerOnlyAdminMixin, admin.ModelAdmin):
    list_display = ("mobile", "purpose", "created_at", "expires_at", "consumed_at", "user")
    list_filter = ("purpose", "created_at", "consumed_at")
    search_fields = ("mobile",)
    readonly_fields = tuple(field.name for field in AuthContext._meta.fields)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
