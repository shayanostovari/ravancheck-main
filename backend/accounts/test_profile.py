import json

from django.test import TestCase
from django.test.client import BOUNDARY, encode_multipart
from django.urls import reverse

from .models import User


class AccountSettingsApiTests(TestCase):
    def test_profile_and_password_update_preserve_mobile_and_invalidate_session_hash(self):
        user = User.objects.create_user("09120000071", "A-strong-password!99", first_name="قدیم", last_name="نام")
        self.client.force_login(user)
        patch_data = {
            "firstName": "نام", "lastName": "جدید", "licenseNumber": "123",
        }
        changed = self.client.patch(
            reverse("account-profile-update"),
            data=encode_multipart(BOUNDARY, patch_data),
            content_type=f"multipart/form-data; boundary={BOUNDARY}",
        )
        self.assertEqual(changed.status_code, 200)
        self.assertEqual(changed.json()["mobile"], "09120000071")
        self.assertEqual(changed.json()["licenseNumber"], "123")
        response = self.client.post(reverse("account-password"), data=json.dumps({
            "currentPassword": "A-strong-password!99", "newPassword": "A-new-strong-password!88", "confirmPassword": "A-new-strong-password!88",
        }), content_type="application/json")
        self.assertEqual(response.status_code, 200)
        self.assertTrue(User.objects.get(pk=user.pk).check_password("A-new-strong-password!88"))

    def test_manager_cannot_manage_psychologist_branding_or_license(self):
        user = User.objects.create_user("09120000072", "A-strong-password!99", role=User.Role.CLINIC_MANAGER, license_number="")
        self.client.force_login(user)
        profile = self.client.get(reverse("account-profile")).json()
        self.assertEqual(profile["licenseField"], "hidden")
        self.assertIsNone(profile["licenseNumber"])
        changed = self.client.patch(
            reverse("account-profile-update"),
            data=encode_multipart(BOUNDARY, {"firstName": "مدیر", "lastName": "آزمایشی"}),
            content_type=f"multipart/form-data; boundary={BOUNDARY}",
        )
        self.assertEqual(changed.status_code, 200)
        self.assertEqual(changed.json()["firstName"], "مدیر")
        self.assertEqual(changed.json()["lastName"], "آزمایشی")
        self.assertEqual(changed.json()["mobile"], "09120000072")
        self.assertEqual(changed.json()["licenseField"], "hidden")
        self.assertEqual(self.client.post(reverse("account-branding-upload")).status_code, 403)
        self.assertFalse(self.client.get(reverse("account-branding")).json()["capabilities"]["canUpload"])

    def test_profile_update_requires_csrf_token(self):
        from django.test import Client
        from django.test.client import BOUNDARY, encode_multipart

        user = User.objects.create_user("09120000074", "A-strong-password!99")
        client = Client(enforce_csrf_checks=True)
        client.force_login(user)
        data = {"firstName": "نام", "lastName": "آزمون"}
        body = encode_multipart(BOUNDARY, data)
        content_type = f"multipart/form-data; boundary={BOUNDARY}"
        denied = client.patch(reverse("account-profile-update"), data=body, content_type=content_type)
        self.assertEqual(denied.status_code, 403)
        client.get(reverse("auth-context"))
        token = client.cookies["csrftoken"].value
        allowed = client.patch(reverse("account-profile-update"), data=body, content_type=content_type, HTTP_X_CSRFTOKEN=token)
        self.assertEqual(allowed.status_code, 200)

    def test_first_password_can_be_set_from_verified_session_but_bad_values_are_rejected(self):
        user = User.objects.create_user("09120000073", None)
        self.client.force_login(user)
        rejected = self.client.post(reverse("account-password"), data=json.dumps({
            "newPassword": "short", "confirmPassword": "short",
        }), content_type="application/json")
        self.assertEqual(rejected.status_code, 400)
        self.assertEqual(rejected.json()["error"]["kind"], "validation")
