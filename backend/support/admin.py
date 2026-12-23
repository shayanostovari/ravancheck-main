from django import forms
from django.contrib import admin
from django.utils import timezone
from django.utils.html import format_html_join

from core.admin import PlatformOwnerOnlyAdmin, PlatformOwnerOnlyAdminMixin
from .models import SupportAttachment, SupportCategory, SupportMessage, SupportTicket


@admin.register(SupportCategory)
class SupportCategoryAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("title", "order", "visible", "available")
    list_editable = ("order", "visible", "available")
    search_fields = ("title", "description")


class SupportTicketAdminForm(forms.ModelForm):
    reply = forms.CharField(label="پاسخ جدید پشتیبانی", required=False, widget=forms.Textarea(attrs={"rows": 4}))
    class Meta:
        model = SupportTicket
        fields = "__all__"


@admin.register(SupportTicket)
class SupportTicketAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("reference", "subject", "owner", "category", "status", "updated_at")
    list_filter = ("status", "category", "created_at")
    search_fields = ("subject", "owner__mobile", "id")
    form = SupportTicketAdminForm
    readonly_fields = ("id", "owner", "category", "subject", "created_at", "updated_at", "last_reply_at", "closed_at", "conversation")
    fieldsets = (
        ("درخواست", {"fields": ("id", "owner", "category", "subject", "status", "created_at", "updated_at", "last_reply_at", "closed_at")}),
        ("گفت‌وگو", {"fields": ("conversation", "reply")}),
    )

    def has_add_permission(self, request):
        return False
    def has_delete_permission(self, request, obj=None):
        return False

    @admin.display(description="پیام‌ها")
    def conversation(self, obj):
        if not obj or not obj.pk:
            return "—"
        messages = obj.messages.select_related("author").all()
        return format_html_join("<hr>", "<p><strong>{}</strong> · {}<br>{}</p>", (
            (message.author, message.sent_at, message.body) for message in messages
        ))

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        body = (form.cleaned_data.get("reply") or "").strip()
        if body:
            SupportMessage.objects.create(ticket=obj, author=request.user, body=body[:12000])
            obj.status = SupportTicket.Status.AWAITING_USER
            obj.last_reply_at = timezone.now()
            obj.save(update_fields=("status", "last_reply_at", "updated_at"))


@admin.register(SupportMessage)
class SupportMessageAdmin(PlatformOwnerOnlyAdminMixin, admin.ModelAdmin):
    list_display = ("ticket", "author", "sent_at")
    search_fields = ("ticket__subject", "ticket__owner__mobile", "body")
    readonly_fields = ("id", "ticket", "author", "body", "sent_at")
    def has_add_permission(self, request):
        return False
    def has_change_permission(self, request, obj=None):
        return False
    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(SupportAttachment)
class SupportAttachmentAdmin(PlatformOwnerOnlyAdminMixin, admin.ModelAdmin):
    list_display = ("original_name", "message", "content_type", "size_bytes", "created_at")
    readonly_fields = tuple(field.name for field in SupportAttachment._meta.fields)
    def has_add_permission(self, request):
        return False
    def has_change_permission(self, request, obj=None):
        return False
    def has_delete_permission(self, request, obj=None):
        return False
