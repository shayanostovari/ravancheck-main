import secrets

from django import forms
from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied, ValidationError
from django.core.validators import FileExtensionValidator
from django.db import transaction
from django.db.models import Count, Max, Prefetch
from django.forms.models import BaseInlineFormSet
from django.http import FileResponse, Http404, HttpResponseRedirect
from django.template.response import TemplateResponse
from django.urls import path, reverse
from django.utils import timezone

from core.admin import PlatformOwnerOnlyAdmin
from content.models import PublicMediaAsset
from .importer import (
    MAX_BATCH_FILES,
    MAX_FILE_BYTES,
    DuplicateImport,
    ImportMappingError,
    ImportValidationError,
    import_source,
    validate_source,
    validate_batch,
)
from .media import inspect_assessment_image
from .models import Assessment, AssessmentCategory, AssessmentMediaAsset, AssessmentVersion, ImportRecord, Question, QuestionOption, validate_assessment_image


def _private_assessment_image_response(request, image):
    if not request.user.is_superuser:
        raise PermissionDenied
    if not image:
        raise Http404
    try:
        details = inspect_assessment_image(image)
        source = image.open("rb")
    except (OSError, ValueError):
        raise Http404
    response = FileResponse(source, content_type=details.content_type)
    response["Content-Disposition"] = f'inline; filename="assessment-preview.{details.extension}"'
    response["X-Content-Type-Options"] = "nosniff"
    response["Referrer-Policy"] = "no-referrer"
    response["Cache-Control"] = "private, no-store"
    response["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return response


class PositionedInlineFormSet(BaseInlineFormSet):
    def save_new(self, form, commit=True):
        instance = form.instance
        if getattr(instance, "source_position", None) is None:
            related_name = self.model._meta.get_field(self.fk.name).remote_field.related_name
            related = getattr(self.instance, related_name)
            values = related.aggregate(source=Max("source_position"), order=Max("order"))
            instance.source_position = (values["source"] if values["source"] is not None else -1) + 1
            if not instance.order:
                instance.order = (values["order"] if values["order"] is not None else -1) + 1
        return super().save_new(form, commit)


class OptionInlineFormSet(PositionedInlineFormSet):
    def clean(self):
        super().clean()
        if any(self.errors):
            return
        values = [form.cleaned_data for form in self.forms if form.cleaned_data and not form.cleaned_data.get("DELETE")]
        question = self.instance
        count = len(values)
        if count == 0:
            raise ValidationError("هر سؤال باید دست‌کم یک گزینه داشته باشد.")
        minimum, maximum = question.selection_min, question.selection_max
        if minimum is not None and minimum > count:
            raise ValidationError("حداقل انتخاب از شمار گزینه‌های باقی‌مانده بیشتر است.")
        if maximum is not None and maximum > count:
            raise ValidationError("حداکثر انتخاب از شمار گزینه‌های باقی‌مانده بیشتر است.")
        if question.required and (minimum is None or minimum < 1):
            raise ValidationError("برای سؤال اجباری، حداقل انتخاب باید دست‌کم یک باشد.")
        if question.type in {Question.Type.SINGLE, Question.Type.IMAGE} and maximum not in (None, 1):
            raise ValidationError("برای سؤال تک‌انتخابی، حداکثر انتخاب باید یک باشد.")


class QuestionInline(admin.TabularInline):
    model = Question
    extra = 0
    fields = ("source_position", "order", "type", "text", "instructions", "image", "image_preview", "image_alt", "required", "selection_min", "selection_max", "administration_reviewed")
    readonly_fields = ("source_position", "image_preview")
    formset = PositionedInlineFormSet

    def get_readonly_fields(self, request, obj=None):
        if obj and obj.status != AssessmentVersion.Status.DRAFT:
            return (*tuple(field.name for field in Question._meta.fields), "image_preview")
        return super().get_readonly_fields(request, obj)

    def has_add_permission(self, request, obj=None):
        return bool(obj and obj.status == AssessmentVersion.Status.DRAFT)

    def has_delete_permission(self, request, obj=None):
        return bool(obj and obj.status == AssessmentVersion.Status.DRAFT)

    @admin.display(description="پیش‌نمایش خصوصی")
    def image_preview(self, obj):
        from django.utils.html import format_html
        if not obj or not obj.image:
            return "—"
        url = reverse("admin:assessments_assessmentversion_question_image", args=(obj.pk,))
        return format_html('<a href="{}" target="_blank" rel="noopener noreferrer">نمایش امن</a>', url)


class AssessmentAdminForm(forms.ModelForm):
    public_cover_asset = forms.ModelChoiceField(label="انتخاب از کتابخانهٔ رسانهٔ عمومی", queryset=PublicMediaAsset.objects.none(), required=False, empty_label="بدون انتخاب تازه")
    source_references = forms.JSONField(label="منابع و شناسه‌های منبع", required=False,
        help_text="فهرست JSON از منابع یا شناسه‌های منبع. نمونه: [\"شناسه یا ارجاع ثبت‌شده\"]. این داده به‌تنهایی مجوز انتشار ایجاد نمی‌کند.",
        widget=forms.Textarea(attrs={"rows": 4, "dir": "ltr", "spellcheck": "false"}))
    license_metadata = forms.JSONField(label="فرادادهٔ مجوز و حقوق", required=False,
        help_text="شیء JSON برای اطلاعات ثبت‌شدهٔ مجوز؛ وضعیت خالی یا نامشخص را به‌عنوان تأییدشده تفسیر نکنید.",
        widget=forms.Textarea(attrs={"rows": 4, "dir": "ltr", "spellcheck": "false"}))
    clinical_validation_metadata = forms.JSONField(label="فرادادهٔ بازبینی علمی", required=False,
        help_text="شیء JSON برای مستندات بازبینی تأمین‌شده توسط مالک یا بازبین. این فیلد مجوز اجرای بالینی را فعال نمی‌کند.",
        widget=forms.Textarea(attrs={"rows": 4, "dir": "ltr", "spellcheck": "false"}))
    seo_title = forms.CharField(label="عنوان SEO", max_length=200, required=False)
    seo_description = forms.CharField(label="شرح SEO", max_length=300, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    canonical_url = forms.CharField(label="نشانی canonical", max_length=500, required=False)
    social_title = forms.CharField(label="عنوان اشتراک اجتماعی", max_length=200, required=False)
    social_description = forms.CharField(label="شرح اشتراک اجتماعی", max_length=300, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    social_image_url = forms.CharField(label="تصویر اشتراک عمومی", max_length=500, required=False)
    robots = forms.ChoiceField(label="دستور نمایه‌سازی", required=False, choices=(
        ("", "پیش‌فرض سایت"), ("index, follow", "نمایه‌سازی و دنبال‌کردن پیوندها"),
        ("noindex, follow", "بدون نمایه‌سازی؛ دنبال‌کردن پیوندها"),
        ("noindex, nofollow", "بدون نمایه‌سازی و دنبال‌کردن پیوندها"),
        ("noindex, nofollow, noarchive", "بدون نمایه‌سازی، پیوند و نسخهٔ بایگانی"),
    ))

    class Meta:
        model = Assessment
        exclude = ("seo", "scientific_metadata")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["public_cover_asset"].queryset = PublicMediaAsset.objects.filter(category=PublicMediaAsset.Category.ASSESSMENT).order_by("title")
        scientific = self.instance.scientific_metadata if isinstance(self.instance.scientific_metadata, dict) else {}
        self.fields["source_references"].initial = scientific.get("source_references", [])
        self.fields["license_metadata"].initial = scientific.get("license_metadata", {})
        self.fields["clinical_validation_metadata"].initial = scientific.get("clinical_validation_metadata", {})
        seo = self.instance.seo if isinstance(self.instance.seo, dict) else {}
        image = seo.get("ogImage", "")
        self.fields["seo_title"].initial = seo.get("title", "")
        self.fields["seo_description"].initial = seo.get("description", "")
        self.fields["canonical_url"].initial = seo.get("canonicalUrl", "")
        self.fields["social_title"].initial = seo.get("ogTitle", "")
        self.fields["social_description"].initial = seo.get("ogDescription", "")
        self.fields["social_image_url"].initial = image.get("url", "") if isinstance(image, dict) else image if isinstance(image, str) else ""
        self.fields["robots"].initial = seo.get("robots", "")

    def clean(self):
        cleaned = super().clean()
        if cleaned.get("public_cover_asset") and self.files.get("public_cover"):
            self.add_error("public_cover_asset", "تصویر را یا بارگذاری کنید یا از کتابخانه انتخاب کنید؛ هر دو هم‌زمان مجاز نیست.")
        source_references = cleaned.get("source_references")
        if source_references is None:
            source_references = []
        if not isinstance(source_references, list) or any(not isinstance(item, str) or not item.strip() for item in source_references):
            self.add_error("source_references", "منابع باید فهرستی از رشته‌های غیرخالی JSON باشند.")
        license_metadata = cleaned.get("license_metadata")
        if license_metadata is None:
            license_metadata = {}
        if not isinstance(license_metadata, dict):
            self.add_error("license_metadata", "فرادادهٔ مجوز باید یک شیء JSON باشد.")
        clinical_metadata = cleaned.get("clinical_validation_metadata")
        if clinical_metadata is None:
            clinical_metadata = {}
        if not isinstance(clinical_metadata, dict):
            self.add_error("clinical_validation_metadata", "فرادادهٔ بازبینی علمی باید یک شیء JSON باشد.")
        scientific = dict(self.instance.scientific_metadata) if isinstance(self.instance.scientific_metadata, dict) else {}
        for key, value in (("source_references", source_references), ("license_metadata", license_metadata),
                           ("clinical_validation_metadata", clinical_metadata)):
            if value:
                scientific[key] = value
            else:
                scientific.pop(key, None)
        seo = dict(self.instance.seo) if isinstance(self.instance.seo, dict) else {}
        mapping = {"seo_title": "title", "seo_description": "description", "canonical_url": "canonicalUrl",
                   "social_title": "ogTitle", "social_description": "ogDescription", "robots": "robots"}
        for field, key in mapping.items():
            value = (cleaned.get(field) or "").strip()
            if field == "canonical_url" and value and not ((value.startswith("/") and not value.startswith("//")) or value.startswith("https://")):
                self.add_error(field, "نشانی canonical باید مسیر هم‌دامنه یا HTTPS باشد.")
            if value:
                seo[key] = value
            else:
                seo.pop(key, None)
        image_url = (cleaned.get("social_image_url") or "").strip()
        if image_url and not ((image_url.startswith("/media/public/") and not image_url.startswith("//")) or image_url.startswith("https://")):
            self.add_error("social_image_url", "تصویر باید از رسانهٔ عمومی هم‌دامنه یا HTTPS باشد.")
        if image_url:
            previous = seo.get("ogImage") if isinstance(seo.get("ogImage"), dict) else {}
            seo["ogImage"] = {"url": image_url, "alt": previous.get("alt", "")}
        else:
            seo.pop("ogImage", None)
        if not self.errors:
            cleaned["seo_payload"] = seo
            cleaned["scientific_metadata_payload"] = scientific
        return cleaned

    def save(self, commit=True):
        obj = super().save(commit=False)
        obj.seo = self.cleaned_data["seo_payload"]
        obj.scientific_metadata = self.cleaned_data["scientific_metadata_payload"]
        asset = self.cleaned_data.get("public_cover_asset")
        if asset and not self.files.get("public_cover"):
            obj.public_cover = asset.image
            obj.public_cover_alt = obj.public_cover_alt or asset.alt_text
        if commit:
            obj.save()
            self.save_m2m()
        return obj

    def has_delete_permission(self, request, obj=None):
        return bool(obj and obj.status == AssessmentVersion.Status.DRAFT)


class AssessmentImportForm(forms.Form):
    mode = forms.ChoiceField(label="روش ورود", choices=(("create", "ساخت آزمون جدید"), ("new_version", "ساخت نسخهٔ پیش‌نویس تازه")))
    code = forms.SlugField(label="شناسهٔ پایدار آزمون", max_length=100)
    category = forms.ModelChoiceField(label="دستهٔ آزمون", queryset=AssessmentCategory.objects.none(), empty_label="انتخاب دسته")
    title = forms.CharField(label="عنوان فارسی", max_length=300)
    english_title = forms.CharField(label="عنوان انگلیسی", max_length=300, required=False)
    short_description = forms.CharField(label="توضیح کوتاه", max_length=500, required=False, widget=forms.Textarea(attrs={"rows": 2}))
    description = forms.CharField(label="توضیح کامل", required=False, widget=forms.Textarea(attrs={"rows": 4}))
    target_population = forms.CharField(label="جامعهٔ هدف", max_length=300, required=False)
    estimated_duration_minutes = forms.IntegerField(label="زمان تقریبی (دقیقه)", min_value=1, max_value=1440, required=False)
    instructions = forms.CharField(label="دستورالعمل مراجع", required=False, widget=forms.Textarea(attrs={"rows": 3}))
    featured = forms.BooleanField(label="نمایش به‌عنوان آزمون ویژه", required=False)
    display_order = forms.IntegerField(label="ترتیب نمایش", min_value=0, max_value=1_000_000, initial=0)
    catalog_visible = forms.BooleanField(label="نمایش در کاتالوگ پس از انتشار", required=False, initial=True)
    public_cover = forms.ImageField(label="تصویر عمومی کاتالوگ", required=False,
        validators=[FileExtensionValidator(["png", "jpg", "jpeg", "webp"]), validate_assessment_image])
    public_cover_asset = forms.ModelChoiceField(label="یا انتخاب از کتابخانهٔ رسانهٔ عمومی", queryset=PublicMediaAsset.objects.none(), required=False, empty_label="بدون انتخاب")
    public_cover_alt = forms.CharField(label="متن جایگزین تصویر عمومی", max_length=300, required=False)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["category"].queryset = AssessmentCategory.objects.order_by("order", "name")
        self.fields["public_cover_asset"].queryset = PublicMediaAsset.objects.filter(category=PublicMediaAsset.Category.ASSESSMENT).order_by("title")

    def clean(self):
        cleaned = super().clean()
        cover = cleaned.get("public_cover") or cleaned.get("public_cover_asset")
        if cleaned.get("public_cover") and cleaned.get("public_cover_asset"):
            self.add_error("public_cover_asset", "تصویر را یا بارگذاری کنید یا از کتابخانه انتخاب کنید؛ هر دو هم‌زمان مجاز نیست.")
        if (cover or cleaned.get("public_cover_alt")) and not (cleaned.get("public_cover_alt") or "").strip():
            if cleaned.get("public_cover_asset"):
                cleaned["public_cover_alt"] = cleaned["public_cover_asset"].alt_text
            else:
                self.add_error("public_cover_alt", "برای تصویر عمومی متن جایگزین وارد کنید.")
        return cleaned


@admin.register(AssessmentCategory)
class AssessmentCategoryAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("name", "code", "icon", "order", "visible")
    list_editable = ("order", "visible")
    search_fields = ("name", "code", "description")
    ordering = ("order", "name")
    readonly_fields = ("image_preview",)
    fieldsets = (
        ("دسته‌بندی", {"fields": ("code", "name", "description", "icon", "order", "visible")} ),
        ("تصویر عمومی", {"fields": ("image", "image_alt", "image_preview")} ),
    )

    @admin.display(description="پیش‌نمایش تصویر")
    def image_preview(self, obj):
        from django.utils.html import format_html
        return format_html('<img src="{}" alt="{}" style="max-height:120px;max-width:240px;object-fit:contain">', obj.image.url, obj.image_alt) if obj and obj.image else "تصویری بارگذاری نشده است."


@admin.register(Assessment)
class AssessmentAdmin(PlatformOwnerOnlyAdmin):
    form = AssessmentAdminForm
    list_display = ("title", "code", "category", "question_count_display", "estimated_duration_minutes", "featured", "published", "catalog_visible", "display_order")
    list_filter = ("category", "featured", "published", "catalog_visible")
    list_editable = ("featured", "catalog_visible", "display_order")
    search_fields = ("title", "english_title", "code", "short_description", "description", "target_population")
    list_select_related = ("category",)
    readonly_fields = ("created_at", "updated_at", "current_version_display", "question_count_display", "public_cover_preview")
    actions = ("unpublish_assessments",)
    change_list_template = "admin/assessments/assessment/change_list.html"
    fieldsets = (
        ("هویت", {"fields": ("code", "title", "english_title", "category")}),
        ("محتوا", {"fields": ("short_description", "description", "target_population", "estimated_duration_minutes", "instructions", "public_cover", "public_cover_asset", "public_cover_alt", "public_cover_preview")}),
        ("منابع و بازبینی علمی", {"fields": ("source_references", "license_metadata", "clinical_validation_metadata")}),
        ("بهینه‌سازی برای جست‌وجو", {"fields": ("seo_title", "seo_description", "canonical_url", "social_title", "social_description", "social_image_url", "robots")} ),
        ("نمایش", {"fields": ("featured", "display_order", "catalog_visible", "published", "current_version_display", "question_count_display")}),
        ("زمان‌ها", {"fields": ("created_at", "updated_at")}),
    )

    def get_queryset(self, request):
        return super().get_queryset(request).select_related("category").prefetch_related(Prefetch(
            "versions", queryset=AssessmentVersion.objects.filter(status=AssessmentVersion.Status.PUBLISHED)
            .annotate(_question_count=Count("questions")).order_by("-number"), to_attr="_published_versions"))

    @admin.action(description="برداشتن از فهرست عمومی")
    def unpublish_assessments(self, request, queryset):
        queryset.update(published=False)

    @admin.display(description="نسخهٔ جاری")
    def current_version_display(self, obj):
        version = obj.current_version if obj else None
        return str(version) if version else "نسخهٔ منتشرشده ندارد"

    @admin.display(description="شمار سؤال نسخهٔ جاری")
    def question_count_display(self, obj):
        count = obj.question_count if obj else None
        return count if count is not None else "—"

    @admin.display(description="پیش‌نمایش تصویر عمومی")
    def public_cover_preview(self, obj):
        from django.utils.html import format_html
        return format_html('<img src="{}" alt="{}" style="max-height:140px;max-width:260px;object-fit:contain">', obj.public_cover.url, obj.public_cover_alt) if obj and obj.public_cover else "تصویر عمومی ثبت نشده است."

    def get_urls(self):
        urls = super().get_urls()
        custom = [path("import-json/", self.admin_site.admin_view(self.import_json_view), name="assessments_assessment_import_json")]
        return custom + urls

    def import_json_view(self, request):
        if not self.has_add_permission(request):
            raise PermissionDenied
        errors = []
        previews = []
        staged = request.session.get("assessment_import_sources", [])
        bound_data = request.POST if request.method == "POST" and request.POST.get("confirm") else None
        bound_files = request.FILES if bound_data is not None else None
        if request.method == "POST":
            if request.POST.get("confirm"):
                try:
                    expected_token = request.session.get("assessment_import_preview_token")
                    submitted_token = request.POST.get("preview_token")
                    if (
                        not staged
                        or not isinstance(expected_token, str)
                        or not isinstance(submitted_token, str)
                        or not secrets.compare_digest(submitted_token, expected_token)
                    ):
                        raise ImportMappingError("نشست پیش‌نمایش منقضی شده است؛ فایل‌ها را دوباره بارگذاری کنید.")
                    preview_items = []
                    for item in staged:
                        checked = validate_source(item["source"])
                        if checked.sha256 != item["sha256"]:
                            raise ImportMappingError("محتوای فایل پس از پیش‌نمایش تغییر کرده است؛ دوباره بارگذاری کنید.")
                        preview_items.append((item, checked))
                    mappings = []
                    for form_index, source_form in enumerate(form for _, preview in preview_items for form in preview.forms):
                        metadata_form = AssessmentImportForm(request.POST, request.FILES, prefix=f"form-{form_index}")
                        if not metadata_form.is_valid():
                            for field, field_errors in metadata_form.errors.items():
                                label = metadata_form.fields[field].label if field in metadata_form.fields else field
                                errors.extend(f"فرم {form_index + 1} · {label}: {message}" for message in field_errors)
                            continue
                        cleaned = metadata_form.cleaned_data
                        metadata = {key: cleaned[key] for key in (
                            "title", "english_title", "short_description", "description", "target_population",
                            "estimated_duration_minutes", "instructions", "featured", "display_order",
                            "catalog_visible", "public_cover_alt",
                        )}
                        if cleaned.get("public_cover"):
                            metadata["public_cover"] = cleaned["public_cover"]
                        elif cleaned.get("public_cover_asset"):
                            metadata["public_cover"] = cleaned["public_cover_asset"].image
                            metadata["public_cover_alt"] = cleaned["public_cover_asset"].alt_text
                        mappings.append({"code": cleaned["code"], "category": cleaned["category"],
                            "mode": cleaned["mode"], "metadata": metadata})
                    if errors:
                        raise ImportMappingError("فرادادهٔ هر فرم را اصلاح کنید.")
                    if len({item["code"] for item in mappings}) != len(mappings):
                        raise ImportMappingError("شناسه‌های آزمون در یک نوبت باید یکتا باشند.")
                    totals = {"files": len(staged), "forms": 0, "questions": 0, "options": 0}
                    with transaction.atomic():
                        mapping_cursor = 0
                        for item, preview_item in preview_items:
                            selected_mappings = mappings[mapping_cursor:mapping_cursor + len(preview_item.forms)]
                            mapping_cursor += len(preview_item.forms)
                            result = import_source(
                                item["source"],
                                filename=item["filename"],
                                actor=request.user,
                                form_mappings=selected_mappings,
                            )
                            totals["forms"] += len(result["forms"])
                            totals["questions"] += result["question_count"]
                            totals["options"] += result["option_count"]
                    request.session.pop("assessment_import_sources", None)
                    request.session.pop("assessment_import_preview_token", None)
                    self.message_user(request, f"{totals['files']} فایل و {totals['forms']} فرم به‌صورت پیش‌نویس وارد شد؛ {totals['questions']} سؤال و {totals['options']} گزینه.", messages.SUCCESS)
                    return HttpResponseRedirect(reverse("admin:assessments_assessment_changelist"))
                except DuplicateImport:
                    errors = ["این فایل قبلاً وارد شده است و تغییر تازه‌ای در پایگاه داده انجام نشد."]
                except (ImportValidationError, ImportMappingError, AssessmentCategory.DoesNotExist, ValidationError) as exc:
                    details = getattr(exc, "errors", None)
                    if details:
                        errors.extend(f"{item['location']}: {item['message']}" for item in details)
                    elif not errors:
                        errors = [str(exc)]
            else:
                # A new upload invalidates prior previews, including other open admin tabs.
                request.session.pop("assessment_import_sources", None)
                request.session.pop("assessment_import_preview_token", None)
                uploads = request.FILES.getlist("source_files")
                if not uploads:
                    errors = ["یک یا چند فایل JSON برای بررسی انتخاب کنید."]
                elif len(uploads) > MAX_BATCH_FILES:
                    errors = [f"حداکثر {MAX_BATCH_FILES} فایل در هر نوبت مجاز است."]
                else:
                    try:
                        raw_sources = []
                        for upload in uploads:
                            raw = upload.read(MAX_FILE_BYTES + 1)
                            raw_sources.append((upload.name[:255], raw))
                        batch_previews = validate_batch(raw_sources)
                        staged = []
                        for (filename, raw), preview in zip(raw_sources, batch_previews, strict=True):
                            staged.append({"filename": filename, "source": raw.decode("utf-8"), "sha256": preview.sha256})
                            previews.append({"filename": filename, "preview": preview})
                        request.session["assessment_import_sources"] = staged
                        request.session["assessment_import_preview_token"] = secrets.token_urlsafe(32)
                        request.session.save()
                        staged = request.session["assessment_import_sources"]
                    except ImportValidationError as exc:
                        details = getattr(exc, "errors", None)
                        errors = [f"{item['location']}: {item['message']}" for item in details] if details else [str(exc)]
                        previews = []

        previews = []
        form_index = 0
        for item in staged:
            try:
                preview_item = validate_source(item["source"])
            except ImportValidationError:
                continue
            form_entries = []
            for source_form in preview_item.forms:
                code = source_form.get("code", "")
                existing = Assessment.objects.filter(code=code).first() if code else None
                initial = {
                    "mode": "new_version" if existing else "create",
                    "code": code,
                    "category": existing.category_id if existing else (AssessmentCategory.objects.filter(code=source_form.get("category_code", "")).values_list("pk", flat=True).first() or None),
                    "title": existing.title if existing else source_form["title"],
                    "english_title": existing.english_title if existing else source_form.get("english_title", ""),
                    "short_description": existing.short_description if existing else source_form.get("short_description", ""),
                    "description": existing.description if existing else source_form.get("description", ""),
                    "target_population": existing.target_population if existing else source_form.get("target_population", ""),
                    "estimated_duration_minutes": existing.estimated_duration_minutes if existing else source_form.get("duration_minutes"),
                    "instructions": existing.instructions if existing else source_form.get("instructions", ""),
                    "featured": existing.featured if existing else source_form.get("featured", False),
                    "display_order": existing.display_order if existing else source_form.get("display_order", 0),
                    "catalog_visible": existing.catalog_visible if existing else True,
                    "public_cover_alt": existing.public_cover_alt if existing else "",
                }
                metadata_form = AssessmentImportForm(bound_data, bound_files, prefix=f"form-{form_index}", initial=initial)
                form_entries.append({"form": metadata_form, "source": source_form, "form_index": form_index})
                form_index += 1
            previews.append({"filename": item["filename"], "preview": preview_item, "forms": form_entries})

        context = {
            **self.admin_site.each_context(request),
            "title": "وارد کردن آزمون از فایل JSON",
            "opts": self.model._meta,
            "previews": previews,
            "preview_token": request.session.get("assessment_import_preview_token", ""),
            "errors": errors,
            "categories": AssessmentCategory.objects.order_by("order", "name"),
            "has_preview": bool(request.session.get("assessment_import_sources")),
        }
        return TemplateResponse(request, "admin/assessments/import_json.html", context)


@admin.register(AssessmentVersion)
class AssessmentVersionAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("assessment", "number", "status", "source_filename", "created_at")
    list_filter = ("status", "assessment__category")
    search_fields = ("assessment__title", "assessment__code", "source_filename", "source_sha256")
    list_select_related = ("assessment", "created_by")
    readonly_fields = ("id", "assessment", "number", "status", "source_sha256", "source_filename", "created_by", "created_at", "published_at", "reviewed_by", "reviewed_at", "is_clinically_executable", "cover_preview")
    inlines = (QuestionInline,)
    actions = ("publish_after_review", "create_next_draft_versions")

    def get_urls(self):
        urls = super().get_urls()
        custom = [
            path("private-media/version-cover/<uuid:version_id>/", self.admin_site.admin_view(self.version_cover_preview), name="assessments_assessmentversion_cover_image"),
            path("private-media/question/<uuid:question_id>/", self.admin_site.admin_view(self.question_image_preview), name="assessments_assessmentversion_question_image"),
        ]
        return custom + urls

    @admin.display(description="پیش‌نمایش جلد خصوصی")
    def cover_preview(self, obj):
        from django.utils.html import format_html
        if not obj or not obj.cover:
            return "—"
        return format_html('<a href="{}" target="_blank" rel="noopener noreferrer">نمایش امن</a>', reverse("admin:assessments_assessmentversion_cover_image", args=(obj.pk,)))

    def version_cover_preview(self, request, version_id):
        version = AssessmentVersion.objects.filter(pk=version_id).first()
        if not version or not self.has_view_permission(request, version):
            raise Http404
        return _private_assessment_image_response(request, version.cover)

    def question_image_preview(self, request, question_id):
        question = Question.objects.select_related("version").filter(pk=question_id).first()
        if not question or not self.has_view_permission(request, question.version):
            raise Http404
        return _private_assessment_image_response(request, question.image)

    @admin.action(description="ساخت نسخهٔ پیش‌نویس بعدی با حفظ نسخهٔ منتشرشده")
    def create_next_draft_versions(self, request, queryset):
        created = 0
        for source in queryset.select_related("assessment").prefetch_related("questions__options"):
            if source.status != AssessmentVersion.Status.PUBLISHED:
                self.message_user(request, f"نسخهٔ {source} منتشرشده نیست؛ نسخهٔ تازه ساخته نشد.", messages.WARNING)
                continue
            with transaction.atomic():
                locked = AssessmentVersion.objects.select_for_update().get(pk=source.pk)
                number = (AssessmentVersion.objects.filter(assessment=locked.assessment).aggregate(value=Max("number"))["value"] or 0) + 1
                draft = AssessmentVersion.objects.create(assessment=locked.assessment, number=number,
                    instructions=locked.instructions, cover=locked.cover.name if locked.cover else "", cover_alt=locked.cover_alt,
                    created_by=request.user)
                for question in locked.questions.all():
                    copied = Question.objects.create(version=draft, source_id=question.source_id,
                        source_position=question.source_position, order=question.order, type=question.type,
                        text=question.text, instructions=question.instructions, image=question.image.name if question.image else "",
                        image_alt=question.image_alt, required=question.required, administration_reviewed=question.administration_reviewed,
                        selection_min=question.selection_min, selection_max=question.selection_max, metadata=question.metadata)
                    for option in question.options.all():
                        QuestionOption.objects.create(question=copied, source_id=option.source_id,
                            source_position=option.source_position, order=option.order, label=option.label,
                            image=option.image.name if option.image else "", image_alt=option.image_alt, metadata=option.metadata)
                created += 1
        self.message_user(request, f"{created} پیش‌نویس نسخهٔ تازه ساخته شد؛ نسخه‌های قبلی بدون تغییر باقی ماندند.", messages.SUCCESS if created else messages.WARNING)

    @admin.action(description="انتشار در فهرست عمومی پس از بازبینی کامل (اجرای بالینی همچنان غیرفعال است)")
    def publish_after_review(self, request, queryset):
        for version in queryset.select_related("assessment"):
            questions = list(version.questions.prefetch_related("options"))
            eligible = bool(questions)
            for question in questions:
                options = list(question.options.all())
                eligible = eligible and bool((question.text or "").strip() or question.image) and question.administration_reviewed and bool(options)
                eligible = eligible and (not question.image or bool(question.image_alt.strip()))
                if question.type == Question.Type.IMAGE:
                    eligible = eligible and all(option.image and option.image_alt.strip() for option in options)
                else:
                    eligible = eligible and all(option.label.strip() for option in options)
            if not eligible:
                self.message_user(request, f"نسخهٔ {version} منتشر نشد؛ متن/گزینه/نوع اجرا یا بازبینی سؤال‌ها کامل نیست.", messages.ERROR)
                continue
            version.status = AssessmentVersion.Status.PUBLISHED
            version.reviewed_by = request.user
            version.reviewed_at = timezone.now()
            version.is_clinically_executable = False
            version.save()
            self.message_user(request, f"نسخهٔ {version} در فهرست منتشر شد؛ اجرای بالینی همچنان غیرفعال است.", messages.SUCCESS)

    def get_readonly_fields(self, request, obj=None):
        if obj and obj.status != AssessmentVersion.Status.DRAFT:
            return (*tuple(field.name for field in AssessmentVersion._meta.fields), "cover_preview")
        return super().get_readonly_fields(request, obj)

    def has_change_permission(self, request, obj=None):
        if obj and obj.status != AssessmentVersion.Status.DRAFT:
            return bool(request.method == "GET" and super().has_view_permission(request, obj))
        return super().has_change_permission(request, obj)

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class OptionInline(admin.TabularInline):
    model = QuestionOption
    extra = 0
    fields = ("source_position", "order", "label", "image", "image_preview", "image_alt")
    readonly_fields = ("source_position", "image_preview")
    formset = OptionInlineFormSet

    def get_readonly_fields(self, request, obj=None):
        if obj and obj.version.status != AssessmentVersion.Status.DRAFT:
            return (*tuple(field.name for field in QuestionOption._meta.fields), "image_preview")
        return super().get_readonly_fields(request, obj)

    def has_add_permission(self, request, obj=None):
        return bool(obj and obj.version.status == AssessmentVersion.Status.DRAFT)

    def has_delete_permission(self, request, obj=None):
        return bool(obj and obj.version.status == AssessmentVersion.Status.DRAFT)

    @admin.display(description="پیش‌نمایش خصوصی")
    def image_preview(self, obj):
        from django.utils.html import format_html
        if not obj or not obj.image:
            return "—"
        url = reverse("admin:assessments_question_option_image", args=(obj.pk,))
        return format_html('<a href="{}" target="_blank" rel="noopener noreferrer">نمایش امن</a>', url)


@admin.register(Question)
class QuestionAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("version", "source_position", "type", "required")
    list_filter = ("type", "required", "version__status")
    search_fields = ("text", "version__assessment__title", "version__assessment__code")
    readonly_fields = ("id", "version", "source_id", "source_position", "metadata")
    inlines = (OptionInline,)

    def get_urls(self):
        urls = super().get_urls()
        custom = [path("private-media/option/<uuid:option_id>/", self.admin_site.admin_view(self.option_image_preview), name="assessments_question_option_image")]
        return custom + urls

    def option_image_preview(self, request, option_id):
        option = QuestionOption.objects.select_related("question__version").filter(pk=option_id).first()
        if not option or not self.has_view_permission(request, option.question):
            raise Http404
        return _private_assessment_image_response(request, option.image)

    def get_readonly_fields(self, request, obj=None):
        if obj and obj.version.status != AssessmentVersion.Status.DRAFT:
            return tuple(field.name for field in Question._meta.fields)
        return super().get_readonly_fields(request, obj)

    def has_add_permission(self, request):
        return bool(request.user.is_superuser)

    def has_delete_permission(self, request, obj=None):
        return bool(obj and obj.version.status == AssessmentVersion.Status.DRAFT)


@admin.register(QuestionOption)
class QuestionOptionAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("question", "source_position", "label")
    search_fields = ("label", "question__text")
    readonly_fields = ("id", "question", "source_id", "source_position", "metadata")

    def has_add_permission(self, request):
        return False

    def get_readonly_fields(self, request, obj=None):
        if obj and obj.question.version.status != AssessmentVersion.Status.DRAFT:
            return tuple(field.name for field in QuestionOption._meta.fields)
        return super().get_readonly_fields(request, obj)

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AssessmentMediaAsset)
class AssessmentMediaAssetAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("code", "alt", "description", "created_at")
    search_fields = ("code", "alt", "description")
    readonly_fields = ("created_at", "image_preview")
    fieldsets = (
        ("رسانهٔ محرمانهٔ قابل ارجاع از JSON v2", {"fields": ("code", "image", "alt", "description", "image_preview", "created_at")}),
    )

    def get_urls(self):
        urls = super().get_urls()
        custom = [path("private-preview/<int:asset_id>/", self.admin_site.admin_view(self.private_preview), name="assessments_assessmentmediaasset_preview")]
        return custom + urls

    @admin.display(description="پیش‌نمایش خصوصی")
    def image_preview(self, obj):
        from django.utils.html import format_html
        if not obj or not obj.image:
            return "—"
        return format_html('<a href="{}" target="_blank" rel="noopener noreferrer">نمایش امن</a>', reverse("admin:assessments_assessmentmediaasset_preview", args=(obj.pk,)))

    def private_preview(self, request, asset_id):
        asset = AssessmentMediaAsset.objects.filter(pk=asset_id).first()
        if not asset or not self.has_view_permission(request, asset):
            raise Http404
        return _private_assessment_image_response(request, asset.image)

    def get_readonly_fields(self, request, obj=None):
        fields = super().get_readonly_fields(request, obj)
        if obj and obj.image and (Question.objects.filter(image=obj.image.name).exists() or QuestionOption.objects.filter(image=obj.image.name).exists()):
            return (*fields, "code", "image")
        return fields

    def has_delete_permission(self, request, obj=None):
        if obj and obj.image and (Question.objects.filter(image=obj.image.name).exists() or QuestionOption.objects.filter(image=obj.image.name).exists()):
            return False
        return super().has_delete_permission(request, obj)


@admin.register(ImportRecord)
class ImportRecordAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("filename", "status", "assessment", "version", "created_at", "actor")
    list_filter = ("status", "created_at")
    search_fields = ("filename", "sha256", "assessment__code", "assessment__title")
    readonly_fields = tuple(field.name for field in ImportRecord._meta.fields)

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
