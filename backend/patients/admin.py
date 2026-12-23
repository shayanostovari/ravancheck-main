from django.contrib import admin

from core.admin import PlatformOwnerOnlyAdmin, PlatformOwnerOnlyAdminMixin
from .models import Patient, PatientDocument


class PatientDocumentInline(admin.TabularInline):
    model = PatientDocument
    extra = 0
    fields = ("original_name", "content_type", "size_bytes", "uploaded_at")
    readonly_fields = fields
    can_delete = False
    def has_add_permission(self, request, obj=None):
        return False


@admin.register(Patient)
class PatientAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("first_name", "last_name", "mobile", "owner", "created_at")
    list_filter = ("created_at",)
    search_fields = ("first_name", "last_name", "mobile", "owner__mobile")
    readonly_fields = ("id", "created_at", "updated_at")
    inlines = (PatientDocumentInline,)
    def has_delete_permission(self, request, obj=None):
        # Patient deletion and transfer are excluded; superuser does not get a UI shortcut.
        return False


@admin.register(PatientDocument)
class PatientDocumentAdmin(PlatformOwnerOnlyAdminMixin, admin.ModelAdmin):
    list_display = ("original_name", "patient", "content_type", "size_bytes", "uploaded_at")
    readonly_fields = tuple(field.name for field in PatientDocument._meta.fields)
    def has_add_permission(self, request):
        return False
    def has_change_permission(self, request, obj=None):
        return False
    def has_delete_permission(self, request, obj=None):
        return False
