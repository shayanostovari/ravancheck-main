from django import forms
from django.contrib import admin
from django.core.exceptions import ValidationError
from django.core.validators import EmailValidator
from django.utils.html import format_html
import re

from core.admin import PlatformOwnerOnlyAdmin, PlatformOwnerOnlyAdminMixin
from .models import Announcement, Article, Author, AuthenticationEditorial, BlogCategory, ContactSubmission, DashboardEditorial, FAQ, LegalAcknowledgement, LegalDocument, NavigationItem, PublicMediaAsset, PublicPage, RegistrationPolicy, SiteSettings


HOME_SECTION_TYPES = {
    "hero", "trust", "features", "steps", "categories", "featuredAssessments",
    "plans", "clinic", "faq", "testimonials", "cta", "announcement",
}
ABOUT_SECTION_TYPES = {"hero", "story", "text", "features", "steps", "statistics", "cta"}
PUBLIC_ROUTE_KEYS = {"home", "assessments", "pricing", "login", "register", "about", "contact", "blog", "terms", "privacy", "dashboard", "subscription", "support"}
SEO_ROBOTS_CHOICES = (
    ("", "پیش‌فرض سایت"), ("index, follow", "نمایه‌سازی و دنبال‌کردن پیوندها"),
    ("noindex, follow", "بدون نمایه‌سازی؛ دنبال‌کردن پیوندها"),
    ("noindex, nofollow", "بدون نمایه‌سازی و دنبال‌کردن پیوندها"),
    ("noindex, nofollow, noarchive", "بدون نمایه‌سازی، پیوند و نسخهٔ بایگانی"),
)


def _seo_image_url(value):
    if isinstance(value, dict):
        return value.get("url", "") if isinstance(value.get("url"), str) else ""
    return value if isinstance(value, str) else ""


def _seo_image_payload(previous, url):
    old = previous if isinstance(previous, dict) else {}
    return {"url": url, "alt": old.get("alt", "") if isinstance(old.get("alt", ""), str) else ""}


class StructuredHomepageSectionsWidget(forms.Textarea):
    """Progressive structured editor; stored JSON stays compatible with the public API."""
    class Media:
        js = ("content/admin/homepage-sections.js", "content/admin/about-sections.js")
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        attrs = {**(attrs or {}), "class": "vLargeTextField homepage-sections-source", "rows": 12}
        super().__init__(attrs)


class StructuredAboutSectionsWidget(forms.Textarea):
    class Media:
        js = ("content/admin/about-sections.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField about-sections-source", "rows": 12})


class StructuredContactFieldsWidget(forms.Textarea):
    class Media:
        js = ("content/admin/contact-form-fields.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField contact-form-fields-source", "rows": 8})


class StructuredLegalSectionsWidget(forms.Textarea):
    class Media:
        js = ("content/admin/legal-sections.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField legal-sections-source", "rows": 10})


class StructuredAuthPagesWidget(forms.Textarea):
    class Media:
        js = ("content/admin/auth-pages.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField auth-pages-source", "rows": 10})


class StructuredAuthSectionsWidget(forms.Textarea):
    class Media:
        js = ("content/admin/auth-sections.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField auth-sections-source", "rows": 8})


class StructuredAuthLinksWidget(forms.Textarea):
    class Media:
        js = ("content/admin/auth-links.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField auth-links-source", "rows": 8})


class PublicPageAdminForm(forms.ModelForm):
    page_eyebrow = forms.CharField(label="عنوان کوچک صفحه", max_length=160, required=False)
    pricing_note = forms.CharField(label="یادداشت تعرفه", max_length=500, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    pricing_faq_eyebrow = forms.CharField(label="عنوان کوچک پرسش‌های تعرفه", max_length=160, required=False)
    pricing_faq_title = forms.CharField(label="عنوان پرسش‌های تعرفه", max_length=200, required=False)
    login_audience_note = forms.CharField(label="یادداشت مخاطب صفحهٔ ورود", max_length=500, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    blog_page_size = forms.IntegerField(label="تعداد مقاله در صفحه", min_value=1, max_value=100, required=False)
    contact_form_fields = forms.JSONField(label="فیلدهای فرم تماس", required=False, widget=StructuredContactFieldsWidget)
    seo_title = forms.CharField(label="عنوان SEO", max_length=200, required=False)
    seo_description = forms.CharField(label="شرح SEO", max_length=300, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    canonical_url = forms.CharField(label="نشانی canonical", max_length=500, required=False)
    social_title = forms.CharField(label="عنوان اشتراک اجتماعی", max_length=200, required=False)
    social_description = forms.CharField(label="شرح اشتراک اجتماعی", max_length=300, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    social_image_url = forms.CharField(label="نشانی تصویر اشتراک عمومی", max_length=500, required=False)
    seo_robots = forms.ChoiceField(label="دستور نمایه‌سازی", choices=SEO_ROBOTS_CHOICES, required=False)
    comparison_enabled = forms.BooleanField(label="نمایش جدول مقایسه", required=False)
    comparison_eyebrow = forms.CharField(label="عنوان کوچک جدول مقایسه", max_length=160, required=False)
    comparison_title = forms.CharField(label="عنوان جدول مقایسه", max_length=200, required=False)
    comparison_columns = forms.CharField(label="ستون‌ها (هر سطر: شناسه | عنوان)", required=False, widget=forms.Textarea(attrs={"rows": 3}))
    comparison_rows = forms.CharField(label="ردیف‌ها (هر سطر: شناسه | عنوان | مقدار ستون ۱ | مقدار ستون ۲ ...)", required=False, widget=forms.Textarea(attrs={"rows": 8}))
    blog_hero_eyebrow = forms.CharField(label="عنوان کوچک سربرگ وبلاگ", max_length=160, required=False)
    blog_hero_title = forms.CharField(label="عنوان سربرگ وبلاگ", max_length=200, required=False)
    blog_hero_description = forms.CharField(label="شرح سربرگ وبلاگ", max_length=1000, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    blog_show_featured = forms.BooleanField(label="نمایش مقاله‌های ویژه", required=False)
    blog_show_search = forms.BooleanField(label="نمایش جست‌وجو", required=False)
    blog_show_categories = forms.BooleanField(label="نمایش دسته‌ها", required=False)
    blog_show_cta = forms.BooleanField(label="نمایش دعوت به اقدام", required=False)
    blog_cta_enabled = forms.BooleanField(label="فعال‌بودن دعوت به اقدام", required=False)
    blog_cta_title = forms.CharField(label="عنوان دعوت به اقدام", max_length=200, required=False)
    blog_cta_description = forms.CharField(label="شرح دعوت به اقدام", max_length=500, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    blog_cta_label = forms.CharField(label="متن دکمهٔ دعوت به اقدام", max_length=100, required=False)
    blog_cta_destination_type = forms.ChoiceField(label="نوع مقصد دکمه", choices=(("route", "مسیر داخلی"), ("external", "پیوند خارجی")), required=False)
    blog_cta_destination_value = forms.CharField(label="کلید مسیر یا URL دکمه", max_length=500, required=False)

    class Meta:
        model = PublicPage
        exclude = ("settings", "seo")
        widgets = {"content": StructuredHomepageSectionsWidget}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        settings_value = self.instance.settings if isinstance(self.instance.settings, dict) else {}
        form_value = settings_value.get("form") if isinstance(settings_value.get("form"), dict) else {}
        seo_value = self.instance.seo if isinstance(self.instance.seo, dict) else {}
        initial_map = {
            "page_eyebrow": (settings_value, "eyebrow"), "pricing_note": (settings_value, "note"),
            "pricing_faq_eyebrow": (settings_value, "faqEyebrow"), "pricing_faq_title": (settings_value, "faqTitle"),
            "login_audience_note": (settings_value, "audienceNote"), "blog_page_size": (settings_value, "pageSize"),
            "seo_title": (seo_value, "title"), "seo_description": (seo_value, "description"),
            "canonical_url": (seo_value, "canonicalUrl"), "social_title": (seo_value, "ogTitle"),
            "social_description": (seo_value, "ogDescription"), "social_image_url": (seo_value, "ogImage"),
            "seo_robots": (seo_value, "robots"),
        }
        for field, (source, key) in initial_map.items():
            initial = source.get(key, None if field == "blog_page_size" else "")
            self.fields[field].initial = _seo_image_url(initial) if field == "social_image_url" else initial
        self.fields["contact_form_fields"].initial = form_value.get("fields", [])
        comparison = settings_value.get("comparison") if isinstance(settings_value.get("comparison"), dict) else {}
        columns = comparison.get("columns") if isinstance(comparison.get("columns"), list) else []
        rows = comparison.get("rows") if isinstance(comparison.get("rows"), list) else []
        self.fields["comparison_enabled"].initial = bool(comparison)
        self.fields["comparison_eyebrow"].initial = comparison.get("eyebrow", "")
        self.fields["comparison_title"].initial = comparison.get("title", "")
        self.fields["comparison_columns"].initial = "\n".join(f"{column.get('id', '')} | {column.get('label', '')}" for column in columns if isinstance(column, dict))
        self.fields["comparison_rows"].initial = "\n".join(
            " | ".join([str(row.get("id", "")), str(row.get("label", "")), *[str(row.get("values", {}).get(column.get("id", ""), "")) for column in columns if isinstance(column, dict)]])
            for row in rows if isinstance(row, dict) and isinstance(row.get("values"), dict)
        )
        blog_hero = settings_value.get("hero") if isinstance(settings_value.get("hero"), dict) else {}
        self.fields["blog_hero_eyebrow"].initial = blog_hero.get("eyebrow", "")
        self.fields["blog_hero_title"].initial = blog_hero.get("title", "")
        self.fields["blog_hero_description"].initial = blog_hero.get("description", "")
        blog_sections = settings_value.get("sections") if isinstance(settings_value.get("sections"), dict) else {}
        for field, key in (("blog_show_featured", "featured"), ("blog_show_search", "search"), ("blog_show_categories", "categories"), ("blog_show_cta", "cta")):
            self.fields[field].initial = blog_sections.get(key, True)
        blog_cta = settings_value.get("cta") if isinstance(settings_value.get("cta"), dict) else {}
        blog_action = blog_cta.get("action") if isinstance(blog_cta.get("action"), dict) else {}
        blog_destination = blog_action.get("destination") if isinstance(blog_action.get("destination"), dict) else {}
        self.fields["blog_cta_enabled"].initial = bool(blog_cta)
        self.fields["blog_cta_title"].initial = blog_cta.get("title", "")
        self.fields["blog_cta_description"].initial = blog_cta.get("description", "")
        self.fields["blog_cta_label"].initial = blog_action.get("label", "")
        self.fields["blog_cta_destination_type"].initial = blog_destination.get("type", "route")
        self.fields["blog_cta_destination_value"].initial = blog_destination.get("route") or blog_destination.get("url") or ""

    def clean_content(self):
        content = self.cleaned_data["content"]
        if self.cleaned_data.get("kind") == PublicPage.Kind.ABOUT:
            if not isinstance(content, list):
                raise ValidationError("بخش‌های صفحهٔ درباره ما باید فهرست باشند.")
            ids = set()
            for index, section in enumerate(content, start=1):
                if not isinstance(section, dict) or section.get("type") not in ABOUT_SECTION_TYPES:
                    raise ValidationError(f"بخش {index}: نوع بخش درباره ما پشتیبانی نمی‌شود.")
                identifier = section.get("id")
                if not isinstance(identifier, str) or not identifier.strip() or identifier in ids:
                    raise ValidationError(f"بخش {index}: شناسه نامعتبر یا تکراری است.")
                ids.add(identifier)
                if not isinstance(section.get("body", []), list) or not isinstance(section.get("items", []), list):
                    raise ValidationError(f"بخش {index}: متن یا موارد تکراری معتبر نیستند.")
                image = section.get("image")
                if image is not None and (not isinstance(image, dict) or not isinstance(image.get("url"), str) or not image["url"].startswith(("/media/public/", "https://"))):
                    raise ValidationError(f"بخش {index}: تصویر باید رسانهٔ عمومی هم‌دامنه یا HTTPS باشد.")
            return content
        if self.cleaned_data.get("kind") != PublicPage.Kind.HOME:
            return content
        if not isinstance(content, list):
            raise ValidationError("بخش‌های صفحهٔ خانه باید یک فهرست باشند.")
        section_ids = set()
        for index, section in enumerate(content, start=1):
            if not isinstance(section, dict):
                raise ValidationError(f"بخش {index}: ساختار بخش معتبر نیست.")
            if section.get("type") not in HOME_SECTION_TYPES:
                raise ValidationError(f"بخش {index}: نوع بخش در فهرست اجزای پشتیبانی‌شدهٔ سایت نیست.")
            if not isinstance(section.get("id"), str) or not section["id"].strip():
                raise ValidationError(f"بخش {index}: شناسهٔ پایدار لازم است.")
            if section["id"] in section_ids:
                raise ValidationError(f"بخش {index}: شناسهٔ بخش تکراری است.")
            section_ids.add(section["id"])
            if "items" in section and not isinstance(section["items"], list):
                raise ValidationError(f"بخش {index}: ردیف‌های تکرارشونده باید فهرست باشند.")
            item_ids = set()
            for item_index, item in enumerate(section.get("items", []), start=1):
                if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not item["id"].strip():
                    raise ValidationError(f"بخش {index}، مورد {item_index}: شناسهٔ مورد لازم است.")
                if item["id"] in item_ids:
                    raise ValidationError(f"بخش {index}: شناسهٔ مورد تکراری است.")
                item_ids.add(item["id"])
            for action_name in ("primaryAction", "secondaryAction"):
                action = section.get(action_name)
                if action is None:
                    continue
                if not isinstance(action, dict) or not isinstance(action.get("label"), str):
                    raise ValidationError(f"بخش {index}: دکمهٔ {action_name} معتبر نیست.")
                destination = action.get("destination")
                if not isinstance(destination, dict) or destination.get("type") not in {"route", "external"}:
                    raise ValidationError(f"بخش {index}: مقصد دکمه باید مسیر داخلی تأییدشده یا پیوند خارجی باشد.")
                value = destination.get("route") if destination.get("type") == "route" else destination.get("url")
                if not isinstance(value, str) or value.startswith(("javascript:", "data:", "//")):
                    raise ValidationError(f"بخش {index}: مقصد ناامن است.")
                if destination.get("type") == "route" and value not in PUBLIC_ROUTE_KEYS:
                    raise ValidationError(f"بخش {index}: مسیر داخلی در فهرست مقصدهای تأییدشده نیست.")
                if destination.get("type") == "external" and not value.startswith(("https://", "mailto:", "tel:")):
                    raise ValidationError(f"بخش {index}: پیوند خارجی باید از HTTPS، ایمیل یا تلفن استفاده کند.")
        return content

    def clean_contact_form_fields(self):
        fields = self.cleaned_data["contact_form_fields"] or []
        if not isinstance(fields, list):
            raise ValidationError("فیلدهای تماس باید فهرست باشند.")
        # An empty list means the contact form is intentionally unavailable. This lets Admin
        # curate a contact page while official contact channels or an approved form are pending.
        if not fields:
            return fields
        if len(fields) > 40:
            raise ValidationError("فرم تماس حداکثر می‌تواند ۴۰ فیلد داشته باشد.")
        allowed_types = {"text", "phone", "email", "textarea", "select"}
        ids = set()
        for index, field in enumerate(fields, start=1):
            if not isinstance(field, dict):
                raise ValidationError(f"فیلد {index}: ساختار معتبر نیست.")
            identifier, kind = field.get("id"), field.get("type")
            if not isinstance(identifier, str) or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", identifier) or identifier in ids:
                raise ValidationError(f"فیلد {index}: شناسه نامعتبر یا تکراری است.")
            ids.add(identifier)
            if not isinstance(field.get("label"), str) or not field["label"].strip() or kind not in allowed_types:
                raise ValidationError(f"فیلد {index}: عنوان و نوع مجاز لازم است.")
            if type(field.get("required", False)) is not bool or type(field.get("visible", True)) is not bool:
                raise ValidationError(f"فیلد {index}: وضعیت ضروری/نمایش باید بولی باشد.")
            maximum = field.get("maxLength")
            if maximum is not None and (type(maximum) is not int or not 1 <= maximum <= 4000):
                raise ValidationError(f"فیلد {index}: حداکثر طول باید بین ۱ تا ۴۰۰۰ باشد.")
            options = field.get("options", [])
            if kind == "select" and (not isinstance(options, list) or not options or any(not isinstance(option, dict) or not isinstance(option.get("value"), str) or not isinstance(option.get("label"), str) or not option["value"].strip() or not option["label"].strip() for option in options)):
                raise ValidationError(f"فیلد {index}: گزینه‌های انتخابی معتبر نیستند.")
        return fields

    def clean(self):
        cleaned = super().clean()
        kind = cleaned.get("kind")
        settings_value = dict(self.instance.settings) if isinstance(self.instance.settings, dict) else {}
        settings_map = {"page_eyebrow": "eyebrow", "pricing_note": "note", "pricing_faq_eyebrow": "faqEyebrow",
                        "pricing_faq_title": "faqTitle", "login_audience_note": "audienceNote"}
        for field, key in settings_map.items():
            value = (cleaned.get(field) or "").strip()
            if value:
                settings_value[key] = value
            else:
                settings_value.pop(key, None)
        page_size = cleaned.get("blog_page_size")
        if cleaned.get("kind") == PublicPage.Kind.BLOG:
            if page_size is None:
                settings_value.pop("pageSize", None)
            else:
                settings_value["pageSize"] = page_size
        if cleaned.get("kind") == PublicPage.Kind.CONTACT:
            fields = cleaned.get("contact_form_fields", [])
            if fields:
                contact_form = dict(settings_value.get("form", {})) if isinstance(settings_value.get("form"), dict) else {}
                contact_form["fields"] = fields
                settings_value["form"] = contact_form
            else:
                settings_value.pop("form", None)
        if kind == PublicPage.Kind.PRICING:
            if cleaned.get("comparison_enabled"):
                columns = []
                column_ids = set()
                for line_number, line in enumerate((cleaned.get("comparison_columns") or "").splitlines(), start=1):
                    if not line.strip():
                        continue
                    parts = [part.strip() for part in line.split("|", 1)]
                    if len(parts) != 2 or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", parts[0]) or not parts[1]:
                        self.add_error("comparison_columns", f"ستون {line_number}: قالب باید شناسه | عنوان باشد.")
                        continue
                    if parts[0] in column_ids:
                        self.add_error("comparison_columns", f"شناسهٔ ستون تکراری است: {parts[0]}.")
                    column_ids.add(parts[0])
                    columns.append({"id": parts[0], "label": parts[1]})
                if not columns:
                    self.add_error("comparison_columns", "برای نمایش جدول دست‌کم یک ستون لازم است.")
                if not (cleaned.get("comparison_title") or "").strip():
                    self.add_error("comparison_title", "برای جدول مقایسه عنوان وارد کنید.")
                rows = []
                row_ids = set()
                for line_number, line in enumerate((cleaned.get("comparison_rows") or "").splitlines(), start=1):
                    if not line.strip():
                        continue
                    parts = [part.strip() for part in line.split("|")]
                    if len(parts) != len(columns) + 2 or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", parts[0]) or not parts[1]:
                        self.add_error("comparison_rows", f"ردیف {line_number}: شناسه، عنوان و دقیقاً {len(columns)} مقدار لازم است.")
                        continue
                    if parts[0] in row_ids:
                        self.add_error("comparison_rows", f"شناسهٔ ردیف تکراری است: {parts[0]}.")
                    row_ids.add(parts[0])
                    values = {column["id"]: (True if value.lower() == "true" else False if value.lower() == "false" else value or None)
                              for column, value in zip(columns, parts[2:], strict=True)}
                    rows.append({"id": parts[0], "label": parts[1], "values": values, "order": len(rows), "visible": True})
                if not rows:
                    self.add_error("comparison_rows", "برای جدول مقایسه دست‌کم یک ردیف لازم است.")
                if columns and rows:
                    settings_value["comparison"] = {"eyebrow": (cleaned.get("comparison_eyebrow") or "").strip() or None,
                        "title": (cleaned.get("comparison_title") or "").strip(), "columns": columns, "rows": rows}
            else:
                settings_value.pop("comparison", None)
        if kind == PublicPage.Kind.BLOG:
            hero_values = {"eyebrow": (cleaned.get("blog_hero_eyebrow") or "").strip(),
                           "title": (cleaned.get("blog_hero_title") or "").strip(),
                           "description": (cleaned.get("blog_hero_description") or "").strip()}
            if any(hero_values.values()):
                hero_values["title"] = hero_values["title"] or (cleaned.get("title") or "").strip()
                if not hero_values["title"]:
                    self.add_error("blog_hero_title", "برای سربرگ وبلاگ عنوان لازم است.")
                settings_value["hero"] = hero_values
            else:
                settings_value.pop("hero", None)
            settings_value["sections"] = {"featured": bool(cleaned.get("blog_show_featured")),
                "search": bool(cleaned.get("blog_show_search")), "categories": bool(cleaned.get("blog_show_categories")),
                "cta": bool(cleaned.get("blog_show_cta"))}
            if cleaned.get("blog_cta_enabled"):
                title = (cleaned.get("blog_cta_title") or "").strip()
                label = (cleaned.get("blog_cta_label") or "").strip()
                value = (cleaned.get("blog_cta_destination_value") or "").strip()
                route_type = cleaned.get("blog_cta_destination_type")
                if not title:
                    self.add_error("blog_cta_title", "برای دعوت به اقدام عنوان وارد کنید.")
                if not label or not value:
                    self.add_error("blog_cta_label", "برای دکمه، عنوان و مقصد لازم است.")
                else:
                    try:
                        destination = _validate_destination(route_type, value, value)
                        settings_value["cta"] = {"title": title, "description": (cleaned.get("blog_cta_description") or "").strip() or None,
                                                  "action": {"label": label, "destination": destination}}
                    except ValidationError as exc:
                        self.add_error("blog_cta_destination_value", exc)
            else:
                settings_value.pop("cta", None)
        seo = dict(self.instance.seo) if isinstance(self.instance.seo, dict) else {}
        seo_map = {"seo_title": "title", "seo_description": "description", "canonical_url": "canonicalUrl",
                   "social_title": "ogTitle", "social_description": "ogDescription", "social_image_url": "ogImage", "seo_robots": "robots"}
        for field, key in seo_map.items():
            value = (cleaned.get(field) or "").strip()
            if field == "canonical_url" and value and not (value.startswith("/") and not value.startswith("//")) and not value.startswith("https://"):
                self.add_error(field, "نشانی canonical باید مسیر هم‌دامنه یا HTTPS باشد.")
            if field == "social_image_url" and value and not (value.startswith("/media/public/") or value.startswith("https://")):
                self.add_error(field, "تصویر باید از رسانهٔ عمومی هم‌دامنه یا HTTPS باشد.")
            if value:
                seo[key] = _seo_image_payload(seo.get(key), value) if key == "ogImage" else value
            else:
                seo.pop(key, None)
        if not self.errors:
            cleaned["settings_payload"] = settings_value
            cleaned["seo_payload"] = seo
        return cleaned

    def save(self, commit=True):
        page = super().save(commit=False)
        page.settings = self.cleaned_data.get("settings_payload", {})
        page.seo = self.cleaned_data.get("seo_payload", {})
        if commit:
            page.save()
            self.save_m2m()
        return page


RICH_BLOCK_TYPES = {"heading", "paragraph", "quote", "list", "image", "table", "callout", "video"}


class StructuredRichContentWidget(forms.Textarea):
    class Media:
        js = ("content/admin/rich-content.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField rich-content-source", "rows": 12})


class StructuredAnnouncementsWidget(forms.Textarea):
    class Media:
        js = ("content/admin/dashboard-announcements.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField dashboard-announcements-source", "rows": 8})


class StructuredRowsWidget(forms.Textarea):
    class Media:
        js = ("content/admin/site-settings-rows.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField site-settings-rows-source", "rows": 8})


class StructuredDashboardSectionsWidget(forms.Textarea):
    class Media:
        js = ("content/admin/dashboard-sections.js",)
        css = {"all": ("content/admin/homepage-sections.css",)}

    def __init__(self, attrs=None):
        super().__init__({**(attrs or {}), "class": "vLargeTextField dashboard-sections-source", "rows": 8})


class SiteSettingsAdminForm(forms.ModelForm):
    contact_email_lines = forms.CharField(label="ایمیل‌ها (هر نشانی در یک سطر)", required=False, widget=forms.Textarea(attrs={"rows": 3}))
    contact_phone_lines = forms.CharField(label="شماره‌های تماس (هر شماره در یک سطر)", required=False, widget=forms.Textarea(attrs={"rows": 3}))

    class Meta:
        model = SiteSettings
        exclude = ("contact_emails", "contact_phones")
        widgets = {"social_links": StructuredRowsWidget, "business_hours": StructuredRowsWidget}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        emails = self.instance.contact_emails if isinstance(self.instance.contact_emails, list) else []
        phones = self.instance.contact_phones if isinstance(self.instance.contact_phones, list) else []
        self.fields["contact_email_lines"].initial = "\n".join(value for value in emails if isinstance(value, str))
        self.fields["contact_phone_lines"].initial = "\n".join(value for value in phones if isinstance(value, str))

    def clean_support_phone(self):
        value = self.cleaned_data["support_phone"].strip()
        if value and (len(value) > 32 or not re.fullmatch(r"[+0-9() .-]+", value)):
            raise ValidationError("شماره پشتیبانی فقط می‌تواند شامل رقم و نویسه‌های معمول تلفن باشد.")
        return value

    def clean_contact_email_lines(self):
        values = [value.strip() for value in self.cleaned_data["contact_email_lines"].splitlines() if value.strip()]
        validator = EmailValidator(message="یکی از نشانی‌های ایمیل معتبر نیست.")
        for value in values:
            validator(value)
        return values

    def clean_contact_phone_lines(self):
        values = [value.strip() for value in self.cleaned_data["contact_phone_lines"].splitlines() if value.strip()]
        if any(len(value) > 32 or not re.fullmatch(r"[+0-9() .-]+", value) for value in values):
            raise ValidationError("شماره تماس فقط می‌تواند شامل رقم و نویسه‌های معمول تلفن باشد.")
        return values

    def clean_social_links(self):
        rows = self.cleaned_data["social_links"]
        if not isinstance(rows, list):
            raise ValidationError("پیوندهای شبکه‌های اجتماعی باید فهرست باشند.")
        ids = set()
        for index, row in enumerate(rows, start=1):
            if not isinstance(row, dict) or not all(isinstance(row.get(key), str) and row[key].strip() for key in ("id", "label", "url")):
                raise ValidationError(f"پیوند اجتماعی {index}: شناسه، عنوان و URL لازم است.")
            if row["id"] in ids:
                raise ValidationError(f"پیوند اجتماعی {index}: شناسه تکراری است.")
            ids.add(row["id"])
            if not row["url"].startswith(("https://", "mailto:", "tel:")):
                raise ValidationError(f"پیوند اجتماعی {index}: فقط HTTPS، ایمیل یا تلفن پذیرفته می‌شود.")
        return rows

    def clean_business_hours(self):
        rows = self.cleaned_data["business_hours"]
        if not isinstance(rows, list):
            raise ValidationError("ساعات کاری باید فهرست باشند.")
        for index, row in enumerate(rows, start=1):
            if not isinstance(row, dict) or not isinstance(row.get("day"), str) or not row["day"].strip():
                raise ValidationError(f"ساعت کاری {index}: روز لازم است.")
            for key in ("opens", "closes"):
                value = row.get(key, "")
                if value and not re.fullmatch(r"(?:[01]\d|2[0-3]):[0-5]\d", value):
                    raise ValidationError(f"ساعت کاری {index}: زمان باید با قالب ساعت و دقیقه باشد.")
            if not isinstance(row.get("closed", False), bool):
                raise ValidationError(f"ساعت کاری {index}: وضعیت تعطیلی معتبر نیست.")
        return rows

    def save(self, commit=True):
        obj = super().save(commit=False)
        obj.contact_emails = self.cleaned_data.get("contact_email_lines", [])
        obj.contact_phones = self.cleaned_data.get("contact_phone_lines", [])
        if commit:
            obj.save()
            self.save_m2m()
        return obj


class DashboardEditorialAdminForm(forms.ModelForm):
    page_description_lines = forms.CharField(label="توضیح صفحه‌ها (هر سطر: کلید | توضیح)", required=False, widget=forms.Textarea(attrs={"rows": 5}))

    class Meta:
        model = DashboardEditorial
        exclude = ("page_descriptions",)
        widgets = {"announcements": StructuredAnnouncementsWidget, "sections": StructuredDashboardSectionsWidget}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        values = self.instance.page_descriptions if isinstance(self.instance.page_descriptions, dict) else {}
        self.fields["page_description_lines"].initial = "\n".join(f"{key} | {value}" for key, value in values.items() if isinstance(value, str))

    def clean_page_description_lines(self):
        allowed = {"overview", "psychologists", "patients", "assignments", "results", "subscription"}
        result = {}
        for line_no, line in enumerate(self.cleaned_data["page_description_lines"].splitlines(), start=1):
            if not line.strip():
                continue
            if "|" not in line:
                raise ValidationError(f"سطر {line_no}: کلید و توضیح را با | جدا کنید.")
            key, value = (part.strip() for part in line.split("|", 1))
            if key not in allowed or not value:
                raise ValidationError(f"سطر {line_no}: کلید صفحه پشتیبانی نمی‌شود یا توضیح خالی است.")
            if key in result:
                raise ValidationError(f"سطر {line_no}: کلید صفحه تکراری است.")
            result[key] = value
        return result

    def clean_sections(self):
        rows = self.cleaned_data["sections"]
        if not isinstance(rows, list):
            raise ValidationError("کارت‌های اطلاع‌رسانی باید فهرست باشند.")
        ids = set()
        for index, row in enumerate(rows, start=1):
            if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row["id"].strip():
                raise ValidationError(f"کارت {index}: شناسه لازم است.")
            if row["id"] in ids:
                raise ValidationError(f"کارت {index}: شناسه تکراری است.")
            ids.add(row["id"])
            image = row.get("image")
            if image is not None and (not isinstance(image, dict) or not isinstance(image.get("url"), str) or not image["url"].startswith(("/media/public/", "https://"))):
                raise ValidationError(f"کارت {index}: تصویر باید رسانهٔ عمومی هم‌دامنه یا HTTPS باشد.")
        return rows

    def clean_announcements(self):
        items = self.cleaned_data["announcements"]
        if not isinstance(items, list):
            raise ValidationError("اعلان‌ها باید به شکل فهرست باشند.")
        seen = set()
        for index, item in enumerate(items, start=1):
            if not isinstance(item, dict) or not isinstance(item.get("id"), str) or not item["id"].strip():
                raise ValidationError(f"اعلان {index}: شناسه لازم است.")
            if item["id"] in seen:
                raise ValidationError(f"اعلان {index}: شناسه تکراری است.")
            seen.add(item["id"])
            if not isinstance(item.get("text"), str) or not item["text"].strip():
                raise ValidationError(f"اعلان {index}: متن اعلان لازم است.")
            if item.get("tone", "info") not in {"info", "notice"}:
                raise ValidationError(f"اعلان {index}: نوع اعلان معتبر نیست.")
            link = item.get("link")
            if link:
                if not isinstance(link, dict) or not isinstance(link.get("label"), str) or not isinstance(link.get("destination"), dict):
                    raise ValidationError(f"اعلان {index}: پیوند اعلان معتبر نیست.")
                destination = link["destination"]
                value = destination.get("route") if destination.get("type") == "route" else destination.get("url")
                if destination.get("type") not in {"route", "external"} or not isinstance(value, str):
                    raise ValidationError(f"اعلان {index}: مقصد پیوند معتبر نیست.")
                if value.startswith(("javascript:", "data:", "//")) or (destination.get("type") == "external" and not value.startswith(("https://", "mailto:", "tel:"))):
                    raise ValidationError(f"اعلان {index}: مقصد ناامن است.")
                if destination.get("type") == "route" and value not in PUBLIC_ROUTE_KEYS:
                    raise ValidationError(f"اعلان {index}: مسیر داخلی تأییدنشده است.")
        return items

    def save(self, commit=True):
        obj = super().save(commit=False)
        obj.page_descriptions = self.cleaned_data.get("page_description_lines", {})
        if commit:
            obj.save()
            self.save_m2m()
        return obj


class ArticleAdminForm(forms.ModelForm):
    tag_lines = forms.CharField(label="برچسب‌ها (هر برچسب در یک سطر)", required=False, widget=forms.Textarea(attrs={"rows": 3}))
    seo_title = forms.CharField(label="عنوان SEO", max_length=200, required=False)
    seo_description = forms.CharField(label="شرح SEO", max_length=300, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    canonical_url = forms.CharField(label="نشانی canonical", max_length=500, required=False)
    social_title = forms.CharField(label="عنوان اشتراک اجتماعی", max_length=200, required=False)
    social_description = forms.CharField(label="شرح اشتراک اجتماعی", max_length=300, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    social_image_url = forms.CharField(label="نشانی تصویر اشتراک عمومی", max_length=500, required=False)
    seo_robots = forms.ChoiceField(label="دستور نمایه‌سازی", choices=SEO_ROBOTS_CHOICES, required=False)

    class Meta:
        model = Article
        exclude = ("seo", "tags")
        widgets = {"body": StructuredRichContentWidget}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        seo = self.instance.seo if isinstance(self.instance.seo, dict) else {}
        tags = self.instance.tags if isinstance(self.instance.tags, list) else []
        self.fields["tag_lines"].initial = "\n".join(item for item in tags if isinstance(item, str))
        mapping = {"seo_title": "title", "seo_description": "description", "canonical_url": "canonicalUrl",
                   "social_title": "ogTitle", "social_description": "ogDescription", "social_image_url": "ogImage", "seo_robots": "robots"}
        for field, key in mapping.items():
            initial = seo.get(key, "")
            self.fields[field].initial = _seo_image_url(initial) if field == "social_image_url" else initial

    def clean_body(self):
        blocks = self.cleaned_data["body"]
        if not isinstance(blocks, list):
            raise ValidationError("بدنهٔ مقاله باید فهرستی از بلوک‌های محتوای مجاز باشد.")
        for index, block in enumerate(blocks, start=1):
            if not isinstance(block, dict) or block.get("type") not in RICH_BLOCK_TYPES:
                raise ValidationError(f"بلوک {index}: نوع بلوک در فهرست مجاز نیست.")
            if block["type"] == "video" and (block.get("provider") != "aparat" or not isinstance(block.get("videoId"), str) or not re.fullmatch(r"[A-Za-z0-9]{3,32}", block["videoId"])):
                raise ValidationError(f"بلوک {index}: فقط شناسهٔ معتبر ویدئوی Aparat پذیرفته می‌شود.")
            if block["type"] == "image":
                media = block.get("media")
                if media is not None and (not isinstance(media, dict) or not isinstance(media.get("url"), str) or not media["url"].startswith(("/media/public/", "https://"))):
                    raise ValidationError(f"بلوک {index}: تصویر باید از رسانهٔ عمومی هم‌دامنه یا HTTPS باشد.")
        return blocks

    def clean(self):
        cleaned = super().clean()
        seo = dict(self.instance.seo) if isinstance(self.instance.seo, dict) else {}
        mapping = {"seo_title": "title", "seo_description": "description", "canonical_url": "canonicalUrl",
                   "social_title": "ogTitle", "social_description": "ogDescription", "social_image_url": "ogImage", "seo_robots": "robots"}
        for field, key in mapping.items():
            value = (cleaned.get(field) or "").strip()
            if field == "canonical_url" and value and not (value.startswith("/") and not value.startswith("//")) and not value.startswith("https://"):
                self.add_error(field, "نشانی canonical باید مسیر هم‌دامنه یا HTTPS باشد.")
            if field == "social_image_url" and value and not (value.startswith("/media/public/") or value.startswith("https://")):
                self.add_error(field, "تصویر باید از رسانهٔ عمومی هم‌دامنه یا HTTPS باشد.")
            if value:
                seo[key] = _seo_image_payload(seo.get(key), value) if key == "ogImage" else value
            else:
                seo.pop(key, None)
        if not self.errors:
            cleaned["seo_payload"] = seo
            cleaned["tags_payload"] = [line.strip() for line in (cleaned.get("tag_lines") or "").splitlines() if line.strip()]
        return cleaned

    def save(self, commit=True):
        article = super().save(commit=False)
        article.seo = self.cleaned_data.get("seo_payload", {})
        article.tags = self.cleaned_data.get("tags_payload", [])
        if commit:
            article.save()
            self.save_m2m()
        return article


class LegalDocumentAdminForm(forms.ModelForm):
    sections = forms.JSONField(label="بخش‌های سند", required=False, initial=list, widget=StructuredLegalSectionsWidget())
    seo_title = forms.CharField(label="عنوان SEO", max_length=200, required=False)
    seo_description = forms.CharField(label="شرح SEO", max_length=300, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    canonical_url = forms.CharField(label="نشانی canonical", max_length=500, required=False)
    social_title = forms.CharField(label="عنوان اشتراک اجتماعی", max_length=200, required=False)
    social_description = forms.CharField(label="شرح اشتراک اجتماعی", max_length=300, required=False, widget=forms.Textarea(attrs={"rows": 3}))
    social_image_url = forms.CharField(label="نشانی تصویر اشتراک عمومی", max_length=500, required=False)
    seo_robots = forms.ChoiceField(label="دستور نمایه‌سازی", choices=SEO_ROBOTS_CHOICES, required=False)

    class Meta:
        model = LegalDocument
        exclude = ("sections", "seo")
        widgets = {"sections": StructuredLegalSectionsWidget}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["sections"].initial = self.instance.sections if isinstance(self.instance.sections, list) else []
        seo = self.instance.seo if isinstance(self.instance.seo, dict) else {}
        for field, key in {"seo_title":"title", "seo_description":"description", "canonical_url":"canonicalUrl", "social_title":"ogTitle", "social_description":"ogDescription", "social_image_url":"ogImage", "seo_robots":"robots"}.items():
            initial = seo.get(key, "")
            self.fields[field].initial = _seo_image_url(initial) if field == "social_image_url" else initial

    def clean_sections(self):
        rows = self.cleaned_data["sections"] or []
        if not isinstance(rows, list):
            raise ValidationError("بخش‌های سند باید فهرست باشند.")
        seen = set()
        for index, row in enumerate(rows, start=1):
            if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row["id"].strip() or not isinstance(row.get("title"), str) or not row["title"].strip():
                raise ValidationError(f"بخش {index}: شناسه و عنوان لازم است.")
            if row["id"] in seen:
                raise ValidationError(f"بخش {index}: شناسه تکراری است.")
            seen.add(row["id"])
            if not isinstance(row.get("body", []), list) or not isinstance(row.get("subsections", []), list):
                raise ValidationError(f"بخش {index}: متن و زیر‌بخش‌ها ساختار معتبر ندارند.")
        return rows

    def clean(self):
        cleaned = super().clean()
        seo = dict(self.instance.seo) if isinstance(self.instance.seo, dict) else {}
        for field, key in {"seo_title":"title", "seo_description":"description", "canonical_url":"canonicalUrl", "social_title":"ogTitle", "social_description":"ogDescription", "social_image_url":"ogImage", "seo_robots":"robots"}.items():
            value = (cleaned.get(field) or "").strip()
            if field == "canonical_url" and value and not (value.startswith("/") and not value.startswith("//")) and not value.startswith("https://"):
                self.add_error(field, "نشانی canonical باید مسیر هم‌دامنه یا HTTPS باشد.")
            if field == "social_image_url" and value and not (value.startswith("/media/public/") or value.startswith("https://")):
                self.add_error(field, "تصویر باید از رسانهٔ عمومی هم‌دامنه یا HTTPS باشد.")
            if value: seo[key] = _seo_image_payload(seo.get(key), value) if key == "ogImage" else value
            else: seo.pop(key, None)
        if not self.errors:
            cleaned["seo_payload"] = seo
        return cleaned

    def save(self, commit=True):
        obj = super().save(commit=False)
        obj.sections = self.cleaned_data.get("sections", [])
        obj.seo = self.cleaned_data.get("seo_payload", {})
        if commit:
            obj.save()
            self.save_m2m()
        return obj


class AuthenticationEditorialAdminForm(forms.ModelForm):
    pages = forms.JSONField(label="متن صفحه‌های احراز هویت", required=False, initial=dict, widget=StructuredAuthPagesWidget())
    sections = forms.JSONField(label="کارت‌های معرفی", required=False, initial=list, widget=StructuredAuthSectionsWidget())
    support_links = forms.JSONField(label="پیوندهای پشتیبانی", required=False, initial=list, widget=StructuredAuthLinksWidget())

    class Meta:
        model = AuthenticationEditorial
        exclude = ("pages", "sections", "support_links")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["pages"].initial = self.instance.pages if isinstance(self.instance.pages, dict) else {}
        self.fields["sections"].initial = self.instance.sections if isinstance(self.instance.sections, list) else []
        self.fields["support_links"].initial = self.instance.support_links if isinstance(self.instance.support_links, list) else []

    def clean_pages(self):
        pages = self.cleaned_data["pages"] or {}
        keys = {"login", "register", "forgotPassword", "resetPassword"}
        if not isinstance(pages, dict) or set(pages) - keys:
            raise ValidationError("صفحهٔ احراز هویت ناشناخته است.")
        for key, page in pages.items():
            if not isinstance(page, dict):
                raise ValidationError(f"صفحهٔ {key}: ساختار معتبر نیست.")
            if any(not isinstance(page.get(field, ""), str) for field in ("title", "description", "helpText")):
                raise ValidationError(f"صفحهٔ {key}: متن‌ها باید رشته باشند.")
            notices = page.get("notices", [])
            if not isinstance(notices, list):
                raise ValidationError(f"صفحهٔ {key}: اعلان‌ها باید فهرست باشند.")
            ids = set()
            for index, notice in enumerate(notices, start=1):
                if not isinstance(notice, dict) or not isinstance(notice.get("id"), str) or not notice["id"].strip() or not isinstance(notice.get("text"), str) or not notice["text"].strip():
                    raise ValidationError(f"صفحهٔ {key}، اعلان {index}: شناسه و متن لازم است.")
                if notice["id"] in ids or notice.get("tone", "info") not in {"info", "warning"}:
                    raise ValidationError(f"صفحهٔ {key}، اعلان {index}: شناسه تکراری یا نوع نامعتبر است.")
                ids.add(notice["id"])
        return pages

    def clean_sections(self):
        rows = self.cleaned_data["sections"] or []
        if not isinstance(rows, list):
            raise ValidationError("کارت‌های معرفی باید فهرست باشند.")
        for index, row in enumerate(rows, start=1):
            if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row["id"].strip() or not isinstance(row.get("text"), str) or not row["text"].strip():
                raise ValidationError(f"کارت {index}: شناسه و متن لازم است.")
        return rows

    def clean_support_links(self):
        rows = self.cleaned_data["support_links"] or []
        if not isinstance(rows, list):
            raise ValidationError("پیوندهای پشتیبانی باید فهرست باشند.")
        for index, row in enumerate(rows, start=1):
            if not isinstance(row, dict) or not isinstance(row.get("id"), str) or not row["id"].strip() or not isinstance(row.get("label"), str) or not row["label"].strip() or not isinstance(row.get("destination"), dict):
                raise ValidationError(f"پیوند {index}: شناسه، عنوان و مقصد لازم است.")
            dest = row["destination"]
            value = dest.get("route") if dest.get("type") == "route" else dest.get("url")
            if dest.get("type") not in {"route", "external"} or not isinstance(value, str):
                raise ValidationError(f"پیوند {index}: مقصد معتبر نیست.")
            if value.startswith(("javascript:", "data:", "//")) or (dest["type"] == "external" and not value.startswith(("https://", "mailto:", "tel:"))):
                raise ValidationError(f"پیوند {index}: مقصد ناامن است.")
            if dest["type"] == "route" and value not in PUBLIC_ROUTE_KEYS:
                raise ValidationError(f"پیوند {index}: مسیر داخلی تأییدنشده است.")
        return rows

    def save(self, commit=True):
        obj = super().save(commit=False)
        for field in ("pages", "sections", "support_links"):
            setattr(obj, field, self.cleaned_data.get(field, {} if field == "pages" else []))
        if commit:
            obj.save()
            self.save_m2m()
        return obj


def _validate_destination(route_type, route, url):
    value = route if route_type == "route" else url
    if route_type not in {"route", "external"} or not isinstance(value, str) or not value.strip() or value.startswith(("javascript:", "data:", "//")):
        raise ValidationError("مقصد پیوند معتبر نیست.")
    if route_type == "route" and value not in PUBLIC_ROUTE_KEYS:
        raise ValidationError("مسیر داخلی در فهرست مقصدهای تأییدشده نیست.")
    if route_type == "external" and not value.startswith(("https://", "mailto:", "tel:")):
        raise ValidationError("پیوند خارجی باید از HTTPS، ایمیل یا تلفن استفاده کند.")
    return {"type": route_type, "route": value} if route_type == "route" else {"type": route_type, "url": value}


class NavigationItemAdminForm(forms.ModelForm):
    destination_type = forms.ChoiceField(label="نوع مقصد", choices=(("route", "مسیر داخلی"), ("external", "پیوند خارجی")))
    destination_value = forms.CharField(label="کلید مسیر یا URL", max_length=500)

    class Meta:
        model = NavigationItem
        exclude = ("destination",)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        destination = self.instance.destination if isinstance(self.instance.destination, dict) else {}
        self.fields["destination_type"].initial = destination.get("type", "route")
        self.fields["destination_value"].initial = destination.get("route") or destination.get("url") or ""

    def clean(self):
        cleaned = super().clean()
        try:
            cleaned["destination_payload"] = _validate_destination(cleaned.get("destination_type"), cleaned.get("destination_value"), cleaned.get("destination_value"))
        except ValidationError as exc:
            self.add_error("destination_value", exc)
        return cleaned

    def save(self, commit=True):
        obj = super().save(commit=False)
        obj.destination = self.cleaned_data["destination_payload"]
        if commit:
            obj.save()
            self.save_m2m()
        return obj


class AnnouncementAdminForm(forms.ModelForm):
    link_enabled = forms.BooleanField(label="نمایش پیوند", required=False)
    link_label = forms.CharField(label="متن پیوند", max_length=100, required=False)
    link_destination_type = forms.ChoiceField(label="نوع مقصد", choices=(("route", "مسیر داخلی"), ("external", "پیوند خارجی")), required=False)
    link_destination_value = forms.CharField(label="کلید مسیر یا URL", max_length=500, required=False)

    class Meta:
        model = Announcement
        exclude = ("link",)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        link = self.instance.link if isinstance(self.instance.link, dict) else {}
        destination = link.get("destination") if isinstance(link.get("destination"), dict) else {}
        self.fields["link_enabled"].initial = bool(link)
        self.fields["link_label"].initial = link.get("label", "")
        self.fields["link_destination_type"].initial = destination.get("type", "route")
        self.fields["link_destination_value"].initial = destination.get("route") or destination.get("url") or ""

    def clean(self):
        cleaned = super().clean()
        if cleaned.get("link_enabled"):
            if not (cleaned.get("link_label") or "").strip():
                self.add_error("link_label", "برای پیوند عنوان وارد کنید.")
            try:
                cleaned["link_destination_payload"] = _validate_destination(cleaned.get("link_destination_type"), cleaned.get("link_destination_value"), cleaned.get("link_destination_value"))
            except ValidationError as exc:
                self.add_error("link_destination_value", exc)
        return cleaned

    def save(self, commit=True):
        obj = super().save(commit=False)
        obj.link = {"label": self.cleaned_data["link_label"].strip(), "destination": self.cleaned_data["link_destination_payload"]} if self.cleaned_data.get("link_enabled") else {}
        if commit:
            obj.save()
            self.save_m2m()
        return obj


@admin.register(SiteSettings)
class SiteSettingsAdmin(PlatformOwnerOnlyAdmin):
    form = SiteSettingsAdminForm
    readonly_fields = ("logo_preview", "favicon_preview", "share_image_preview", "updated_at")
    fieldsets = (
        ("هویت برند", {"fields": ("site_name", "brand_name_fa", "brand_name_en", "tagline", "logo", "logo_preview", "favicon", "favicon_preview", "seo_title_suffix", "seo_default_description", "seo_share_image", "share_image_preview")} ),
        ("پابرگ", {"fields": ("footer_tagline", "footer_note", "copyright")} ),
        ("راه‌های تماس", {"fields": ("contact_email_lines", "contact_phone_lines", "support_phone", "address", "business_hours", "social_links")} ),
        ("وضعیت", {"fields": ("updated_at",)}),
    )

    @admin.display(description="پیش‌نمایش لوگو")
    def logo_preview(self, obj):
        return format_html('<img src="{}" alt="" style="max-height:96px;max-width:240px;object-fit:contain">', obj.logo.url) if obj and obj.logo else "لوگو بارگذاری نشده است؛ نام برند نمایش داده می‌شود."

    @admin.display(description="پیش‌نمایش favicon")
    def favicon_preview(self, obj):
        return format_html('<img src="{}" alt="" style="max-height:48px;max-width:48px">', obj.favicon.url) if obj and obj.favicon else "بارگذاری نشده"

    @admin.display(description="پیش‌نمایش تصویر اشتراک")
    def share_image_preview(self, obj):
        return format_html('<img src="{}" alt="" style="max-height:96px;max-width:240px;object-fit:contain">', obj.seo_share_image.url) if obj and obj.seo_share_image else "بارگذاری نشده"
    def has_add_permission(self, request):
        return bool(request.user.is_superuser and not SiteSettings.objects.exists())
    def has_delete_permission(self, request, obj=None):
        return False


class PublicMediaAssetAdminForm(forms.ModelForm):
    tag_lines = forms.CharField(label="برچسب‌ها (هر برچسب در یک سطر)", required=False, widget=forms.Textarea(attrs={"rows": 3}))

    class Meta:
        model = PublicMediaAsset
        exclude = ("tags", "width", "height", "size_bytes", "uploaded_by")

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.fields["tag_lines"].initial = "\n".join(tag for tag in self.instance.tags if isinstance(tag, str))

    def clean_tag_lines(self):
        tags = [tag.strip() for tag in self.cleaned_data["tag_lines"].splitlines() if tag.strip()]
        if len(tags) > 30 or len(set(tags)) != len(tags):
            raise ValidationError("حداکثر ۳۰ برچسب یکتا وارد کنید.")
        return tags

    def save(self, commit=True):
        asset = super().save(commit=False)
        asset.tags = self.cleaned_data.get("tag_lines", [])
        if commit:
            asset.save()
            self.save_m2m()
        return asset


@admin.register(PublicMediaAsset)
class PublicMediaAssetAdmin(PlatformOwnerOnlyAdmin):
    form = PublicMediaAssetAdminForm
    list_display = ("title", "category", "dimensions", "size_bytes", "created_at")
    list_filter = ("category", "created_at")
    search_fields = ("title", "alt_text")
    date_hierarchy = "created_at"
    readonly_fields = ("image_preview", "image_url", "dimensions", "size_bytes", "uploaded_by", "created_at", "updated_at", "usage_count")
    fieldsets = (
        ("رسانهٔ عمومی", {"fields": ("title", "category", "image", "alt_text", "tag_lines")} ),
        ("پیش‌نمایش و جزئیات فایل", {"fields": ("image_preview", "image_url", "dimensions", "size_bytes", "usage_count", "uploaded_by", "created_at", "updated_at")} ),
    )

    def get_actions(self, request):
        actions = super().get_actions(request)
        actions.pop("delete_selected", None)
        return actions

    def get_readonly_fields(self, request, obj=None):
        fields = super().get_readonly_fields(request, obj)
        if obj and obj.usage_count:
            return (*fields, "image")
        return fields

    def has_delete_permission(self, request, obj=None):
        return bool(super().has_delete_permission(request, obj) and (obj is None or obj.usage_count == 0))

    def save_model(self, request, obj, form, change):
        if not obj.uploaded_by_id:
            obj.uploaded_by = request.user
        super().save_model(request, obj, form, change)

    @admin.display(description="پیش‌نمایش")
    def image_preview(self, obj):
        return format_html('<img src="{}" alt="{}" style="max-height:180px;max-width:320px;object-fit:contain">', obj.image.url, obj.alt_text) if obj and obj.image else "تصویری بارگذاری نشده است."

    @admin.display(description="نشانی عمومی")
    def image_url(self, obj):
        return obj.image.url if obj and obj.image else "—"

    @admin.display(description="ابعاد")
    def dimensions(self, obj):
        return f"{obj.width} × {obj.height}" if obj else "—"


@admin.register(NavigationItem)
class NavigationItemAdmin(PlatformOwnerOnlyAdmin):
    form = NavigationItemAdminForm
    list_display = ("label", "menu", "parent", "order", "visible")
    list_filter = ("menu", "visible")
    list_editable = ("order", "visible")
    search_fields = ("label",)
    ordering = ("menu", "order")
    fieldsets = (
        ("پیوند منو", {"fields": ("menu", "label", "parent", "order", "visible")} ),
        ("مقصد", {"fields": ("destination_type", "destination_value"), "description": "مسیر داخلی باید از مسیرهای ثبت‌شده باشد؛ پیوند خارجی فقط HTTPS، ایمیل یا تلفن است."}),
    )


@admin.register(Announcement)
class AnnouncementAdmin(PlatformOwnerOnlyAdmin):
    form = AnnouncementAdminForm
    list_display = ("title", "order", "visible", "starts_at", "ends_at")
    list_editable = ("order", "visible")
    fieldsets = (
        ("اعلان", {"fields": ("title", "body", "order", "visible", "starts_at", "ends_at")} ),
        ("پیوند اختیاری", {"fields": ("link_enabled", "link_label", "link_destination_type", "link_destination_value")} ),
    )


@admin.register(PublicPage)
class PublicPageAdmin(PlatformOwnerOnlyAdmin):
    form = PublicPageAdminForm
    list_display = ("kind", "title", "published", "updated_at")
    list_filter = ("published",)
    search_fields = ("title", "intro", "kind")
    ordering = ("kind",)
    readonly_fields = ("updated_at",)
    fieldsets = (
        ("محتوای صفحه", {"fields": ("kind", "title", "intro", "published", "updated_at")} ),
        ("بخش‌ها و چیدمان", {"fields": ("content",), "description": "برای صفحهٔ خانه از ویرایشگر ساخت‌یافتهٔ بخش‌ها استفاده کنید. فقط نوع‌های ثبت‌شدهٔ سایت قابل انتشارند."}),
        ("متن‌ها و فرم تماس", {"fields": ("page_eyebrow", "pricing_note", "pricing_faq_eyebrow", "pricing_faq_title", "login_audience_note", "blog_page_size", "contact_form_fields")} ),
        ("جدول مقایسهٔ تعرفه", {"fields": ("comparison_enabled", "comparison_eyebrow", "comparison_title", "comparison_columns", "comparison_rows")} ),
        ("سربرگ و بخش‌های وبلاگ", {"fields": ("blog_hero_eyebrow", "blog_hero_title", "blog_hero_description", "blog_show_featured", "blog_show_search", "blog_show_categories", "blog_show_cta")} ),
        ("دعوت به اقدام وبلاگ", {"fields": ("blog_cta_enabled", "blog_cta_title", "blog_cta_description", "blog_cta_label", "blog_cta_destination_type", "blog_cta_destination_value")} ),
        ("SEO و اشتراک اجتماعی", {"fields": ("seo_title", "seo_description", "canonical_url", "social_title", "social_description", "social_image_url", "seo_robots")} ),
    )

    def get_fieldsets(self, request, obj=None):
        groups = super().get_fieldsets(request, obj)
        if obj is None:
            return groups
        kind = obj.kind
        keep = {
            "home": {"content", "page_eyebrow"},
            "about": {"content", "page_eyebrow"},
            "contact": {"page_eyebrow", "contact_form_fields"},
            "assessments": {"page_eyebrow"},
            "pricing": {"page_eyebrow", "pricing_note", "pricing_faq_eyebrow", "pricing_faq_title",
                        "comparison_enabled", "comparison_eyebrow", "comparison_title", "comparison_columns", "comparison_rows"},
            "login": {"page_eyebrow", "login_audience_note"},
            "blog": {"page_eyebrow", "blog_page_size", "blog_hero_eyebrow", "blog_hero_title", "blog_hero_description",
                     "blog_show_featured", "blog_show_search", "blog_show_categories", "blog_show_cta", "blog_cta_enabled",
                     "blog_cta_title", "blog_cta_description", "blog_cta_label", "blog_cta_destination_type", "blog_cta_destination_value"},
        }.get(kind, set())
        output = []
        for title, options in groups:
            fields = options.get("fields", ())
            selected = tuple(field for field in fields if field in {"kind", "title", "intro", "published", "updated_at", "seo_title", "seo_description", "canonical_url", "social_title", "social_description", "social_image_url", "seo_robots"} or field in keep)
            if selected:
                output.append((title, {**options, "fields": selected}))
        return output


@admin.register(FAQ)
class FAQAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("question", "group", "order", "visible")
    list_filter = ("group", "visible")
    list_editable = ("order", "visible")
    search_fields = ("question", "answer")


@admin.register(BlogCategory)
class BlogCategoryAdmin(PlatformOwnerOnlyAdmin):
    list_display = ("name", "slug", "order", "visible")
    list_editable = ("order", "visible")


@admin.register(Author)
class AuthorAdmin(PlatformOwnerOnlyAdmin):
    search_fields = ("name", "role")


@admin.register(Article)
class ArticleAdmin(PlatformOwnerOnlyAdmin):
    form = ArticleAdminForm
    list_display = ("title", "category", "status", "featured", "visible", "published_at")
    list_filter = ("status", "featured", "visible", "category")
    list_editable = ("featured", "visible")
    search_fields = ("title", "summary", "slug")
    prepopulated_fields = {"slug": ("title",)}
    readonly_fields = ("created_at", "updated_at")
    fieldsets = (
        ("اطلاعات مقاله", {"fields": ("title", "subtitle", "slug", "summary", "category", "author", "cover", "cover_alt", "featured", "visible", "order")} ),
        ("متن ساخت‌یافته", {"fields": ("body",), "description": "متن فقط از بلوک‌های ساده و امن تشکیل می‌شود؛ HTML یا اسکریپت اجرا نمی‌شود."}),
        ("انتشار", {"fields": ("status", "published_at", "reading_minutes", "tag_lines", "related_articles", "shareable", "created_at", "updated_at")} ),
        ("SEO و اشتراک اجتماعی", {"fields": ("seo_title", "seo_description", "canonical_url", "social_title", "social_description", "social_image_url", "seo_robots")} ),
    )
    actions = ("publish_selected", "unpublish_selected")

    @admin.action(description="انتشار مقاله‌های انتخاب‌شده")
    def publish_selected(self, request, queryset):
        from django.utils import timezone
        queryset.update(status=Article.Status.PUBLISHED, published_at=timezone.now(), visible=True)

    @admin.action(description="بازگرداندن به پیش‌نویس")
    def unpublish_selected(self, request, queryset):
        queryset.update(status=Article.Status.DRAFT)


@admin.register(LegalDocument)
class LegalDocumentAdmin(PlatformOwnerOnlyAdmin):
    form = LegalDocumentAdminForm
    list_display = ("kind", "version", "title", "effective_at", "published")
    list_filter = ("kind", "published")
    readonly_fields = ("created_at", "created_by")
    fieldsets = (
        ("نسخهٔ سند", {"fields": ("kind", "version", "title", "intro", "effective_at", "published", "created_at", "created_by")} ),
        ("بخش‌ها و زیر‌بخش‌ها", {"fields": ("sections",)}),
        ("پیوست PDF عمومی", {"fields": ("attachment_label", "attachment")} ),
        ("SEO", {"fields": ("seo_title", "seo_description", "canonical_url", "social_title", "social_description", "social_image_url")} ),
    )
    actions = ("publish_selected",)

    @admin.action(description="انتشار نسخه‌های انتخاب‌شده")
    def publish_selected(self, request, queryset):
        queryset.update(published=True)
        for document in queryset:
            if not document.created_by_id:
                document.created_by = request.user
                document.save(update_fields=("created_by",))

    def save_model(self, request, obj, form, change):
        if not obj.created_by_id:
            obj.created_by = request.user
        super().save_model(request, obj, form, change)


@admin.register(ContactSubmission)
class ContactSubmissionAdmin(PlatformOwnerOnlyAdminMixin, admin.ModelAdmin):
    list_display = ("created_at", "handled")
    list_filter = ("handled", "created_at")
    readonly_fields = tuple(field.name for field in ContactSubmission._meta.fields)
    def has_add_permission(self, request):
        return False
    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(AuthenticationEditorial)
class AuthenticationEditorialAdmin(PlatformOwnerOnlyAdmin):
    form = AuthenticationEditorialAdminForm
    fieldsets = (
        ("متن صفحه‌های ورود، ثبت‌نام و بازیابی", {"fields": ("pages",)}),
        ("اطلاع‌رسانی احراز هویت", {"fields": ("image", "sections", "support_links", "contact_note", "updated_at")} ),
    )
    readonly_fields = ("updated_at",)
    def has_add_permission(self, request):
        return bool(request.user.is_superuser and not AuthenticationEditorial.objects.exists())
    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(DashboardEditorial)
class DashboardEditorialAdmin(PlatformOwnerOnlyAdmin):
    form = DashboardEditorialAdminForm
    list_display = ("audience", "updated_at")
    list_filter = ("audience",)
    search_fields = ("welcome_text", "help_text")
    fieldsets = (
        ("مخاطب و پیام خوشامد", {"fields": ("audience", "welcome_text", "help_text", "updated_at")} ),
        ("اعلان‌های داشبورد", {"fields": ("announcements",), "description": "اعلان‌ها فقط محتوای اطلاع‌رسانی‌اند و آمار یا مجوز سامانه را تغییر نمی‌دهند."}),
        ("معرفی صفحه‌ها", {"fields": ("page_description_lines", "sections")} ),
    )
    readonly_fields = ("updated_at",)


@admin.register(RegistrationPolicy)
class RegistrationPolicyAdmin(PlatformOwnerOnlyAdmin):
    fields = ("require_terms", "require_privacy", "updated_at")
    readonly_fields = ("updated_at",)
    def has_add_permission(self, request):
        return bool(request.user.is_superuser and not RegistrationPolicy.objects.exists())
    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(LegalAcknowledgement)
class LegalAcknowledgementAdmin(PlatformOwnerOnlyAdminMixin, admin.ModelAdmin):
    list_display = ("user", "document", "accepted_at")
    list_filter = ("document__kind", "accepted_at")
    readonly_fields = tuple(field.name for field in LegalAcknowledgement._meta.fields)
    def has_add_permission(self, request):
        return False
    def has_change_permission(self, request, obj=None):
        return False
    def has_delete_permission(self, request, obj=None):
        return False
