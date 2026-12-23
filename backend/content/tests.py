import json
import tempfile
from io import BytesIO
from pathlib import Path

from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, TransactionTestCase, override_settings
from django.urls import reverse

from accounts.models import User
from assessments.models import Assessment, AssessmentCategory, AssessmentVersion, Question
from organizations.models import SubscriptionPlan
from .models import MAX_LEGAL_ATTACHMENT_BYTES, Announcement, Article, ContactSubmission, LegalDocument, NavigationItem, PublicMediaAsset, PublicPage, SiteSettings


class PublicContentTests(TransactionTestCase):
    def test_sitemap_allows_http_only_for_loopback_staging_origin(self):
        with override_settings(PUBLIC_SITE_URL="http://localhost:18080", ALLOW_LOOPBACK_HTTP_PUBLIC_SITE_URL=True):
            allowed = self.client.get(reverse("public-sitemap"))
        self.assertEqual(allowed.status_code, 200)
        self.assertTrue(all(url.startswith("http://localhost:18080/") for url in allowed.json()["urls"]))

        with override_settings(PUBLIC_SITE_URL="http://example.test", ALLOW_LOOPBACK_HTTP_PUBLIC_SITE_URL=True):
            blocked = self.client.get(reverse("public-sitemap"))
        self.assertEqual(blocked.status_code, 503)

    def test_public_media_library_upload_tracks_metadata_and_serves_public_asset(self):
        from PIL import Image

        owner = User.objects.create_superuser(mobile="09111112234", password="long-admin-password")
        self.client.force_login(owner)
        image_buffer = BytesIO()
        Image.new("RGB", (5, 4), color=(18, 61, 77)).save(image_buffer, format="PNG")
        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            add_url = reverse("admin:content_publicmediaasset_add")
            editor = self.client.get(add_url)
            self.assertEqual(editor.status_code, 200)
            self.assertContains(editor, "کتابخانهٔ رسانه‌های عمومی")
            saved = self.client.post(add_url, {
                "title": "نشان synthetic", "category": "brand", "image": SimpleUploadedFile("brand.png", image_buffer.getvalue(), content_type="image/png"),
                "alt_text": "تصویر برند آزمایشی", "tag_lines": "brand\nsynthetic", "_save": "Save",
            })
            self.assertEqual(saved.status_code, 302)
            asset = PublicMediaAsset.objects.get(title="نشان synthetic")
            self.assertEqual((asset.width, asset.height, asset.size_bytes), (5, 4, len(image_buffer.getvalue())))
            self.assertEqual(asset.tags, ["brand", "synthetic"])
            self.assertEqual(asset.uploaded_by, owner)
            response = self.client.get(asset.image.url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response["Content-Type"], "image/png")
            response.close()

    def test_public_media_library_blocks_replacement_and_deletion_while_referenced(self):
        from PIL import Image

        owner = User.objects.create_superuser(mobile="09111112235", password="long-admin-password")
        self.client.force_login(owner)
        image_buffer = BytesIO()
        Image.new("RGB", (2, 2), color=(33, 124, 124)).save(image_buffer, format="PNG")
        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            asset = PublicMediaAsset.objects.create(title="تصویر قابل استفاده", category="editorial", alt_text="تصویر synthetic",
                image=SimpleUploadedFile("asset.png", image_buffer.getvalue(), content_type="image/png"), tags=[])
            PublicPage.objects.create(kind=PublicPage.Kind.ABOUT, title="درباره", content=[{"id": "section", "type": "text",
                "image": {"url": asset.image.url, "alt": asset.alt_text}}])
            self.assertEqual(asset.usage_count, 1)
            change_url = reverse("admin:content_publicmediaasset_change", args=(asset.pk,))
            editor = self.client.get(change_url)
            self.assertEqual(editor.status_code, 200)
            self.assertIn("image", editor.context["adminform"].readonly_fields)
            with self.assertRaises(ValidationError):
                asset.delete()
            replacement = BytesIO()
            Image.new("RGB", (3, 3), color=(18, 61, 77)).save(replacement, format="PNG")
            asset.image = SimpleUploadedFile("replacement.png", replacement.getvalue(), content_type="image/png")
            with self.assertRaises(ValidationError):
                asset.save()
    def test_assessment_category_admin_manages_public_image_and_approved_icon(self):
        from PIL import Image

        owner = User.objects.create_superuser(mobile="09111112232", password="long-admin-password")
        self.client.force_login(owner)
        image_buffer = BytesIO()
        Image.new("RGB", (3, 3), color=(33, 124, 124)).save(image_buffer, format="PNG")
        add_url = reverse("admin:assessments_assessmentcategory_add")
        editor = self.client.get(add_url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "image_preview")
        response = self.client.post(add_url, {
            "code": "synthetic-category-image", "name": "دستهٔ synthetic", "description": "توضیح مصنوعی",
            "image": SimpleUploadedFile("category.png", image_buffer.getvalue(), content_type="image/png"),
            "image_alt": "تصویر دستهٔ آزمایشی", "icon": "users", "order": "3", "visible": "on", "_save": "Save",
        })
        self.assertEqual(response.status_code, 302)
        category = self.client.get(reverse("public-content")).json()["categories"][0]
        self.assertEqual(category["icon"], "users")
        self.assertEqual(category["image"]["alt"], "تصویر دستهٔ آزمایشی")
        self.assertTrue(category["image"]["url"].startswith("/media/public/assessment-categories/"))

    def test_assessment_admin_structured_seo_reaches_public_content_contract(self):
        owner = User.objects.create_superuser(mobile="09111112233", password="long-admin-password")
        self.client.force_login(owner)
        category = AssessmentCategory.objects.create(code="seo-admin-category", name="دسته")
        assessment = Assessment.objects.create(code="seo-admin-form", title="آزمون", category=category, published=True)
        AssessmentVersion.objects.create(assessment=assessment, number=1, status=AssessmentVersion.Status.PUBLISHED)
        change_url = reverse("admin:assessments_assessment_change", args=(assessment.pk,))
        editor = self.client.get(change_url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "social_image_url")
        self.assertNotContains(editor, 'name="seo"')
        saved = self.client.post(change_url, {
            "code": assessment.code, "title": assessment.title, "english_title": "", "category": str(category.pk),
            "description": "توضیح", "instructions": "", "public_cover": "", "public_cover_alt": "",
            "featured": "", "display_order": "0", "catalog_visible": "on", "published": "on", "seo_title": "عنوان سئو", "seo_description": "شرح سئو",
            "canonical_url": "https://example.test/assessments/seo-admin-form", "social_title": "عنوان اجتماعی",
            "social_description": "شرح اجتماعی", "social_image_url": "/media/public/brand/share/test.webp",
            "robots": "index, follow", "_save": "Save",
        })
        self.assertEqual(saved.status_code, 302)
        row = self.client.get(reverse("public-content")).json()["assessments"][0]
        self.assertEqual(row["seo"]["ogImage"], {"url": "/media/public/brand/share/test.webp", "alt": ""})
        self.assertEqual(row["seo"]["robots"], "index, follow")

    def test_pricing_comparison_editor_round_trips_structured_rows_to_public_api(self):
        owner = User.objects.create_superuser(mobile="09111112230", password="long-admin-password")
        self.client.force_login(owner)
        page = PublicPage.objects.create(kind=PublicPage.Kind.PRICING, title="تعرفه", published=True)
        change_url = reverse("admin:content_publicpage_change", args=(page.pk,))
        editor = self.client.get(change_url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "comparison_columns")
        self.assertNotContains(editor, 'name="content"')
        response = self.client.post(change_url, {
            "kind": "pricing", "title": "تعرفه", "intro": "اشتراک‌ها", "published": "on",
            "page_eyebrow": "انتخاب اشتراک", "pricing_note": "بدون دورهٔ رایگان", "pricing_faq_eyebrow": "پرسش‌ها",
            "pricing_faq_title": "پرسش‌های متداول", "comparison_enabled": "on", "comparison_eyebrow": "مقایسه",
            "comparison_title": "فردی یا کلینیک؟", "comparison_columns": "individual | فردی\nclinic | کلینیک",
            "comparison_rows": "seats | ظرفیت | ۱ | ۴\nmanager | مدیر جداگانه | false | true",
            "seo_title": "تعرفه", "seo_description": "توضیح", "canonical_url": "/pricing", "social_title": "",
            "social_description": "", "social_image_url": "/media/public/share.png", "seo_robots": "noindex, follow", "_save": "Save",
        })
        self.assertEqual(response.status_code, 302)
        pricing = self.client.get(reverse("public-content")).json()["pages"]["pricing"]
        self.assertEqual([item["id"] for item in pricing["comparison"]["columns"]], ["individual", "clinic"])
        self.assertEqual(pricing["comparison"]["rows"][1]["values"], {"individual": False, "clinic": True})
        self.assertEqual(pricing["seo"]["ogImage"], {"url": "/media/public/share.png", "alt": ""})
        self.assertEqual(pricing["seo"]["canonicalUrl"], "/pricing")
        self.assertEqual(pricing["seo"]["robots"], "noindex, follow")

    def test_blog_page_editor_manages_hero_sections_and_safe_cta(self):
        owner = User.objects.create_superuser(mobile="09111112231", password="long-admin-password")
        self.client.force_login(owner)
        page = PublicPage.objects.create(kind=PublicPage.Kind.BLOG, title="مقالات", intro="پیش‌فرض", published=True)
        change_url = reverse("admin:content_publicpage_change", args=(page.pk,))
        editor = self.client.get(change_url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "blog_hero_title")
        self.assertNotContains(editor, 'name="content"')
        response = self.client.post(change_url, {
            "kind": "blog", "title": "مقالات", "intro": "پیش‌فرض", "published": "on", "page_eyebrow": "",
            "blog_page_size": "6", "blog_hero_eyebrow": "مجله", "blog_hero_title": "دانش روان‌شناسی",
            "blog_hero_description": "مقاله‌های ویرایش‌شده", "blog_show_featured": "on", "blog_show_search": "on",
            "blog_show_categories": "on", "blog_show_cta": "on", "blog_cta_enabled": "on", "blog_cta_title": "شروع کنید",
            "blog_cta_description": "معرفی آزمون‌ها", "blog_cta_label": "دیدن آزمون‌ها", "blog_cta_destination_type": "route",
            "blog_cta_destination_value": "assessments", "seo_title": "مجله", "seo_description": "مقالات",
            "canonical_url": "", "social_title": "", "social_description": "", "social_image_url": "", "_save": "Save",
        })
        self.assertEqual(response.status_code, 302)
        config = self.client.get(reverse("public-blog")).json()
        self.assertEqual(config["hero"]["title"], "دانش روان‌شناسی")
        self.assertEqual(config["sections"], {"featured": True, "search": True, "categories": True, "cta": True})
        self.assertEqual(config["cta"]["action"]["destination"], {"type": "route", "route": "assessments"})

    def test_navigation_and_announcement_admin_forms_flow_to_public_api(self):
        owner = User.objects.create_superuser(mobile="09111112229", password="long-admin-password")
        self.client.force_login(owner)

        nav_add = reverse("admin:content_navigationitem_add")
        nav_editor = self.client.get(nav_add)
        self.assertEqual(nav_editor.status_code, 200)
        self.assertContains(nav_editor, "destination_type")
        nav_saved = self.client.post(nav_add, {
            "menu": "header", "label": "راهنمای آزمایشی", "parent": "", "order": "0", "visible": "on",
            "destination_type": "route", "destination_value": "about", "_save": "Save",
        })
        self.assertEqual(nav_saved.status_code, 302)
        self.assertEqual(self.client.get(reverse("public-content")).json()["site"]["headerNavigation"][0]["destination"],
                         {"type": "route", "route": "about"})
        parent = NavigationItem.objects.get(label="راهنمای آزمایشی")
        child_saved = self.client.post(nav_add, {
            "menu": "header", "label": "پرسش‌ها", "parent": str(parent.pk), "order": "1", "visible": "on",
            "destination_type": "route", "destination_value": "contact", "_save": "Save",
        })
        self.assertEqual(child_saved.status_code, 302)
        navigation = self.client.get(reverse("public-content")).json()["site"]["headerNavigation"]
        self.assertEqual(navigation[1]["parentId"], str(parent.pk))

        announcement_add = reverse("admin:content_announcement_add")
        announcement_editor = self.client.get(announcement_add)
        self.assertEqual(announcement_editor.status_code, 200)
        announcement_saved = self.client.post(announcement_add, {
            "title": "اطلاعیهٔ آزمایشی", "body": "متن synthetic", "order": "0", "visible": "on",
            "starts_at_0": "", "starts_at_1": "", "ends_at_0": "", "ends_at_1": "",
            "link_enabled": "on", "link_label": "بیشتر", "link_destination_type": "external",
            "link_destination_value": "https://example.test/notice", "_save": "Save",
        })
        self.assertEqual(announcement_saved.status_code, 302)
        public = self.client.get(reverse("public-content")).json()["site"]["announcements"][0]
        self.assertEqual(public["link"], {"label": "بیشتر", "destination": {"type": "external", "url": "https://example.test/notice"}})

    def test_navigation_and_announcement_admin_reject_unsafe_destinations(self):
        from .admin import AnnouncementAdminForm, NavigationItemAdminForm

        navigation = NavigationItemAdminForm(data={"menu": "header", "label": "ناامن", "order": 0,
            "destination_type": "external", "destination_value": "javascript:alert(1)"})
        self.assertFalse(navigation.is_valid())
        announcement = AnnouncementAdminForm(data={"title": "اعلان", "body": "متن", "order": 0,
            "link_enabled": "on", "link_label": "بازکردن", "link_destination_type": "route",
            "link_destination_value": "unregistered-route"})
        self.assertFalse(announcement.is_valid())

    def test_public_image_validation_rejects_spoofed_image_bytes(self):
        from .models import validate_public_image

        upload = SimpleUploadedFile("spoofed.png", b"<svg onload='alert(1)'></svg>", content_type="image/png")
        with self.assertRaises(ValidationError):
            validate_public_image(upload)

    def test_article_cover_alt_is_required_when_cover_is_present(self):
        from PIL import Image

        image_bytes = BytesIO()
        Image.new("RGB", (2, 2), color=(33, 124, 124)).save(image_bytes, format="PNG")
        article = Article(slug="cover-alt-check", title="مقاله", cover=SimpleUploadedFile("cover.png", image_bytes.getvalue()))
        with self.assertRaises(ValidationError) as raised:
            article.full_clean()
        self.assertIn("cover_alt", raised.exception.message_dict)

    def test_homepage_admin_form_accepts_registered_sections_and_rejects_unsafe_destinations(self):
        from .admin import PublicPageAdminForm

        safe = [{"id": "hero-main", "type": "hero", "title": "عنوان آزمایشی", "order": 0,
                 "visible": True, "items": [], "primaryAction": {"label": "مشاهده", "destination": {"type": "route", "route": "assessments"}}}]
        form = PublicPageAdminForm(data={"kind": "home", "title": "خانه", "intro": "", "content": json.dumps(safe),
                                        "settings": "{}", "seo": "{}", "published": ""})
        self.assertTrue(form.is_valid(), form.errors)

        unsafe = [{**safe[0], "primaryAction": {"label": "اجرا", "destination": {"type": "external", "url": "javascript:alert(1)"}}}]
        form = PublicPageAdminForm(data={"kind": "home", "title": "خانه", "intro": "", "content": json.dumps(unsafe),
                                        "settings": "{}", "seo": "{}", "published": ""})
        self.assertFalse(form.is_valid())
        self.assertIn("مقصد ناامن", str(form.errors))

    def test_homepage_admin_form_rejects_unregistered_component_types(self):
        from .admin import PublicPageAdminForm

        form = PublicPageAdminForm(data={"kind": "home", "title": "خانه", "intro": "", "content": '[{"id":"x","type":"customScript"}]',
                                        "settings": "{}", "seo": "{}", "published": ""})
        self.assertFalse(form.is_valid())
        self.assertIn("نوع بخش", str(form.errors))

    def test_homepage_admin_edit_flows_to_public_content_api(self):
        owner = User.objects.create_superuser(mobile="09111112221", password="long-admin-password")
        self.client.force_login(owner)
        page = PublicPage.objects.create(kind=PublicPage.Kind.HOME, title="خانه", published=True,
                                         content=[{"id": "hero", "type": "hero", "title": "عنوان قبلی", "order": 0, "visible": True}])
        edit_url = reverse("admin:content_publicpage_change", args=(page.pk,))
        editor = self.client.get(edit_url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "homepage-sections.js")

        content = [{"id": "hero", "type": "hero", "title": "عنوان تازه", "order": 0, "visible": True}]
        response = self.client.post(edit_url, {
            "kind": "home", "title": "خانه", "intro": "", "content": json.dumps(content, ensure_ascii=False),
            "settings": "{}", "seo": "{}", "published": "on", "_save": "ذخیره",
        }, follow=True)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.redirect_chain[-1][0], reverse("admin:content_publicpage_changelist"))
        self.assertEqual(self.client.get(reverse("public-content")).json()["homepage"]["sections"][0]["title"], "عنوان تازه")

    def test_dashboard_announcement_admin_editor_flows_to_owned_dashboard_api(self):
        owner = User.objects.create_superuser(mobile="09111112224", password="long-admin-password")
        self.client.force_login(owner)
        add_url = reverse("admin:content_dashboardeditorial_add")
        editor = self.client.get(add_url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "dashboard-announcements.js")
        self.assertContains(editor, "dashboard-sections.js")
        announcement = {"id": "synthetic-notice", "title": "اطلاعیهٔ آزمایشی", "text": "متن synthetic", "tone": "info", "order": 0, "visible": True}
        section = {"id": "synthetic-card", "title": "کارت", "text": "راهنمای مصنوعی", "order": 0, "visible": True}
        saved = self.client.post(add_url, {
            "audience": "psychologist", "welcome_text": "خوشامد synthetic", "help_text": "راهنمای synthetic",
            "announcements": json.dumps([announcement], ensure_ascii=False), "page_description_lines": "overview | توضیح synthetic",
            "sections": json.dumps([section], ensure_ascii=False), "_save": "Save",
        })
        self.assertEqual(saved.status_code, 302)

        psychologist = User.objects.create_user(mobile="09111112225", password="long-user-password")
        self.client.force_login(psychologist)
        overview = self.client.get(reverse("psychologist-overview"))
        self.assertEqual(overview.status_code, 200)
        self.assertEqual(overview.json()["content"]["announcements"], [announcement])
        self.assertEqual(overview.json()["content"]["pageDescriptions"]["overview"], "توضیح synthetic")
        self.assertEqual(overview.json()["content"]["sections"], [section])

    def test_site_settings_admin_contacts_and_business_hours_flow_to_public_api(self):
        owner = User.objects.create_superuser(mobile="09111112226", password="long-admin-password")
        self.client.force_login(owner)
        settings_obj = SiteSettings.objects.create(site_name="روانچک", brand_name_fa="روانچک")
        change_url = reverse("admin:content_sitesettings_change", args=(settings_obj.pk,))
        editor = self.client.get(change_url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "site-settings-rows.js")
        social = [{"id": "social-example", "label": "وب‌سایت", "url": "https://example.test", "icon": "globe", "order": 0, "visible": True}]
        hours = [{"day": "شنبه", "opens": "09:00", "closes": "17:00", "closed": False, "order": 0}]
        response = self.client.post(change_url, {
            "site_name": "روانچک", "brand_name_fa": "روانچک", "brand_name_en": "RavanCheck", "tagline": "", "footer_tagline": "",
            "footer_note": "", "logo": "", "favicon": "", "seo_title_suffix": "", "seo_default_description": "", "seo_share_image": "",
            "contact_email_lines": "support@example.test", "contact_phone_lines": "02112345678", "support_phone": "02187654321", "address": "",
            "business_hours": json.dumps(hours, ensure_ascii=False), "social_links": json.dumps(social, ensure_ascii=False), "copyright": "",
            "_save": "Save",
        })
        self.assertEqual(response.status_code, 302)
        site = self.client.get(reverse("public-content")).json()["site"]
        self.assertEqual(site["contact"]["emails"], ["support@example.test"])
        self.assertEqual(site["contact"]["supportPhone"], "02187654321")
        self.assertEqual(site["contact"]["businessHours"], hours)
        self.assertEqual(site["social"][0]["url"], "https://example.test")

    def test_contact_page_admin_form_manages_validated_contact_fields(self):
        owner = User.objects.create_superuser(mobile="09111112227", password="long-admin-password")
        self.client.force_login(owner)
        page = PublicPage.objects.create(kind=PublicPage.Kind.CONTACT, title="تماس", published=True)
        url = reverse("admin:content_publicpage_change", args=(page.pk,))
        editor = self.client.get(url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "contact-form-fields.js")
        fields = [{"id": "message", "label": "پیام", "type": "textarea", "required": True, "visible": True, "maxLength": 500}]
        saved = self.client.post(url, {
            "kind": "contact", "title": "تماس", "intro": "", "content": "[]", "published": "on",
            "contact_form_fields": json.dumps(fields, ensure_ascii=False), "page_eyebrow": "", "pricing_note": "",
            "pricing_faq_eyebrow": "", "pricing_faq_title": "", "login_audience_note": "", "blog_page_size": "",
            "seo_title": "", "seo_description": "", "canonical_url": "", "social_title": "", "social_description": "", "social_image_url": "",
            "_save": "Save",
        })
        self.assertEqual(saved.status_code, 302)
        self.assertEqual(self.client.get(reverse("public-contact")).json()["form"]["fields"], fields)
        submission = self.client.post(reverse("public-contact-submit"), {"values": {"message": "پیام synthetic"}}, content_type="application/json")
        self.assertEqual(submission.status_code, 201)

    def test_contact_page_can_be_saved_with_form_disabled_until_approved_channels_exist(self):
        owner = User.objects.create_superuser(mobile="09111112235", password="long-admin-password")
        self.client.force_login(owner)
        page = PublicPage.objects.create(kind=PublicPage.Kind.CONTACT, title="تماس · staging", published=True)
        url = reverse("admin:content_publicpage_change", args=(page.pk,))
        saved = self.client.post(url, {
            "kind": "contact", "title": "تماس · staging", "intro": "اطلاعات تماس رسمی هنوز تأیید نشده است.",
            "content": "[]", "published": "on", "contact_form_fields": "[]", "page_eyebrow": "پیش‌نمایش staging",
            "pricing_note": "", "pricing_faq_eyebrow": "", "pricing_faq_title": "", "login_audience_note": "",
            "blog_page_size": "", "seo_title": "تماس · staging", "seo_description": "محتوای نمونهٔ staging.",
            "canonical_url": "", "social_title": "", "social_description": "", "social_image_url": "",
            "_save": "Save",
        })
        self.assertEqual(saved.status_code, 302)
        page.refresh_from_db()
        self.assertNotIn("form", page.settings)
        contact = self.client.get(reverse("public-contact")).json()
        self.assertNotIn("form", contact)
        self.assertEqual(contact["intro"], {
            "eyebrow": "پیش‌نمایش staging",
            "title": "تماس · staging",
            "description": "اطلاعات تماس رسمی هنوز تأیید نشده است.",
        })
        rejected = self.client.post(reverse("public-contact-submit"), {"values": {"message": "synthetic"}}, content_type="application/json")
        self.assertEqual(rejected.status_code, 503)
        self.assertFalse(ContactSubmission.objects.exists())

    def test_about_page_structured_sections_flow_from_admin_to_public_api(self):
        owner = User.objects.create_superuser(mobile="09111112228", password="long-admin-password")
        self.client.force_login(owner)
        page = PublicPage.objects.create(kind=PublicPage.Kind.ABOUT, title="درباره ما", published=True)
        url = reverse("admin:content_publicpage_change", args=(page.pk,))
        editor = self.client.get(url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "about-sections.js")
        sections = [{"id": "about-story", "type": "story", "title": "معرفی synthetic", "description": "متن synthetic", "body": [], "items": [], "order": 0, "visible": True}]
        saved = self.client.post(url, {
            "kind": "about", "title": "درباره ما", "intro": "", "content": json.dumps(sections, ensure_ascii=False), "published": "on",
            "page_eyebrow": "", "pricing_note": "", "pricing_faq_eyebrow": "", "pricing_faq_title": "", "login_audience_note": "", "blog_page_size": "",
            "contact_form_fields": "[]", "seo_title": "دربارهٔ روانچک", "seo_description": "", "canonical_url": "/about",
            "social_title": "", "social_description": "", "social_image_url": "", "_save": "Save",
        })
        self.assertEqual(saved.status_code, 302)
        payload = self.client.get(reverse("public-about")).json()
        self.assertEqual(payload["sections"], sections)
        self.assertEqual(payload["seo"]["title"], "دربارهٔ روانچک")

    def test_authentication_editorial_admin_forms_flow_to_auth_context_api(self):
        owner = User.objects.create_superuser(mobile="09111112229", password="long-admin-password")
        self.client.force_login(owner)
        url = reverse("admin:content_authenticationeditorial_add")
        editor = self.client.get(url)
        self.assertEqual(editor.status_code, 200)
        self.assertContains(editor, "auth-pages.js")
        self.assertContains(editor, "auth-sections.js")
        self.assertContains(editor, "auth-links.js")
        pages = {"login": {"title": "ورود synthetic", "description": "", "helpText": "", "notices": [{"id": "notice-1", "text": "اطلاع synthetic", "tone": "info", "order": 0, "visible": True}]}}
        sections = [{"id": "auth-card", "title": "راهنما", "text": "متن synthetic", "order": 0, "visible": True}]
        links = [{"id": "support-link", "label": "پشتیبانی", "destination": {"type": "route", "route": "support"}, "order": 0, "visible": True}]
        saved = self.client.post(url, {
            "pages": json.dumps(pages, ensure_ascii=False), "sections": json.dumps(sections, ensure_ascii=False),
            "support_links": json.dumps(links, ensure_ascii=False), "image": "", "contact_note": "یادداشت synthetic", "_save": "Save",
        })
        self.assertEqual(saved.status_code, 302)
        context = self.client.get(reverse("auth-context")).json()
        self.assertEqual(context["content"]["pages"]["login"]["title"], "ورود synthetic")
        self.assertEqual(context["content"]["sections"], sections)
        self.assertEqual(context["content"]["supportLinks"], links)
        self.assertEqual(context["capabilities"], {"otpLogin": True, "passwordLogin": True, "registration": True, "passwordRecovery": True})

    def test_public_content_returns_schema_safe_empty_site_without_invented_copy(self):
        response = self.client.get(reverse("public-content"))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["site"]["siteName"], "")
        self.assertEqual(body["site"]["brandNameFa"], "")
        self.assertEqual(body["assessments"], [])
        self.assertEqual(body["plans"], [])
        self.assertEqual(response["Cache-Control"], "public, max-age=60, stale-while-revalidate=120")

    def test_public_content_exposes_cms_page_and_assessment_seo(self):
        home = PublicPage.objects.create(
            kind=PublicPage.Kind.HOME, title="صفحه خانه", published=True,
            seo={"title": "عنوان سئو", "description": "شرح سئو", "canonicalUrl": "https://example.test/"},
        )
        assessments_page = PublicPage.objects.create(
            kind=PublicPage.Kind.ASSESSMENTS, title="فهرست", published=True,
            seo={"title": "عنوان فهرست"},
        )
        category = AssessmentCategory.objects.create(code="seo-category", name="دسته")
        assessment = Assessment.objects.create(
            code="seo-assessment", title="آزمون", category=category, published=True,
            seo={"title": "عنوان آزمون", "ogTitle": "عنوان اشتراک"},
        )
        AssessmentVersion.objects.create(assessment=assessment, number=1, status=AssessmentVersion.Status.PUBLISHED)

        body = self.client.get(reverse("public-content")).json()
        self.assertEqual(body["homepage"]["seo"]["title"], "عنوان سئو")
        self.assertEqual(body["pages"]["assessments"]["seo"]["title"], "عنوان فهرست")
        self.assertEqual(body["assessments"][0]["seo"]["ogTitle"], "عنوان اشتراک")
        # The admin published this version for the public catalog, while clinical execution
        # remains off until the separate readiness review authorizes it.
        self.assertFalse(body["assessments"][0]["available"])
        self.assertFalse(body["assessments"][0]["executionEligible"])
        self.assertFalse(body["assessments"][0]["analysisReady"])
        self.assertFalse(assessment.versions.get().is_clinically_executable)

    def test_internal_assessment_license_and_clinical_review_metadata_are_not_public(self):
        category = AssessmentCategory.objects.create(code="internal-metadata-category", name="دستهٔ مصنوعی")
        assessment = Assessment.objects.create(
            code="internal-metadata-assessment", title="فرم مصنوعی", category=category, published=True,
            scientific_metadata={
                "source_references": ["private-source-id"],
                "license_metadata": {"reference": "private-license-note"},
                "clinical_validation_metadata": {"reviewer_note": "private-review-note"},
                "references": ["approved public citation"],
            },
        )
        AssessmentVersion.objects.create(assessment=assessment, number=1, status=AssessmentVersion.Status.PUBLISHED)

        response = self.client.get(reverse("public-content"))
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        item = next(row for row in payload["assessments"] if row["code"] == assessment.code)
        self.assertEqual(item["references"], ["approved public citation"])
        self.assertNotIn("source_references", item)
        self.assertNotIn("license_metadata", item)
        self.assertNotIn("clinical_validation_metadata", item)
        response_text = response.content.decode("utf-8")
        self.assertNotIn("private-source-id", response_text)
        self.assertNotIn("private-license-note", response_text)
        self.assertNotIn("private-review-note", response_text)

    def test_public_catalog_counts_questions_only_on_latest_published_version(self):
        category = AssessmentCategory.objects.create(code="version-count-category", name="آزمون‌ها")
        assessment = Assessment.objects.create(code="version-count-form", title="نسخه‌دار", category=category, published=True)
        old = AssessmentVersion.objects.create(assessment=assessment, number=1)
        current = AssessmentVersion.objects.create(assessment=assessment, number=2)
        for version, count in ((old, 4), (current, 2)):
            for position in range(count):
                Question.objects.create(version=version, source_position=position, order=position,
                    type=Question.Type.SINGLE, text=f"پرسش {position}")
        for version in (old, current):
            version.status = AssessmentVersion.Status.PUBLISHED
            version.save()
        item = next(row for row in self.client.get(reverse("public-content")).json()["assessments"] if row["code"] == assessment.code)
        self.assertEqual(item["questionCount"], 2)
        self.assertFalse(item["available"])
        self.assertFalse(item["executionEligible"])



class PublicAssessmentCoverTests(TransactionTestCase):
    def test_public_catalog_uses_admin_metadata_order_and_latest_published_question_count(self):
        category = AssessmentCategory.objects.create(code="phase4-catalog-category", name="دستهٔ پویا")
        assessment = Assessment.objects.create(code="phase4-managed-form", title="عنوان فارسی",
            english_title="Managed form", category=category, published=True, short_description="توضیح کوتاه",
            description="توضیح کامل", target_population="گروه مصنوعی", instructions="دستورالعمل مراجع",
            estimated_duration_minutes=24, featured=True, display_order=3)
        first = AssessmentVersion.objects.create(assessment=assessment, number=1)
        Question.objects.create(version=first, source_position=0, type=Question.Type.SINGLE, text="قدیمی")
        first.status = AssessmentVersion.Status.PUBLISHED; first.save()
        current = AssessmentVersion.objects.create(assessment=assessment, number=2)
        for position in range(3):
            Question.objects.create(version=current, source_position=position, order=position,
                type=Question.Type.SINGLE, text=f"پرسش جاری {position}")
        current.status = AssessmentVersion.Status.PUBLISHED; current.save()
        later = Assessment.objects.create(code="phase4-later-form", title="دوم", category=category,
            published=True, display_order=8)
        AssessmentVersion.objects.create(assessment=later, number=1, status=AssessmentVersion.Status.PUBLISHED)

        response = self.client.get(reverse("public-content"))
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual([item["code"] for item in body["assessments"]], ["phase4-managed-form", "phase4-later-form"])
        item = body["assessments"][0]
        self.assertEqual((item["description"], item["details"], item["durationMinutes"], item["questionCount"]),
            ("توضیح کوتاه", "توضیح کامل", 24, 3))
        self.assertEqual((item["targetPopulation"], item["instructions"], item["featured"]),
            ("گروه مصنوعی", "دستورالعمل مراجع", True))
        self.assertFalse(item["available"])
        self.assertFalse(item["executionEligible"])

        assessment.catalog_visible = False; assessment.save()
        self.assertNotIn(assessment.code, [row["code"] for row in self.client.get(reverse("public-content")).json()["assessments"]])
        assessment.catalog_visible = True; assessment.save()
        category.visible = False; category.save()
        hidden = self.client.get(reverse("public-content")).json()
        self.assertNotIn(category.code, [row["id"] for row in hidden["categories"]])
        self.assertEqual(hidden["assessments"], [])

    def test_public_assessment_cover_is_admin_managed_and_separate_from_private_runner_cover(self):
        from PIL import Image

        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            category = AssessmentCategory.objects.create(code="public-cover-category", name="آزمون‌ها")
            public = Assessment.objects.create(code="public-cover-form", title="جلد عمومی", category=category, published=True)
            image_bytes = BytesIO()
            Image.new("RGB", (3, 2), color=(33, 124, 124)).save(image_bytes, format="PNG")
            public.public_cover = SimpleUploadedFile("public-cover.png", image_bytes.getvalue())
            public.public_cover_alt = "تصویر معرفی آزمون"
            public.full_clean()
            public.save()
            AssessmentVersion.objects.create(assessment=public, number=1, status=AssessmentVersion.Status.PUBLISHED)

            private = Assessment.objects.create(code="private-cover-form", title="جلد خصوصی", category=category, published=True)
            private_version = AssessmentVersion.objects.create(assessment=private, number=1)
            private_version.cover.save("runner-cover.png", ContentFile(image_bytes.getvalue()), save=True)
            private_version.status = AssessmentVersion.Status.PUBLISHED
            private_version.save()

            owner = User.objects.create_superuser("09111112223", "long-admin-password")
            self.client.force_login(owner)
            admin_form = self.client.get(reverse("admin:assessments_assessment_change", args=(public.pk,)))
            self.assertEqual(admin_form.status_code, 200)
            self.assertContains(admin_form, 'name="public_cover"')
            self.assertContains(admin_form, 'name="public_cover_alt"')

            items = self.client.get(reverse("public-content")).json()["assessments"]
            public_item = next(item for item in items if item["code"] == public.code)
            private_item = next(item for item in items if item["code"] == private.code)
            self.assertEqual(public_item["image"]["alt"], "تصویر معرفی آزمون")
            self.assertTrue(public_item["image"]["url"].startswith("/media/public/assessment-covers/"))
            self.assertIsNone(private_item["image"])

            public_image = self.client.get(public_item["image"]["url"])
            self.assertEqual(public_image.status_code, 200)
            self.assertEqual(public_image["Content-Type"], "image/png")
            self.assertEqual(public_image["X-Content-Type-Options"], "nosniff")
            self.assertEqual(public_item["available"], False)
            self.assertEqual(public_item["executionEligible"], False)
            self.assertFalse(public.versions.get().is_clinically_executable)
            image_body = b"".join(public_image.streaming_content)
            public_image.close()
            self.assertIn(b"PNG", image_body[:16])

    def test_only_explicitly_published_assessment_and_version_are_listed_and_not_executable(self):
        category = AssessmentCategory.objects.create(code="approved", name="آزمون‌ها")
        assessment = Assessment.objects.create(code="draft", title="پیش‌نویس", category=category, published=True)
        AssessmentVersion.objects.create(assessment=assessment, number=1)
        hidden = Assessment.objects.create(code="hidden", title="مخفی", category=category, published=False)
        AssessmentVersion.objects.create(assessment=hidden, number=1, status=AssessmentVersion.Status.PUBLISHED)
        response = self.client.get(reverse("public-content"))
        self.assertEqual(response.json()["assessments"], [])
        version = assessment.versions.first()
        version.status = AssessmentVersion.Status.PUBLISHED
        version.save()
        item = self.client.get(reverse("public-content")).json()["assessments"][0]
        self.assertEqual(item["code"], "draft")
        self.assertFalse(item["available"])
        self.assertIn("categoryName", item)
        self.assertIsNone(item["englishTitle"])
        self.assertIn("instructions", item)
        self.assertEqual(item["references"], [])

    def test_unpublished_editorial_records_are_not_public(self):
        PublicPage.objects.create(kind=PublicPage.Kind.ABOUT, title="پیش‌نویس", published=False)
        article = Article.objects.create(slug="draft", title="پیش‌نویس")
        self.assertEqual(self.client.get(reverse("public-about")).status_code, 404)
        self.assertEqual(self.client.get(reverse("public-article-detail", args=[article.slug])).status_code, 404)
        legal = LegalDocument.objects.create(kind=LegalDocument.Kind.TERMS, version="v1", title="پیش‌نویس")
        self.assertEqual(self.client.get(reverse("public-legal", args=[legal.kind])).status_code, 404)
        self.assertEqual(self.client.get(reverse("public-blog")).status_code, 404)

    def test_blog_configuration_and_related_articles_flow_from_admin_to_public_api(self):
        owner = User.objects.create_superuser(mobile="09111112222", password="long-admin-password")
        self.client.force_login(owner)
        blog_page = PublicPage.objects.create(kind=PublicPage.Kind.BLOG, title="وبلاگ", settings={"pageSize": 12})
        page_change = reverse("admin:content_publicpage_change", args=(blog_page.pk,))
        page_form = self.client.get(page_change)
        self.assertEqual(page_form.status_code, 200)
        page_save = self.client.post(page_change, {
            "kind": PublicPage.Kind.BLOG,
            "title": "وبلاگ مدیریت‌شده",
            "intro": "",
            "content": "[]",
            "settings": '{"pageSize": 2}',
            "seo": "{}",
            "blog_page_size": "2",
            "seo_title": "وبلاگ مصنوعی",
            "seo_description": "شرح وبلاگ",
            "canonical_url": "/blog",
            "social_title": "وبلاگ اجتماعی",
            "published": "on",
            "_save": "Save",
        })
        self.assertEqual(page_save.status_code, 302)

        source = Article.objects.create(slug="admin-source", title="مقالهٔ اصلی")
        related = Article.objects.create(slug="admin-related", title="مقالهٔ مرتبط", status=Article.Status.PUBLISHED)
        article_change = reverse("admin:content_article_change", args=(source.pk,))
        article_form = self.client.get(article_change)
        self.assertEqual(article_form.status_code, 200)
        self.assertContains(article_form, "rich-content.js")
        self.assertIn("related_articles", article_form.context["adminform"].form.fields)
        article_save = self.client.post(article_change, {
            "order": "0",
            "visible": "on",
            "slug": source.slug,
            "title": source.title,
            "subtitle": "",
            "summary": "",
            "body": json.dumps([{"type": "paragraph", "text": "متن ساخت‌یافتهٔ مقاله"}], ensure_ascii=False),
            "related_articles": [str(related.pk)],
            "category": "",
            "author": "",
            "cover": "",
            "seo": "{}",
            "featured": "",
            "shareable": "on",
            "reading_minutes": "",
            "status": Article.Status.PUBLISHED,
            "published_at": "",
            "tag_lines": "synthetic\neditorial",
            "seo_title": "عنوان سئو برای مقاله",
            "seo_description": "شرح متای مصنوعی",
            "canonical_url": "/blog/admin-source",
            "social_title": "عنوان اشتراک",
            "social_description": "شرح اشتراک",
            "social_image_url": "/media/public/blog/share.png",
            "seo_robots": "index, follow",
            "_save": "Save",
        })
        self.assertEqual(article_save.status_code, 302)

        page_one = self.client.get(reverse("public-articles"), {"page": 1}).json()
        detail = self.client.get(reverse("public-article-detail", args=(source.slug,))).json()
        self.assertEqual(PublicPage.objects.get(pk=blog_page.pk).settings["pageSize"], 2)
        self.assertEqual(self.client.get(reverse("public-blog")).json()["seo"]["title"], "وبلاگ مصنوعی")
        self.assertEqual(page_one["pageCount"], 1)
        self.assertEqual([item["slug"] for item in detail["related"]], [related.slug])
        self.assertEqual(detail["body"][0]["text"], "متن ساخت‌یافتهٔ مقاله")
        self.assertEqual(detail["seo"]["title"], "عنوان سئو برای مقاله")
        self.assertEqual(detail["seo"]["canonicalUrl"], "/blog/admin-source")
        self.assertEqual(detail["seo"]["ogImage"], {"url": "/media/public/blog/share.png", "alt": ""})
        self.assertEqual(detail["seo"]["robots"], "index, follow")
        self.assertEqual(detail["tags"], ["synthetic", "editorial"])

    def test_blog_page_size_is_configurable_and_bounded(self):
        PublicPage.objects.create(kind=PublicPage.Kind.BLOG, title="وبلاگ", published=True, settings={"pageSize": 2})
        for number in range(3):
            Article.objects.create(slug=f"page-{number}", title=f"مقاله {number}", status=Article.Status.PUBLISHED)

        first = self.client.get(reverse("public-articles"), {"page": 1}).json()
        second = self.client.get(reverse("public-articles"), {"page": 2}).json()
        self.assertEqual((len(first["items"]), first["pageCount"], first["total"]), (2, 2, 3))
        self.assertEqual((len(second["items"]), second["pageCount"], second["total"]), (1, 2, 3))

        PublicPage.objects.filter(kind=PublicPage.Kind.BLOG).update(settings={"pageSize": 100000})
        bounded = self.client.get(reverse("public-articles")).json()
        self.assertEqual(len(bounded["items"]), 3)

    def test_article_detail_returns_only_selected_published_related_articles(self):
        source = Article.objects.create(slug="source", title="مقاله اصلی", status=Article.Status.PUBLISHED)
        related = Article.objects.create(slug="related", title="مرتبط", status=Article.Status.PUBLISHED)
        hidden = Article.objects.create(slug="hidden-related", title="مخفی", status=Article.Status.PUBLISHED, visible=False)
        draft = Article.objects.create(slug="draft-related", title="پیش‌نویس")
        source.related_articles.add(related, hidden, draft, source)

        response = self.client.get(reverse("public-article-detail", args=[source.slug]))
        self.assertEqual(response.status_code, 200)
        self.assertEqual([item["slug"] for item in response.json()["related"]], [related.slug])

    def test_legal_attachment_requires_pdf_content_and_is_returned_for_published_version(self):
        invalid = LegalDocument(
            kind=LegalDocument.Kind.TERMS,
            version="invalid-file",
            title="سند",
            attachment_label="پیوست",
            attachment=SimpleUploadedFile("file.pdf", b"not a PDF"),
        )
        with self.assertRaises(ValidationError):
            invalid.full_clean()
        oversized = LegalDocument(
            kind=LegalDocument.Kind.TERMS,
            version="oversized-file",
            title="سند",
            attachment_label="پیوست",
            attachment=SimpleUploadedFile("large.pdf", b"%PDF-" + b"x" * MAX_LEGAL_ATTACHMENT_BYTES),
        )
        with self.assertRaises(ValidationError):
            oversized.full_clean()

        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            document = LegalDocument.objects.create(
                kind=LegalDocument.Kind.TERMS,
                version="pdf-v1",
                title="سند منتشرشده",
                published=True,
                attachment_label="نسخهٔ قابل دریافت",
                attachment=SimpleUploadedFile("terms.pdf", b"%PDF-1.7\nsynthetic test document"),
            )
            document.full_clean()
            response = self.client.get(reverse("public-legal", args=(LegalDocument.Kind.TERMS,)))
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["attachment"], {
                "label": "نسخهٔ قابل دریافت",
                "url": document.attachment.url,
            })

            document.attachment_label = "تغییر پس از انتشار"
            with self.assertRaises(ValidationError):
                document.save()

    def test_owner_admin_can_upload_valid_legal_pdf_for_publication(self):
        owner = User.objects.create_superuser(mobile="09111112223", password="long-admin-password")
        self.client.force_login(owner)
        with tempfile.TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            url = reverse("admin:content_legaldocument_add")
            form = self.client.get(url)
            self.assertEqual(form.status_code, 200)
            self.assertContains(form, "legal-sections.js")
            sections = [{"id": "privacy-section-1", "title": "بخش synthetic", "body": [{"type": "paragraph", "text": "متن synthetic"}], "subsections": [], "order": 0, "visible": True}]
            response = self.client.post(url, {
                "kind": LegalDocument.Kind.PRIVACY,
                "version": "privacy-pdf-v1",
                "title": "سند حریم خصوصی",
                "intro": "",
                "sections": json.dumps(sections, ensure_ascii=False),
                "attachment_label": "نسخهٔ PDF",
                "attachment": SimpleUploadedFile("privacy.pdf", b"%PDF-1.7\nsynthetic attachment"),
                "seo_title": "حریم خصوصی synthetic",
                "seo_description": "شرح synthetic",
                "canonical_url": "/privacy",
                "social_title": "حریم خصوصی",
                "social_description": "شرح اشتراک",
                "social_image_url": "",
                "seo_robots": "noindex, follow",
                "effective_at": "",
                "published": "on",
                "_save": "Save",
            })
            self.assertEqual(response.status_code, 302)
            document = LegalDocument.objects.get(version="privacy-pdf-v1")
            payload = self.client.get(reverse("public-legal", args=(LegalDocument.Kind.PRIVACY,))).json()
            self.assertEqual(payload["attachment"], {"label": "نسخهٔ PDF", "url": document.attachment.url})
            self.assertEqual(payload["sections"], sections)
            self.assertEqual(payload["seo"]["title"], "حریم خصوصی synthetic")
            self.assertEqual(payload["seo"]["robots"], "noindex, follow")
            asset = self.client.get(payload["attachment"]["url"])
            self.assertEqual(asset.status_code, 200)
            self.assertEqual(asset["Content-Type"], "application/pdf")
            self.assertIn("attachment;", asset["Content-Disposition"])
            self.assertEqual(asset["X-Content-Type-Options"], "nosniff")
            self.assertEqual(asset["Cache-Control"], "public, max-age=300, stale-while-revalidate=600")
            self.assertEqual(asset["Referrer-Policy"], "no-referrer")
            self.assertTrue(b"%PDF-1.7" in b"".join(asset.streaming_content))

            private_file = Path(media_root) / "patients" / "private" / "outside.pdf"
            private_file.parent.mkdir(parents=True)
            private_file.write_bytes(b"%PDF-private")
            traversal = self.client.get("/media/public/../patients/private/outside.pdf")
            self.assertEqual(traversal.status_code, 404)

    def test_public_plan_catalog_is_admin_driven_and_checkout_remains_disabled(self):
        plan = SubscriptionPlan.objects.create(code="three-months", name="طرح آزمون", kind="individual", duration_months=3,
            amount=123456, currency="IRT", visible=True, available=True, features=["آزمون"])
        payload = self.client.get(reverse("public-content")).json()
        self.assertEqual(len(payload["plans"]), 1)
        self.assertEqual(payload["plans"][0]["price"], {"amount": 123456, "currency": "IRT"})
        self.assertFalse(payload["plans"][0]["available"])
        self.assertEqual(payload["plans"][0]["id"], str(plan.pk))

    def test_contact_endpoint_rejects_unconfigured_form(self):
        response = self.client.post(reverse("public-contact-submit"), {"values": {}} , content_type="application/json")
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json()["status"], "rejected")

    def test_malformed_optional_admin_json_fails_safe_in_public_endpoints(self):
        PublicPage.objects.create(
            kind=PublicPage.Kind.HOME, title="خانه", published=True, settings=["bad"], content="bad"
        )
        PublicPage.objects.create(
            kind=PublicPage.Kind.PRICING, title="تعرفه", published=True, settings="bad"
        )
        PublicPage.objects.create(
            kind=PublicPage.Kind.LOGIN, title="ورود", published=True, settings=["bad"]
        )
        PublicPage.objects.create(
            kind=PublicPage.Kind.ABOUT, title="درباره", published=True, content={"unexpected": True}
        )
        PublicPage.objects.create(
            kind=PublicPage.Kind.CONTACT, title="تماس", published=True, settings=["bad"]
        )
        PublicPage.objects.create(
            kind=PublicPage.Kind.BLOG, title="وبلاگ", published=True, settings="bad"
        )

        content = self.client.get(reverse("public-content"))
        about = self.client.get(reverse("public-about"))
        contact = self.client.get(reverse("public-contact"))
        blog = self.client.get(reverse("public-blog"))

        self.assertEqual(content.status_code, 200)
        self.assertEqual(content.json()["homepage"]["sections"], [])
        self.assertEqual(content.json()["pages"]["pricing"]["title"], "تعرفه")
        self.assertEqual(about.status_code, 200)
        self.assertEqual(about.json()["sections"], [])
        self.assertEqual(contact.status_code, 200)
        self.assertEqual(blog.status_code, 200)
        self.assertEqual(blog.json()["hero"]["title"], "وبلاگ")

    def test_contact_submission_validates_email_and_persists_trimmed_fields(self):
        PublicPage.objects.create(
            kind=PublicPage.Kind.CONTACT,
            published=True,
            settings={"form": {"fields": [
                {"id": "name", "type": "text", "required": True},
                {"id": "email", "type": "email", "required": True},
            ]}},
        )
        response = self.client.post(
            reverse("public-contact-submit"),
            json.dumps({"values": {"name": "  نام  ", "email": "person@example.test"}}),
            content_type="application/json",
            REMOTE_ADDR="198.51.100.21",
        )

        self.assertEqual(response.status_code, 201)
        submission = ContactSubmission.objects.get()
        self.assertEqual(submission.values, {"name": "نام", "email": "person@example.test"})
        self.assertNotIn("198.51.100.21", submission.remote_fingerprint)

    def test_contact_submission_rejects_invalid_email_phone_and_select_values(self):
        PublicPage.objects.create(
            kind=PublicPage.Kind.CONTACT,
            published=True,
            settings={"form": {"fields": [
                {"id": "email", "type": "email"},
                {"id": "phone", "type": "phone"},
                {"id": "topic", "type": "select", "options": [{"value": "support"}]},
            ]}},
        )
        response = self.client.post(
            reverse("public-contact-submit"),
            json.dumps({"values": {"email": "bad", "phone": "x", "topic": "other"}}),
            content_type="application/json",
            REMOTE_ADDR="198.51.100.22",
        )

        self.assertEqual(response.status_code, 400)
        self.assertEqual(set(response.json()["fieldErrors"]), {"email", "phone", "topic"})
        self.assertFalse(ContactSubmission.objects.exists())

    def test_contact_submission_fails_closed_for_invalid_admin_form_configuration(self):
        PublicPage.objects.create(
            kind=PublicPage.Kind.CONTACT,
            published=True,
            settings={"form": {"fields": [{"id": "message", "type": "textarea", "maxLength": "large"}]}},
        )
        response = self.client.post(
            reverse("public-contact-submit"),
            json.dumps({"values": {"message": "پیام"}}),
            content_type="application/json",
            REMOTE_ADDR="198.51.100.23",
        )

        self.assertEqual(response.status_code, 503)
        self.assertFalse(ContactSubmission.objects.exists())

    def test_contact_rate_limit_counts_invalid_attempts(self):
        PublicPage.objects.create(
            kind=PublicPage.Kind.CONTACT,
            published=True,
            settings={"form": {"fields": [{"id": "name", "type": "text", "required": True}]}},
        )
        url = reverse("public-contact-submit")
        for _ in range(3):
            response = self.client.post(
                url, json.dumps({"values": {}}), content_type="application/json", REMOTE_ADDR="198.51.100.24"
            )
            self.assertEqual(response.status_code, 400)

        limited = self.client.post(
            url, json.dumps({"values": {}}), content_type="application/json", REMOTE_ADDR="198.51.100.24"
        )
        self.assertEqual(limited.status_code, 429)
        self.assertFalse(ContactSubmission.objects.exists())
