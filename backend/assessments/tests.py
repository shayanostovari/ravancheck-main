import json
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier

from django.core.files.uploadedfile import SimpleUploadedFile
from django.contrib import admin
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.core.management import CommandError, call_command
from django.db import close_old_connections, connections
from django.db.models.deletion import ProtectedError
from django.test import TestCase, TransactionTestCase, override_settings, skipUnlessDBFeature
from django.test import RequestFactory
from django.urls import reverse
from PIL import Image

from assessments.importer import (
    MAX_BATCH_BYTES,
    MAX_BATCH_FILES,
    DuplicateImport,
    ImportMappingError,
    ImportValidationError,
    import_source,
    validate_batch,
    validate_source,
)
from assessments.models import Assessment, AssessmentCategory, AssessmentMediaAsset, AssessmentVersion, ImportRecord, Question, QuestionOption, validate_assessment_image
from accounts.models import User


def sample_source(title="پرسشنامه نمونه", multi=False):
    return json.dumps({"forms": [{"title": title, "questions": [
        {"question": "سؤال  یک؟", "multi": multi, "options": ["آره", "نه", "نه"]},
    ]}]}, ensure_ascii=False)


def v2_source():
    return json.dumps({"schemaVersion": 2, "forms": [{
        "code": "synthetic-v2-form", "title": "فرم نسخه‌دار مصنوعی", "englishTitle": "Synthetic V2",
        "category": "general", "shortDescription": "توضیح کوتاه", "description": "توضیح کامل",
        "targetPopulation": "گروه مصنوعی", "durationMinutes": 22, "instructions": "دستورالعمل مصنوعی",
        "featured": True, "displayOrder": 4, "questions": [
            {"id": "q-text", "position": 7, "order": 0, "type": "single_choice_text", "text": "متن تک‌گزینه‌ای",
             "required": True, "selection": {"min": 1, "max": 1}, "media": None,
             "options": [{"id": "text-a", "position": 3, "order": 0, "text": "الف", "media": None},
                         {"id": "text-b", "position": 8, "order": 1, "text": "ب", "media": None}]},
            {"id": "q-multi", "position": 9, "order": 1, "type": "multiple_selection_text", "text": "متن چندانتخابی",
             "required": False, "selection": {"min": 0, "max": 2}, "media": None,
             "options": [{"id": "multi-a", "position": 0, "order": 0, "text": "یک", "media": None},
                         {"id": "multi-b", "position": 1, "order": 1, "text": "دو", "media": None}]},
            {"id": "q-image", "position": 11, "order": 2, "type": "single_choice_image", "text": "",
             "required": True, "selection": {"min": 1, "max": 1}, "media": "synthetic-question-image", "imageAlt": "تصویر سؤال",
             "options": [{"id": "image-a", "position": 2, "order": 0, "text": "", "media": "synthetic-option-image-a", "imageAlt": "تصویر الف"},
                         {"id": "image-b", "position": 4, "order": 1, "text": "", "media": "synthetic-option-image-b", "imageAlt": "تصویر ب"}]},
        ],
    }]}, ensure_ascii=False)


def admin_import_form_data(token, category, *, code, index=0, mode="create", **overrides):
    data = {
        "confirm": "1", "preview_token": token,
        f"form-{index}-mode": mode, f"form-{index}-code": code,
        f"form-{index}-category": str(category.pk), f"form-{index}-title": overrides.pop("title", "واردشدهٔ آزمایشی"),
        f"form-{index}-english_title": "", f"form-{index}-short_description": "",
        f"form-{index}-description": "", f"form-{index}-target_population": "",
        f"form-{index}-estimated_duration_minutes": "", f"form-{index}-instructions": "",
        f"form-{index}-display_order": "0", f"form-{index}-catalog_visible": "on",
        f"form-{index}-public_cover_alt": "",
    }
    data.update({f"form-{index}-{key}": value for key, value in overrides.items()})
    return data


class AssessmentImageValidationTests(TestCase):
    def test_private_assessment_images_require_bounded_real_raster_bytes_and_matching_suffix(self):
        binary = BytesIO()
        Image.new("RGB", (4, 3), color=(33, 124, 124)).save(binary, format="PNG")
        good = SimpleUploadedFile("stimulus.png", binary.getvalue(), content_type="application/octet-stream")
        validate_assessment_image(good)
        self.assertEqual(good.tell(), 0)

        with self.assertRaises(ValidationError):
            validate_assessment_image(SimpleUploadedFile("spoofed.jpg", binary.getvalue()))
        with self.assertRaises(ValidationError):
            validate_assessment_image(SimpleUploadedFile("malformed.png", b"not an image"))
        with self.assertRaises(ValidationError):
            validate_assessment_image(SimpleUploadedFile("oversized.png", b"x" * (5 * 1024 * 1024 + 1)))


class AssessmentPrivateMediaAdminTests(TransactionTestCase):
    def test_private_asset_admin_preview_is_owner_only_no_store_and_not_publicly_served(self):
        with TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            binary = BytesIO()
            Image.new("RGB", (3, 2), color=(18, 61, 77)).save(binary, format="PNG")
            asset = AssessmentMediaAsset(code="private-preview-asset", alt="تصویر محرمانه",
                image=SimpleUploadedFile("private.png", binary.getvalue()))
            asset.full_clean(); asset.save()
            owner = User.objects.create_superuser("09111112229", "long-admin-password")
            self.client.force_login(owner)
            preview_url = reverse("admin:assessments_assessmentmediaasset_preview", args=(asset.pk,))
            response = self.client.get(preview_url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response["Content-Type"], "image/png")
            self.assertIn("private", response["Cache-Control"])
            self.assertIn("no-store", response["Cache-Control"])
            self.assertEqual(response["X-Content-Type-Options"], "nosniff")
            response.close()
            self.assertEqual(self.client.get(asset.image.url).status_code, 404)

            version = AssessmentVersion.objects.create(assessment=Assessment.objects.create(
                code="private-preview-assessment", title="آزمون"), number=1)
            question = Question(version=version, source_position=0, type=Question.Type.IMAGE,
                image=asset.image, image_alt=asset.alt)
            question.save()
            with self.assertRaises(ValidationError):
                asset.delete()

            staff = User.objects.create_user("09111112230", "long-staff-password", is_staff=True)
            self.client.force_login(staff)
            self.assertEqual(self.client.get(preview_url).status_code, 404)


class AssessmentAdminCategoryAndMetadataTests(TestCase):
    def test_owner_can_manage_structured_scientific_metadata_without_enabling_execution(self):
        owner = User.objects.create_superuser("09111112226", "long-admin-password")
        assessment = Assessment.objects.create(
            code="scientific-metadata-admin", title="فرم مصنوعی",
            scientific_metadata={"legacy_extension": {"retained": True}},
        )
        version = AssessmentVersion.objects.create(assessment=assessment, number=1)
        self.client.force_login(owner)
        change_url = reverse("admin:assessments_assessment_change", args=(assessment.pk,))
        response = self.client.get(change_url)
        self.assertEqual(response.status_code, 200)
        for field in ("source_references", "license_metadata", "clinical_validation_metadata"):
            self.assertContains(response, f'name="{field}"')

        response = self.client.post(change_url, {
            "code": assessment.code, "title": assessment.title, "english_title": "",
            "category": "", "short_description": "", "description": "",
            "target_population": "", "estimated_duration_minutes": "", "instructions": "",
            "public_cover_asset": "", "public_cover_alt": "", "featured": "",
            "display_order": "0", "catalog_visible": "on", "published": "",
            "source_references": '["synthetic reference id"]',
            "license_metadata": '{"status":"not_reviewed","reference":"owner supplied"}',
            "clinical_validation_metadata": '{"status":"not_reviewed"}',
            "seo_title": "", "seo_description": "", "canonical_url": "",
            "social_title": "", "social_description": "", "social_image_url": "", "robots": "",
            "_save": "ذخیره",
        })
        self.assertEqual(response.status_code, 302)
        assessment.refresh_from_db()
        self.assertEqual(assessment.scientific_metadata, {
            "legacy_extension": {"retained": True},
            "source_references": ["synthetic reference id"],
            "license_metadata": {"status": "not_reviewed", "reference": "owner supplied"},
            "clinical_validation_metadata": {"status": "not_reviewed"},
        })
        version.refresh_from_db()
        self.assertEqual(version.status, AssessmentVersion.Status.DRAFT)
        self.assertFalse(version.is_clinically_executable)

    def test_scientific_metadata_admin_rejects_wrong_json_shapes(self):
        owner = User.objects.create_superuser("09111112225", "long-admin-password")
        assessment = Assessment.objects.create(code="scientific-metadata-shapes", title="فرم مصنوعی")
        self.client.force_login(owner)
        response = self.client.post(reverse("admin:assessments_assessment_change", args=(assessment.pk,)), {
            "code": assessment.code, "title": assessment.title, "english_title": "",
            "category": "", "short_description": "", "description": "",
            "target_population": "", "estimated_duration_minutes": "", "instructions": "",
            "public_cover_asset": "", "public_cover_alt": "", "featured": "",
            "display_order": "0", "catalog_visible": "on", "published": "",
            "source_references": "{}", "license_metadata": "[]", "clinical_validation_metadata": "[]",
            "seo_title": "", "seo_description": "", "canonical_url": "",
            "social_title": "", "social_description": "", "social_image_url": "", "robots": "",
            "_save": "ذخیره",
        })
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "منابع باید فهرستی از رشته‌های غیرخالی JSON باشند.")
        self.assertContains(response, "فرادادهٔ مجوز باید یک شیء JSON باشد.")
        self.assertContains(response, "فرادادهٔ بازبینی علمی باید یک شیء JSON باشد.")
        assessment.refresh_from_db()
        self.assertEqual(assessment.scientific_metadata, {})

    def test_owner_can_create_edit_and_assign_categories_and_referenced_codes_are_stable(self):
        owner = User.objects.create_superuser("09111112228", "long-admin-password")
        self.client.force_login(owner)
        add_url = reverse("admin:assessments_assessmentcategory_add")
        response = self.client.post(add_url, {
            "code": "admin-created-category", "name": "دستهٔ تازه", "description": "توضیح دسته",
            "icon": "grid", "order": "7", "visible": "on", "_save": "ذخیره",
        })
        self.assertEqual(response.status_code, 302)
        category = AssessmentCategory.objects.get(code="admin-created-category")
        assessment = Assessment.objects.create(code="stable-code-test", title="آزمون", category=category)
        AssessmentVersion.objects.create(assessment=assessment, number=1)

        change_url = reverse("admin:assessments_assessmentcategory_change", args=(category.pk,))
        response = self.client.post(change_url, {
            "code": "admin-created-category", "name": "عنوان اصلاح‌شده", "description": "توضیح اصلاح‌شده",
            "icon": "users", "order": "2", "visible": "on", "_save": "ذخیره",
        })
        self.assertEqual(response.status_code, 302)
        category.refresh_from_db()
        self.assertEqual((category.code, category.name, category.order), ("admin-created-category", "عنوان اصلاح‌شده", 2))

        response = self.client.post(change_url, {
            "code": "renamed-code", "name": "عنوان اصلاح‌شده", "description": "",
            "icon": "", "order": "2", "visible": "on", "_save": "ذخیره",
        })
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "شناسهٔ دسته پس از اتصال آزمون ثابت می‌ماند")
        category.refresh_from_db()
        self.assertEqual(category.code, "admin-created-category")
        with self.assertRaises(ProtectedError):
            category.delete()

    def test_assessment_identifier_is_locked_after_a_version_and_duration_is_bounded(self):
        assessment = Assessment.objects.create(code="stable-assessment", title="آزمون", estimated_duration_minutes=30)
        AssessmentVersion.objects.create(assessment=assessment, number=1)
        assessment.code = "changed-assessment"
        with self.assertRaises(ValidationError):
            assessment.full_clean()
        assessment.refresh_from_db()
        assessment.estimated_duration_minutes = 0
        with self.assertRaises(ValidationError):
            assessment.full_clean()


class AssessmentAdminVersionWorkflowTests(TestCase):
    def test_owner_can_clone_published_version_and_continue_editing_draft_questions_and_options(self):
        owner = User.objects.create_superuser("09111112227", "long-admin-password")
        category = AssessmentCategory.objects.create(code="admin-version-workflow", name="آزمون مصنوعی")
        assessment = Assessment.objects.create(code="admin-version-form", title="فرم آزمایشی", category=category)
        source = AssessmentVersion.objects.create(assessment=assessment, number=1)
        question = Question.objects.create(version=source, source_id="source-q", source_position=8,
            order=0, type=Question.Type.SINGLE, text="سؤال اصلی", administration_reviewed=True)
        option = QuestionOption.objects.create(question=question, source_id="source-o", source_position=4,
            order=0, label="گزینهٔ اصلی")
        source.status = AssessmentVersion.Status.PUBLISHED
        source.save()
        self.client.force_login(owner)
        listing = reverse("admin:assessments_assessmentversion_changelist")
        response = self.client.post(listing, {"action": "create_next_draft_versions", "_selected_action": str(source.pk)}, follow=True)
        self.assertEqual(response.status_code, 200)
        draft = AssessmentVersion.objects.get(assessment=assessment, number=2)
        copied_question = draft.questions.get()
        copied_option = copied_question.options.get()
        self.assertEqual(draft.status, AssessmentVersion.Status.DRAFT)
        self.assertFalse(draft.is_clinically_executable)
        self.assertFalse(draft.is_development_executable)
        self.assertEqual((copied_question.source_position, copied_question.source_id), (8, "source-q"))
        self.assertEqual((copied_option.source_position, copied_option.source_id), (4, "source-o"))
        source.refresh_from_db()
        self.assertEqual((source.status, source.questions.get().text), (AssessmentVersion.Status.PUBLISHED, "سؤال اصلی"))
        version_page = self.client.get(reverse("admin:assessments_assessmentversion_change", args=(draft.pk,)))
        self.assertEqual(version_page.status_code, 200)
        self.assertContains(version_page, 'name="questions-__prefix__-text"')
        request = RequestFactory().get("/")
        request.user = owner
        version_admin = admin.site._registry[AssessmentVersion]
        question_inline = next(inline for inline in version_admin.get_inline_instances(request, draft) if inline.model is Question)
        question_formset_type = question_inline.get_formset(request, draft)
        question_formset = question_formset_type(data={
            "questions-TOTAL_FORMS": "1", "questions-INITIAL_FORMS": "0",
            "questions-MIN_NUM_FORMS": "0", "questions-MAX_NUM_FORMS": "1000",
            "questions-0-id": "", "questions-0-version": str(draft.pk), "questions-0-order": "1",
            "questions-0-type": Question.Type.SINGLE, "questions-0-text": "پرسش افزوده‌شده",
            "questions-0-instructions": "", "questions-0-image_alt": "", "questions-0-required": "on",
            "questions-0-selection_min": "1", "questions-0-selection_max": "1",
            "questions-0-administration_reviewed": "on",
        }, instance=draft, prefix="questions")
        self.assertTrue(question_formset.is_valid(), question_formset.errors)
        question_formset.save()
        added_question = draft.questions.get(text="پرسش افزوده‌شده")
        self.assertEqual(added_question.source_position, 9)
        question_admin = admin.site._registry[Question]
        option_inline = question_admin.get_inline_instances(request, added_question)[0]
        option_formset_type = option_inline.get_formset(request, added_question)
        option_formset = option_formset_type(data={
            "options-TOTAL_FORMS": "1", "options-INITIAL_FORMS": "0",
            "options-MIN_NUM_FORMS": "0", "options-MAX_NUM_FORMS": "1000",
            "options-0-id": "", "options-0-question": str(added_question.pk),
            "options-0-order": "0", "options-0-label": "گزینهٔ افزوده‌شده", "options-0-image_alt": "",
        }, instance=added_question, prefix="options")
        self.assertTrue(option_formset.is_valid(), option_formset.errors)
        option_formset.save()
        self.assertEqual(added_question.options.get().source_position, 0)
        question_page = self.client.get(reverse("admin:assessments_question_change", args=(copied_question.pk,)))
        self.assertEqual(question_page.status_code, 200)
        self.assertContains(question_page, 'name="options-__prefix__-label"')

    def test_image_question_requires_accessible_alt_text_and_can_omit_question_copy(self):
        category = AssessmentCategory.objects.create(code="image-review", name="آزمون تصویری مصنوعی")
        assessment = Assessment.objects.create(code="image-review-form", title="فرم تصویری", category=category)
        version = AssessmentVersion.objects.create(assessment=assessment, number=1)
        binary = BytesIO()
        Image.new("RGB", (2, 2), color=(18, 61, 77)).save(binary, format="PNG")
        question = Question(version=version, source_position=0, type=Question.Type.IMAGE,
            text="", administration_reviewed=True,
            image=SimpleUploadedFile("question.png", binary.getvalue()), image_alt="تصویر راهنما")
        question.full_clean()
        question.image_alt = ""
        with self.assertRaises(ValidationError):
            question.full_clean()
        version.cover = SimpleUploadedFile("cover.png", binary.getvalue())
        with self.assertRaises(ValidationError):
            version.full_clean()
        version.cover_alt = "جلد آزمون"
        version.full_clean()

    def test_admin_only_publishes_image_choice_when_each_option_image_is_ready(self):
        from django.urls import reverse

        from accounts.models import User

        with TemporaryDirectory() as media_root, override_settings(MEDIA_ROOT=media_root):
            category = AssessmentCategory.objects.create(code="image-admin", name="تصویری")
            assessment = Assessment.objects.create(code="image-admin-form", title="فرم تصویری", category=category)
            version = AssessmentVersion.objects.create(assessment=assessment, number=1)
            image_bytes = BytesIO()
            Image.new("RGB", (2, 2), color=(18, 61, 77)).save(image_bytes, format="PNG")
            question = Question.objects.create(version=version, source_position=0, type=Question.Type.IMAGE,
                text="", administration_reviewed=True, image_alt="راهنما")
            question.image.save("question.png", ContentFile(image_bytes.getvalue()), save=True)
            options = [QuestionOption.objects.create(question=question, source_position=index, order=index,
                image_alt=f"گزینه {index + 1}") for index in range(2)]
            administrator = User.objects.create_superuser(mobile="09123456780", password="long-admin-password")
            self.client.force_login(administrator)
            url = reverse("admin:assessments_assessmentversion_changelist")
            payload = {"action": "publish_after_review", "_selected_action": str(version.pk)}
            self.client.post(url, payload)
            version.refresh_from_db()
            self.assertEqual(version.status, AssessmentVersion.Status.DRAFT)

            for index, option in enumerate(options):
                option.image.save(f"option-{index}.png", ContentFile(image_bytes.getvalue()), save=True)
            self.client.post(url, payload)
            version.refresh_from_db()
            self.assertEqual(version.status, AssessmentVersion.Status.PUBLISHED)
            self.assertFalse(version.is_clinically_executable)


class AssessmentImporterTests(TestCase):
    def setUp(self):
        self.category = AssessmentCategory.objects.create(code="general", name="عمومی")
        self.user = User.objects.create_user(mobile="09123456789", password="safe-test-password")
        self.media_directory = TemporaryDirectory()
        media_override = override_settings(MEDIA_ROOT=self.media_directory.name)
        media_override.enable()
        self.addCleanup(media_override.disable)
        self.addCleanup(self.media_directory.cleanup)

    def create_v2_assets(self):
        binary = BytesIO()
        Image.new("RGB", (2, 2), color=(18, 61, 77)).save(binary, format="PNG")
        for code in ("synthetic-question-image", "synthetic-option-image-a", "synthetic-option-image-b"):
            asset = AssessmentMediaAsset(code=code, alt=f"دارایی {code}", image=SimpleUploadedFile(f"{code}.png", binary.getvalue()))
            asset.full_clean()
            asset.save()
            binary.seek(0)

    def test_preview_keeps_variable_counts_and_has_no_database_effect(self):
        preview = validate_source(sample_source())
        self.assertEqual(preview.question_count, 1)
        self.assertEqual(preview.option_count, 3)
        self.assertEqual(Assessment.objects.count(), 0)
        self.assertEqual(ImportRecord.objects.count(), 0)

    def test_all_thirteen_legacy_sources_remain_readable_without_importing_them(self):
        root = Path(__file__).resolve().parents[2] / "assessment_sources"
        sources = sorted(root.glob("*.json"))
        self.assertEqual(len(sources), 13)
        for path in sources:
            preview = validate_source(path.read_bytes())
            self.assertGreater(preview.question_count, 0, path.name)
        self.assertEqual(Assessment.objects.count(), 0)
        self.assertEqual(ImportRecord.objects.count(), 0)

    def test_v2_validates_and_imports_all_three_question_types_with_stable_source_positions(self):
        self.create_v2_assets()
        source = v2_source()
        preview = validate_source(source)
        self.assertEqual(preview.schema_version, 2)
        self.assertEqual((preview.question_count, preview.option_count), (3, 6))
        imported = import_source(source, filename="synthetic-v2.json", form_mappings=[{
            "code": "synthetic-v2-form", "category": self.category, "mode": "create",
            "metadata": {"title": "عنوان مدیریت‌شده", "estimated_duration_minutes": 22,
                         "short_description": "توضیح کوتاه", "description": "توضیح کامل",
                         "target_population": "گروه مصنوعی", "instructions": "دستورالعمل مصنوعی",
                         "featured": True, "display_order": 4},
        }])
        assessment = Assessment.objects.get(code="synthetic-v2-form")
        version = AssessmentVersion.objects.get(pk=imported["forms"][0]["version_id"])
        self.assertEqual((assessment.short_description, assessment.estimated_duration_minutes, assessment.display_order), ("توضیح کوتاه", 22, 4))
        self.assertEqual(list(version.questions.order_by("order").values_list("type", "source_id", "source_position")), [
            (Question.Type.SINGLE, "q-text", 7), (Question.Type.MULTIPLE, "q-multi", 9), (Question.Type.IMAGE, "q-image", 11),
        ])
        self.assertEqual(list(version.questions.get(source_id="q-text").options.order_by("order").values_list("source_id", "source_position")), [("text-a", 3), ("text-b", 8)])
        self.assertEqual(version.status, AssessmentVersion.Status.DRAFT)
        self.assertFalse(version.is_clinically_executable)
        self.assertFalse(version.is_development_executable)

    def test_v2_resolves_only_private_admin_uploaded_media_and_rejects_external_or_unknown_refs(self):
        self.create_v2_assets()
        imported = import_source(v2_source(), filename="synthetic-v2-images.json", form_mappings=[{
            "code": "synthetic-v2-form", "category": self.category, "mode": "create",
        }])
        image_question = AssessmentVersion.objects.get(pk=imported["forms"][0]["version_id"]).questions.get(source_id="q-image")
        self.assertEqual(image_question.image_alt, "تصویر سؤال")
        self.assertTrue(image_question.image.name.startswith("assessments/private/assets/"))
        self.assertEqual(image_question.options.count(), 2)

        external = v2_source().replace('"synthetic-question-image"', '"https://example.test/image.png"')
        with self.assertRaises(ImportValidationError):
            validate_source(external)
        unknown = v2_source().replace('"synthetic-question-image"', '"not-uploaded"')
        with self.assertRaises(ImportMappingError):
            import_source(unknown, filename="unknown-media.json", form_mappings=[{
                "code": "should-not-exist", "category": self.category, "mode": "create",
            }])
        self.assertFalse(Assessment.objects.filter(code="should-not-exist").exists())

    def test_v2_rejects_duplicate_source_ids_and_invalid_selection_rules(self):
        repeated = v2_source().replace('"id": "text-b"', '"id": "text-a"')
        with self.assertRaises(ImportValidationError):
            validate_source(repeated)
        invalid_selection = v2_source().replace('"min": 1, "max": 1', '"min": 0, "max": 2', 1)
        with self.assertRaises(ImportValidationError):
            validate_source(invalid_selection)


    def test_exact_persian_text_order_duplicates_and_source_positions_are_preserved(self):
        source = sample_source()
        result = import_source(source, filename="sample.json", codes=["sample-v1"], category=self.category, actor=self.user)
        version = AssessmentVersion.objects.get(pk=result["forms"][0]["version_id"])
        question = version.questions.get(source_position=0)
        self.assertEqual(question.text, "سؤال  یک؟")
        self.assertEqual(question.source_id, "sample-v1:q:1")
        self.assertEqual(question.required, False)
        self.assertEqual(list(question.options.values_list("label", flat=True)), ["آره", "نه", "نه"])
        self.assertEqual(list(question.options.values_list("source_position", flat=True)), [0, 1, 2])
        self.assertEqual(list(question.options.values_list("source_id", flat=True)), [
            "sample-v1:q:1:o:1", "sample-v1:q:1:o:2", "sample-v1:q:1:o:3",
        ])
        self.assertEqual(version.status, AssessmentVersion.Status.DRAFT)
        self.assertFalse(version.is_clinically_executable)

    def test_exact_reimport_is_idempotent(self):
        source = sample_source()
        import_source(source, filename="sample.json", codes=["sample-v1"], category=self.category)
        with self.assertRaises(DuplicateImport):
            import_source(source, filename="copy.json", codes=["sample-v1"], category=self.category)
        self.assertEqual(Assessment.objects.count(), 1)
        self.assertEqual(AssessmentVersion.objects.count(), 1)
        self.assertEqual(ImportRecord.objects.count(), 1)

    def test_changed_source_requires_explicit_new_version(self):
        original = import_source(sample_source(), filename="sample.json", codes=["sample-v1"], category=self.category)
        original_question = AssessmentVersion.objects.get(pk=original["forms"][0]["version_id"]).questions.get()
        with self.assertRaises(ImportMappingError):
            import_source(sample_source(title="تغییر"), filename="sample.json", codes=["sample-v1"], category=self.category)
        result = import_source(sample_source(title="تغییر"), filename="sample.json", codes=["sample-v1"], category=self.category, new_version=True)
        self.assertEqual(result["forms"][0]["version_number"], 2)
        next_question = AssessmentVersion.objects.get(pk=result["forms"][0]["version_id"]).questions.get()
        self.assertEqual(next_question.source_id, original_question.source_id)

    def test_validation_rejects_non_boolean_multi_and_uninspected_fields(self):
        malformed = sample_source().replace('"multi": false', '"multi": "false"')
        with self.assertRaises(ImportValidationError) as caught:
            validate_source(malformed)
        self.assertTrue(any(error["location"].endswith(".multi") for error in caught.exception.errors))
        unsupported = sample_source().replace('"forms":', '"scoring": {}, "forms":')
        with self.assertRaises(ImportValidationError):
            validate_source(unsupported)

    def test_validation_rejects_excessive_json_depth_without_leaking_recursion_error(self):
        nested = "[" * 1200 + "0" + "]" * 1200
        with self.assertRaises(ImportValidationError) as caught:
            validate_source(nested)
        self.assertIn(caught.exception.errors[0]["location"], {"file", "file.json"})

    def test_batch_validator_enforces_file_and_aggregate_byte_limits_before_json_parse(self):
        source = sample_source()
        with self.assertRaises(ImportValidationError) as too_many:
            validate_batch([(f"{index}.json", source) for index in range(MAX_BATCH_FILES + 1)])
        self.assertIn("batch.files", too_many.exception.errors[0]["location"])

        chunk = b" " * (MAX_BATCH_BYTES // 10 + 1)
        with self.assertRaises(ImportValidationError) as too_large:
            validate_batch([(f"{index}.json", chunk) for index in range(10)])
        self.assertIn("batch.size", too_large.exception.errors[0]["location"])

    def test_batch_validator_enforces_aggregate_form_question_and_option_limits(self):
        question = {"question": "سؤال", "multi": False, "options": ["گزینه"]}
        form = {"title": "فرم", "questions": [question]}
        too_many_forms = [
            (f"forms-{index}.json", json.dumps({"forms": [form] * 100}, ensure_ascii=False))
            for index in range(6)
        ]
        with self.assertRaises(ImportValidationError) as forms_error:
            validate_batch(too_many_forms)
        self.assertIn("batch.forms", forms_error.exception.errors[0]["location"])

        thousand_questions = {"title": "فرم", "questions": [question] * 1000}
        too_many_questions = [
            (f"questions-{index}.json", json.dumps({"forms": [thousand_questions]}, ensure_ascii=False))
            for index in range(11)
        ]
        with self.assertRaises(ImportValidationError) as questions_error:
            validate_batch(too_many_questions)
        self.assertIn("batch.questions", questions_error.exception.errors[0]["location"])

        many_options_question = {"question": "سؤال", "multi": False, "options": ["گزینه"] * 100}
        hundred_questions = {"title": "فرم", "questions": [many_options_question] * 100}
        too_many_options = [
            (f"options-{index}.json", json.dumps({"forms": [hundred_questions]}, ensure_ascii=False))
            for index in range(11)
        ]
        with self.assertRaises(ImportValidationError) as options_error:
            validate_batch(too_many_options)
        self.assertIn("batch.options", options_error.exception.errors[0]["location"])

    def test_failed_mapping_rolls_back_all_rows(self):
        with self.assertRaises(ImportMappingError):
            import_source(sample_source(), filename="sample.json", codes=[], category=self.category)
        self.assertEqual(Assessment.objects.count(), 0)
        self.assertEqual(ImportRecord.objects.count(), 0)

    def test_admin_json_import_preview_and_confirmation(self):
        admin_user = User.objects.create_superuser(mobile="09111111111", password="long-admin-password")
        self.client.force_login(admin_user)
        url = reverse("admin:assessments_assessment_import_json")
        upload = SimpleUploadedFile("preview.json", sample_source().encode("utf-8"), content_type="application/json")
        response = self.client.post(url, {"source_files": upload})
        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "پیش‌نمایش")
        preview_token = self.client.session["assessment_import_preview_token"]
        response = self.client.post(url, admin_import_form_data(
            preview_token, self.category, code="admin-import-v1", title="عنوان فارسی",
            short_description="توضیح کوتاه", description="شرح کامل", estimated_duration_minutes="18",
            target_population="گروه هدف", instructions="دستورالعمل", featured="on", display_order="3",
        ))
        self.assertEqual(response.status_code, 302)
        self.assertEqual(AssessmentVersion.objects.get().status, AssessmentVersion.Status.DRAFT)
        self.assertEqual(Question.objects.count(), 1)
        self.assertEqual(QuestionOption.objects.count(), 3)
        imported = Assessment.objects.get(code="admin-import-v1")
        self.assertEqual((imported.title, imported.estimated_duration_minutes, imported.short_description, imported.display_order),
            ("عنوان فارسی", 18, "توضیح کوتاه", 3))
        self.assertFalse(imported.published)

    def test_admin_versioned_json_import_uses_registered_private_media_and_keeps_draft_status(self):
        self.create_v2_assets()
        admin_user = User.objects.create_superuser(mobile="09111111116", password="long-admin-password")
        self.client.force_login(admin_user)
        url = reverse("admin:assessments_assessment_import_json")
        upload = SimpleUploadedFile("versioned.json", v2_source().encode("utf-8"), content_type="application/json")
        preview = self.client.post(url, {"source_files": upload})
        self.assertEqual(preview.status_code, 200)
        self.assertContains(preview, "single_choice_text")
        self.assertContains(preview, 'name="form-0-estimated_duration_minutes"')
        token = self.client.session["assessment_import_preview_token"]
        response = self.client.post(url, admin_import_form_data(
            token, self.category, code="synthetic-v2-form", title="عنوان تأییدشده",
            estimated_duration_minutes="24", instructions="دستورالعمل نهایی",
        ))
        self.assertEqual(response.status_code, 302)
        assessment = Assessment.objects.get(code="synthetic-v2-form")
        version = assessment.versions.get()
        self.assertEqual((assessment.title, assessment.estimated_duration_minutes), ("عنوان تأییدشده", 24))
        self.assertEqual(version.questions.count(), 3)
        self.assertEqual(version.questions.get(source_id="q-image").image.name.split("/")[-1], "synthetic-question-image.png")
        self.assertEqual(version.status, AssessmentVersion.Status.DRAFT)
        self.assertFalse(version.is_clinically_executable)

    def test_admin_import_can_select_public_library_cover_and_upload_a_separate_cover(self):
        from content.models import PublicMediaAsset

        admin_user = User.objects.create_superuser(mobile="09111111118", password="long-admin-password")
        self.client.force_login(admin_user)
        cover_bytes = BytesIO()
        Image.new("RGB", (3, 2), color=(33, 124, 124)).save(cover_bytes, format="PNG")
        cover_asset = PublicMediaAsset(title="جلد مصنوعی", category=PublicMediaAsset.Category.ASSESSMENT,
            alt_text="جلد منتخب", image=SimpleUploadedFile("library-cover.png", cover_bytes.getvalue()))
        cover_asset.full_clean(); cover_asset.save()
        url = reverse("admin:assessments_assessment_import_json")

        first_upload = SimpleUploadedFile("selected-cover.json", sample_source(title="جلد کتابخانه").encode("utf-8"), content_type="application/json")
        self.client.post(url, {"source_files": first_upload})
        token = self.client.session["assessment_import_preview_token"]
        selected = admin_import_form_data(token, self.category, code="selected-cover-form", title="جلد کتابخانه")
        selected["form-0-public_cover_asset"] = str(cover_asset.pk)
        self.assertEqual(self.client.post(url, selected).status_code, 302)
        from_library = Assessment.objects.get(code="selected-cover-form")
        self.assertEqual((from_library.public_cover.name, from_library.public_cover_alt), (cover_asset.image.name, "جلد منتخب"))
        self.assertGreater(cover_asset.usage_count, 0)
        with self.assertRaises(ValidationError):
            cover_asset.delete()

        second_upload = SimpleUploadedFile("uploaded-cover.json", sample_source(title="جلد بارگذاری").encode("utf-8"), content_type="application/json")
        self.client.post(url, {"source_files": second_upload})
        token = self.client.session["assessment_import_preview_token"]
        direct = admin_import_form_data(token, self.category, code="uploaded-cover-form", title="جلد بارگذاری",
            public_cover_alt="جلد مستقل")
        direct["form-0-public_cover"] = SimpleUploadedFile("direct-cover.png", cover_bytes.getvalue(), content_type="image/png")
        self.assertEqual(self.client.post(url, direct).status_code, 302)
        uploaded = Assessment.objects.get(code="uploaded-cover-form")
        self.assertTrue(uploaded.public_cover.name.startswith("public/assessment-covers/"))
        self.assertEqual(uploaded.public_cover_alt, "جلد مستقل")

    def test_admin_batch_applies_metadata_and_category_per_form_and_new_version_preserves_old_content(self):
        other_category = AssessmentCategory.objects.create(code="other-admin-category", name="دستهٔ دوم")
        existing = Assessment.objects.create(code="existing-form", title="عنوان پیشین", category=self.category,
            description="شرح تاریخی", estimated_duration_minutes=10)
        old_version = AssessmentVersion.objects.create(assessment=existing, number=1)
        old_question = Question.objects.create(version=old_version, source_id="historic-id", source_position=4,
            order=0, type=Question.Type.SINGLE, text="متن تاریخی")
        QuestionOption.objects.create(question=old_question, source_id="historic-option", source_position=2, order=0, label="گزینهٔ تاریخی")
        old_version.status = AssessmentVersion.Status.PUBLISHED
        old_version.save()
        source = json.dumps({"forms": [
            {"title": "آزمون جدید", "questions": [{"question": "سؤال جدید", "multi": False, "options": ["الف"]}]},
            {"title": "فرم نسخه تازه", "questions": [{"question": "سؤال نسخه", "multi": False, "options": ["ب"]}]},
        ]}, ensure_ascii=False)
        admin_user = User.objects.create_superuser(mobile="09111111117", password="long-admin-password")
        self.client.force_login(admin_user)
        url = reverse("admin:assessments_assessment_import_json")
        upload = SimpleUploadedFile("batch.json", source.encode("utf-8"), content_type="application/json")
        self.client.post(url, {"source_files": upload})
        token = self.client.session["assessment_import_preview_token"]
        first = admin_import_form_data(token, self.category, code="new-from-batch", index=0, title="فرم اول", estimated_duration_minutes="12")
        second = admin_import_form_data(token, other_category, code="existing-form", index=1, mode="new_version",
            title="عنوان ویرایش‌شده", estimated_duration_minutes="20")
        response = self.client.post(url, {**first, **second})
        self.assertEqual(response.status_code, 302)
        self.assertEqual(Assessment.objects.count(), 2)
        self.assertEqual(AssessmentVersion.objects.filter(assessment=existing).count(), 2)
        existing.refresh_from_db(); old_version.refresh_from_db(); old_question.refresh_from_db()
        self.assertEqual((existing.category, existing.title, existing.estimated_duration_minutes), (other_category, "عنوان ویرایش‌شده", 20))
        self.assertEqual((old_version.status, old_question.text, old_question.source_id), (AssessmentVersion.Status.PUBLISHED, "متن تاریخی", "historic-id"))
        self.assertEqual(AssessmentVersion.objects.get(assessment=existing, number=2).status, AssessmentVersion.Status.DRAFT)
        self.assertEqual(Assessment.objects.get(code="new-from-batch").estimated_duration_minutes, 12)

    def test_staff_without_superuser_privileges_cannot_open_import_flow(self):
        staff_user = User.objects.create_user(
            mobile="09111111114", password="long-staff-password", is_staff=True
        )
        self.client.force_login(staff_user)

        response = self.client.get(reverse("admin:assessments_assessment_import_json"))

        self.assertEqual(response.status_code, 403)
        self.assertEqual(Assessment.objects.count(), 0)

    def test_admin_rejects_content_changed_after_preview(self):
        admin_user = User.objects.create_superuser(mobile="09111111113", password="long-admin-password")
        self.client.force_login(admin_user)
        url = reverse("admin:assessments_assessment_import_json")
        upload = SimpleUploadedFile("preview.json", sample_source().encode("utf-8"), content_type="application/json")
        self.client.post(url, {"source_files": upload})
        session = self.client.session
        session["assessment_import_sources"][0]["source"] = sample_source(title="محتوای تغییرکرده")
        session.save()

        response = self.client.post(url, admin_import_form_data(
            self.client.session["assessment_import_preview_token"], self.category, code="tampered-v1"))

        self.assertEqual(response.status_code, 200)
        self.assertContains(response, "محتوای فایل پس از پیش‌نمایش تغییر کرده است")
        self.assertEqual(Assessment.objects.count(), 0)

    def test_management_command_dry_run_does_not_mutate_database(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / "sample.json"
            path.write_text(sample_source(), encoding="utf-8")
            output = StringIO()
            call_command("import_assessments", str(path), dry_run=True, stdout=output)

        self.assertIn("هیچ تغییری در پایگاه داده انجام نشد", output.getvalue())
        self.assertEqual(Assessment.objects.count(), 0)
        self.assertEqual(ImportRecord.objects.count(), 0)

    def test_management_command_aborts_batch_before_import_if_any_file_is_invalid(self):
        with TemporaryDirectory() as directory:
            valid = Path(directory) / "valid.json"
            invalid = Path(directory) / "invalid.json"
            valid.write_text(sample_source(), encoding="utf-8")
            invalid.write_text('{"forms": [}', encoding="utf-8")
            with self.assertRaises(CommandError):
                call_command(
                    "import_assessments",
                    str(valid),
                    str(invalid),
                    category="general",
                    code=["valid-v1"],
                    stderr=StringIO(),
                )

        self.assertEqual(Assessment.objects.count(), 0)
        self.assertEqual(ImportRecord.objects.count(), 0)

    def test_management_command_rolls_back_whole_batch_on_mapping_error(self):
        existing = Assessment.objects.create(code="existing-v1", title="پیشین", category=self.category)
        with TemporaryDirectory() as directory:
            first = Path(directory) / "first.json"
            second = Path(directory) / "second.json"
            first.write_text(sample_source(title="اول"), encoding="utf-8")
            second.write_text(sample_source(title="دوم"), encoding="utf-8")
            with self.assertRaises(CommandError):
                call_command(
                    "import_assessments",
                    str(first),
                    str(second),
                    category="general",
                    code=["new-v1", existing.code],
                    stdout=StringIO(),
                    stderr=StringIO(),
                )

        self.assertEqual(Assessment.objects.count(), 1)
        self.assertFalse(Assessment.objects.filter(code="new-v1").exists())
        self.assertEqual(ImportRecord.objects.count(), 0)


class AssessmentImporterConcurrencyTests(TransactionTestCase):
    databases = {"default"}

    def setUp(self):
        self.category = AssessmentCategory.objects.create(code="concurrent-general", name="عمومی")

    @skipUnlessDBFeature("has_select_for_update")
    def test_concurrent_duplicate_import_commits_only_one_draft(self):
        source = sample_source()
        barrier = Barrier(2)

        def do_import():
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                try:
                    import_source(source, filename="parallel.json", codes=["parallel-form"], category=self.category)
                    return "imported"
                except DuplicateImport:
                    return "duplicate"
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            outcomes = list(pool.map(lambda _: do_import(), range(2)))

        self.assertCountEqual(outcomes, ["imported", "duplicate"])
        self.assertEqual(Assessment.objects.filter(code="parallel-form").count(), 1)
        self.assertEqual(AssessmentVersion.objects.filter(assessment__code="parallel-form").count(), 1)
        self.assertEqual(ImportRecord.objects.count(), 1)

    def test_admin_bulk_import_is_atomic_when_a_file_was_already_imported(self):
        admin_user = User.objects.create_superuser(mobile="09111111112", password="long-admin-password")
        self.client.force_login(admin_user)
        url = reverse("admin:assessments_assessment_import_json")
        source = sample_source()
        import_source(source, filename="prior.json", codes=["prior-v1"], category=self.category)
        first = SimpleUploadedFile("new.json", sample_source(title="جدید").encode("utf-8"), content_type="application/json")
        duplicate = SimpleUploadedFile("prior.json", source.encode("utf-8"), content_type="application/json")
        response = self.client.post(url, {"source_files": [first, duplicate]})
        self.assertEqual(response.status_code, 200)
        response = self.client.post(url, {
            **admin_import_form_data(self.client.session["assessment_import_preview_token"], self.category, code="new-v1", index=0),
            **admin_import_form_data(self.client.session["assessment_import_preview_token"], self.category, code="prior-v1", index=1),
        })
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Assessment.objects.count(), 1)
        self.assertFalse(Assessment.objects.filter(code="new-v1").exists())

    def test_admin_multi_file_confirmation_is_bound_to_the_latest_preview(self):
        admin_user = User.objects.create_superuser(mobile="09111111115", password="long-admin-password")
        self.client.force_login(admin_user)
        url = reverse("admin:assessments_assessment_import_json")

        old_upload = SimpleUploadedFile("old.json", sample_source(title="قدیمی").encode("utf-8"), content_type="application/json")
        self.client.post(url, {"source_files": old_upload})
        old_token = self.client.session["assessment_import_preview_token"]

        first = SimpleUploadedFile("first.json", sample_source(title="اول").encode("utf-8"), content_type="application/json")
        second = SimpleUploadedFile("second.json", sample_source(title="دوم").encode("utf-8"), content_type="application/json")
        preview = self.client.post(url, {"source_files": [first, second]})
        self.assertContains(preview, "first.json")
        self.assertContains(preview, "second.json")
        current_token = self.client.session["assessment_import_preview_token"]
        self.assertNotEqual(old_token, current_token)

        stale_confirmation = self.client.post(url, {
            **admin_import_form_data(old_token, self.category, code="stale-v1"),
        })
        self.assertEqual(stale_confirmation.status_code, 200)
        self.assertContains(stale_confirmation, "نشست پیش‌نمایش منقضی شده است")
        self.assertEqual(Assessment.objects.count(), 0)
        self.assertEqual(ImportRecord.objects.count(), 0)

        confirmed = self.client.post(url, {
            **admin_import_form_data(current_token, self.category, code="first-v1", index=0),
            **admin_import_form_data(current_token, self.category, code="second-v1", index=1),
        })
        self.assertEqual(confirmed.status_code, 302)
        self.assertEqual(Assessment.objects.count(), 2)
        self.assertEqual(AssessmentVersion.objects.filter(status=AssessmentVersion.Status.DRAFT).count(), 2)
        self.assertEqual(ImportRecord.objects.count(), 2)
