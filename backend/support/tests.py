from tempfile import TemporaryDirectory

from django.core.files.base import ContentFile
from django.test import TestCase
from django.urls import reverse

from accounts.models import User
from .models import SupportAttachment, SupportCategory, SupportMessage, SupportTicket


class SupportApiTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user("09120000061", "A-strong-password!99")
        self.other = User.objects.create_user("09120000062", "A-strong-password!99")
        self.category = SupportCategory.objects.create(title="پشتیبانی آزمون")
        self.client.force_login(self.user)

    def test_create_and_reply_are_private_and_available_without_subscription(self):
        config = self.client.get(reverse("support-configuration"))
        self.assertEqual(config.status_code, 200)
        self.assertTrue(config.json()["capabilities"]["canCreateTicket"])
        created = self.client.post(reverse("support-ticket-create"), {
            "categoryId": str(self.category.pk), "subject": "پرسش محلی", "body": "پیام نمونه",
        })
        self.assertEqual(created.status_code, 201)
        ticket_id = created.json()["id"]
        details = self.client.get(reverse("support-ticket-detail", args=[ticket_id]))
        self.assertEqual(details.status_code, 200)
        self.assertEqual(details.json()["messages"][0]["body"], "پیام نمونه")
        self.client.force_login(self.other)
        self.assertEqual(self.client.get(reverse("support-ticket-detail", args=[ticket_id])).status_code, 404)
        self.assertEqual(self.client.post(reverse("support-ticket-reply", args=[ticket_id]), {"body": "خصوصی"}).status_code, 404)

    def test_invalid_category_or_empty_ticket_does_not_create_ticket(self):
        response = self.client.post(reverse("support-ticket-create"), {"categoryId": "invalid", "subject": "x", "body": "x"})
        self.assertEqual(response.status_code, 400)
        self.assertEqual(SupportTicket.objects.count(), 0)

    def test_manager_can_only_read_their_own_support_scope(self):
        manager = User.objects.create_user("09120000063", "A-strong-password!99", role=User.Role.CLINIC_MANAGER)
        ticket = SupportTicket.objects.create(owner=self.user, category=self.category, subject="خصوصی")
        self.client.force_login(manager)
        self.assertEqual(self.client.get(reverse("support-ticket-list")).json()["total"], 0)
        self.assertEqual(self.client.get(reverse("support-ticket-detail", args=[ticket.pk])).status_code, 404)

    def test_staff_cannot_download_another_users_attachment(self):
        staff = User.objects.create_user("09120000064", "A-strong-password!99", is_staff=True)
        ticket = SupportTicket.objects.create(owner=self.user, category=self.category, subject="پیوست خصوصی")
        message = SupportMessage.objects.create(ticket=ticket, author=self.user, body="فایل آزمایشی")
        with TemporaryDirectory() as media_root, self.settings(MEDIA_ROOT=media_root):
            attachment = SupportAttachment.objects.create(
                message=message,
                file=ContentFile(b"%PDF-1.4 synthetic", name="private.pdf"),
                original_name="private.pdf",
                content_type="application/pdf",
                size_bytes=18,
            )
            url = reverse("support-attachment-download", args=[attachment.pk])

            self.client.force_login(staff)
            self.assertEqual(self.client.get(url).status_code, 404)

            self.client.force_login(self.user)
            owner_response = self.client.get(url)
            self.assertEqual(owner_response.status_code, 200)
            self.assertEqual(b"".join(owner_response.streaming_content), b"%PDF-1.4 synthetic")
