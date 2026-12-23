from django.contrib import admin

from .models import Assignment, AssignmentSubmission


class OwnerOnlyReadAdmin(admin.ModelAdmin):
    def has_module_permission(self, request):
        return bool(request.user.is_superuser)

    def has_view_permission(self, request, obj=None):
        return bool(request.user.is_superuser)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Assignment)
class AssignmentAdmin(OwnerOnlyReadAdmin):
    list_display = ("id", "owner", "patient", "version", "expires_at", "revoked_at", "completed_at", "created_at")
    list_filter = ("created_at", "expires_at", "revoked_at", "completed_at")
    search_fields = ("owner__mobile", "patient__mobile", "patient__first_name", "patient__last_name", "version__assessment__code")
    readonly_fields = tuple(field.name for field in Assignment._meta.fields)


@admin.register(AssignmentSubmission)
class AssignmentSubmissionAdmin(OwnerOnlyReadAdmin):
    list_display = ("assignment", "version", "submitted_at")
    list_filter = ("submitted_at",)
    search_fields = ("assignment__patient__mobile", "assignment__patient__first_name", "assignment__patient__last_name")
    readonly_fields = tuple(field.name for field in AssignmentSubmission._meta.fields)
