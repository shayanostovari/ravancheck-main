from django.contrib import admin

from .models import NotificationOutbox


@admin.register(NotificationOutbox)
class NotificationOutboxAdmin(admin.ModelAdmin):
    list_display = ("id", "kind", "channel", "status", "attempts", "created_at", "sent_at")
    list_filter = ("kind", "channel", "status", "created_at")
    search_fields = ("assignment__id", "assignment__version__assessment__code", "recipient__mobile")
    readonly_fields = tuple(field.name for field in NotificationOutbox._meta.fields)
    ordering = ("-created_at",)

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
