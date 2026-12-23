import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urlparse

from django.conf import settings
from django.core.cache import cache
from django.db.models import Count, Prefetch, Q
from django.http import FileResponse, Http404, JsonResponse
from django.utils import timezone
from django.views.decorators.cache import cache_control
from django.views.decorators.http import require_GET, require_POST

from assessments.models import Assessment, AssessmentCategory, AssessmentVersion, version_is_assignable
from organizations.models import SubscriptionPlan
from .models import Announcement, Article, BlogCategory, ContactSubmission, FAQ, LegalDocument, NavigationItem, PublicPage, SiteSettings

PUBLIC_ASSET_TYPES = {
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".jpeg": "image/jpeg",
    ".jpg": "image/jpeg",
    ".pdf": "application/pdf",
    ".png": "image/png",
    ".webp": "image/webp",
}


@require_GET
@cache_control(public=True, max_age=300, stale_while_revalidate=600)
def public_asset(request, asset_path):
    public_root = (Path(settings.MEDIA_ROOT) / "public").resolve()
    try:
        candidate = (public_root / asset_path).resolve(strict=True)
        candidate.relative_to(public_root)
    except (OSError, RuntimeError, ValueError):
        raise Http404
    if not candidate.is_file():
        raise Http404
    content_type = PUBLIC_ASSET_TYPES.get(candidate.suffix.lower())
    if not content_type:
        raise Http404
    is_pdf = content_type == "application/pdf"
    response = FileResponse(
        candidate.open("rb"),
        as_attachment=is_pdf,
        filename=candidate.name if is_pdf else None,
        content_type=content_type,
    )
    response["X-Content-Type-Options"] = "nosniff"
    response["X-Frame-Options"] = "DENY"
    response["Referrer-Policy"] = "no-referrer"
    response["Content-Security-Policy"] = "default-src 'none'; sandbox"
    return response


def _asset(field, alt=""):
    return {"url": field.url, "alt": alt} if field else None


def _nav(item):
    return {"id": str(item.pk), "label": item.label, "destination": _object(item.destination), "order": item.order, "visible": item.visible, "parentId": str(item.parent_id) if item.parent_id else None}


def _seo(value):
    if not isinstance(value, dict):
        return {}
    result = dict(value)
    image = result.get("ogImage")
    if isinstance(image, str):
        result["ogImage"] = {"url": image, "alt": ""}
    elif isinstance(image, dict) and isinstance(image.get("url"), str):
        result["ogImage"] = {"url": image["url"], "alt": image.get("alt", "") if isinstance(image.get("alt", ""), str) else ""}
    return result


def _object(value):
    return value if isinstance(value, dict) else {}


def _array(value):
    return value if isinstance(value, list) else []


@require_GET
@cache_control(public=True, max_age=60, stale_while_revalidate=120)
def public_content(request):
    site = SiteSettings.objects.first()
    pages = {page.kind: page for page in PublicPage.objects.filter(published=True)}
    home = pages.get(PublicPage.Kind.HOME)
    assessments_page = pages.get(PublicPage.Kind.ASSESSMENTS)
    pricing_page = pages.get(PublicPage.Kind.PRICING)
    login_page = pages.get(PublicPage.Kind.LOGIN)
    now = timezone.now()
    announcements = Announcement.objects.filter(visible=True).filter(Q(starts_at__isnull=True) | Q(starts_at__lte=now)).filter(Q(ends_at__isnull=True) | Q(ends_at__gt=now)).order_by("order", "pk")
    categories = AssessmentCategory.objects.filter(visible=True).order_by("order", "name")
    published = Assessment.objects.filter(published=True, catalog_visible=True, versions__status=AssessmentVersion.Status.PUBLISHED).filter(
        Q(category__isnull=True) | Q(category__visible=True)
    ).select_related("category").prefetch_related(Prefetch(
        "versions", queryset=AssessmentVersion.objects.filter(status=AssessmentVersion.Status.PUBLISHED).prefetch_related("questions").order_by("-number"), to_attr="_published_versions",
    )).distinct().order_by("display_order", "title")
    if not (settings.DEBUG and getattr(settings, "ALLOW_SYNTHETIC_ASSESSMENT_EXECUTION", False)):
        published = published.exclude(is_development_fixture=True)
    categories_out = [{"id": str(c.pk), "name": c.name, "description": c.description, "image": _asset(c.image, c.image_alt),
                      "icon": c.icon or None, "order": c.order, "visible": c.visible} for c in categories]
    assessments_out = []
    for assessment in published:
        version = assessment._published_versions[0] if assessment._published_versions else None
        if not version:
            continue
        scientific = assessment.scientific_metadata if isinstance(assessment.scientific_metadata, dict) else {}
        references = scientific.get("references", [])
        limitations = scientific.get("limitations", [])
        assessments_out.append({"id": str(assessment.pk), "code": assessment.code, "title": assessment.title,
            "englishTitle": assessment.english_title or None, "categoryId": str(assessment.category_id or "uncategorized"),
            "categoryName": assessment.category.name if assessment.category else "",
            "description": assessment.short_description or assessment.description, "details": assessment.description,
            "questionCount": len(version.questions.all()), "durationMinutes": assessment.estimated_duration_minutes,
            "image": _asset(assessment.public_cover, assessment.public_cover_alt),
            "targetPopulation": assessment.target_population or None, "featured": assessment.featured,
            # Visibility and execution eligibility are independent. Imported clinical drafts remain unavailable.
            "available": version_is_assignable(version), "executionEligible": version_is_assignable(version),
            "developmentOnly": bool(assessment.is_development_fixture and not version.is_clinically_executable),
            "analysisReady": False, "visible": True, "instructions": version.instructions or assessment.instructions or None,
            "application": scientific.get("application") if isinstance(scientific.get("application"), str) else None,
            "references": references if isinstance(references, list) and all(isinstance(item, str) for item in references) else [],
            "limitations": limitations if isinstance(limitations, list) and all(isinstance(item, str) for item in limitations) else [],
            "seo": _seo(assessment.seo), "order": assessment.display_order, "visible": assessment.catalog_visible})
    site_out = {
        "siteName": site.site_name if site else "", "brandNameFa": site.brand_name_fa if site else "", "brandNameEn": (site.brand_name_en or None) if site else None,
        "tagline": (site.tagline or None) if site else None, "footerTagline": (site.footer_tagline or None) if site else None,
        "footerNote": (site.footer_note or None) if site else None, "logo": _asset(site.logo) if site else None, "favicon": _asset(site.favicon) if site else None,
        "contact": {"emails": _array(site.contact_emails) if site else [], "phones": _array(site.contact_phones) if site else [],
            "supportPhone": (site.support_phone or None) if site else None, "businessHours": _array(site.business_hours) if site else [],
            "address": (site.address or None) if site else None},
        "social": _array(site.social_links) if site else [],
        "headerNavigation": [_nav(i) for i in NavigationItem.objects.filter(menu=NavigationItem.Menu.HEADER, visible=True).order_by("order", "pk")],
        "footerNavigation": [_nav(i) for i in NavigationItem.objects.filter(menu=NavigationItem.Menu.FOOTER, visible=True).order_by("order", "pk")],
        "copyright": (site.copyright or None) if site else None,
        "announcements": [{"id": str(a.pk), "title": a.title, "text": a.body or a.title, "tone": "info", "link": _object(a.link) or None, "order": a.order, "visible": a.visible} for a in announcements],
        "seo": {
            "titleSuffix": (site.seo_title_suffix or None) if site else None,
            "defaultDescription": (site.seo_default_description or None) if site else None,
            "shareImage": _asset(site.seo_share_image) if site else None,
        },
    }
    def intro(page):
        cfg = _object(page.settings) if page else {}
        return {"eyebrow": cfg.get("eyebrow"), "title": page.title if page else "", "description": page.intro if page else None}
    pricing_cfg = _object(pricing_page.settings) if pricing_page else {}
    plans_out = [{
        "id": str(p.pk), "name": p.name, "planType": p.kind,
        "durationLabel": p.duration_label or f"{p.duration_months} ماه",
        "price": {"amount": p.amount, "currency": p.currency} if p.amount is not None else None,
        "originalPrice": {"amount": p.original_amount, "currency": p.currency} if p.original_amount is not None else None,
        "promotionalLabel": p.promotional_label or None, "description": p.description,
        "features": p.features, "available": bool(p.available and settings.DEBUG and getattr(settings, "PAYMENT_PROVIDER", "unavailable") == "development"), "recommended": p.recommended,
        "discountEligible": p.discount_eligible, "order": p.order, "visible": p.visible,
    } for p in SubscriptionPlan.objects.filter(visible=True).order_by("order", "duration_months")]
    payload = {
        "site": site_out,
        "homepage": {"sections": _array(home.content) if home else [], "seo": _seo(home.seo if home else {})},
        "pages": {
            "assessments": {**intro(assessments_page), "seo": _seo(assessments_page.seo if assessments_page else {})},
            "pricing": {**intro(pricing_page), "seo": _seo(pricing_page.seo if pricing_page else {}), "note": pricing_cfg.get("note"), "comparison": pricing_cfg.get("comparison"), "faqEyebrow": pricing_cfg.get("faqEyebrow"), "faqTitle": pricing_cfg.get("faqTitle"), "faqs": [{"id": str(f.pk), "question": f.question, "answer": f.answer, "group": f.group or None, "order": f.order, "visible": f.visible} for f in FAQ.objects.filter(visible=True).order_by("order", "pk")]},
            "login": {**intro(login_page), "audienceNote": _object(login_page.settings).get("audienceNote") if login_page else None},
        }, "categories": categories_out, "assessments": assessments_out, "plans": plans_out,
    }
    response = JsonResponse(payload)
    response["Vary"] = "Accept-Encoding"
    return response


@require_GET
@cache_control(public=True, max_age=60, stale_while_revalidate=120)
def about(request):
    page = PublicPage.objects.filter(kind=PublicPage.Kind.ABOUT, published=True).first()
    if not page:
        return JsonResponse({"detail": "Not found"}, status=404)
    return JsonResponse({"seo": _seo(page.seo), "sections": _array(page.content)})


@require_GET
@cache_control(public=True, max_age=60, stale_while_revalidate=120)
def contact_page(request):
    page = PublicPage.objects.filter(kind=PublicPage.Kind.CONTACT, published=True).first()
    if not page:
        return JsonResponse({"detail": "Not found"}, status=404)
    settings_value = _object(page.settings)
    return JsonResponse({
        "seo": _seo(page.seo),
        "intro": {
            "eyebrow": settings_value.get("eyebrow"),
            "title": page.title,
            "description": page.intro or None,
        },
        **settings_value,
    })


def _article_summary(article):
    return {"id": str(article.pk), "slug": article.slug, "title": article.title, "summary": article.summary or None,
        "cover": _asset(article.cover, article.cover_alt), "category": ({"slug": article.category.slug, "name": article.category.name} if article.category else None),
        "author": ({"name": article.author.name, "role": article.author.role or None, "avatar": _asset(article.author.avatar)} if article.author else None),
        "publishedAt": article.published_at.isoformat() if article.published_at else None, "readingMinutes": article.reading_minutes,
        "featured": article.featured, "order": article.order, "visible": article.visible}


def _published_articles():
    return Article.objects.filter(status=Article.Status.PUBLISHED, visible=True, published_at__lte=timezone.now()).select_related("category", "author")


@require_GET
@cache_control(public=True, max_age=60, stale_while_revalidate=120)
def blog(request):
    page = PublicPage.objects.filter(kind=PublicPage.Kind.BLOG, published=True).first()
    if not page:
        return JsonResponse({"detail": "Not found"}, status=404)
    config = _object(page.settings) if page else {}
    featured = [_article_summary(a) for a in _published_articles().filter(featured=True).order_by("-published_at")[:6]]
    categories = [{"id": str(c.pk), "slug": c.slug, "name": c.name, "description": c.description or None, "image": _asset(c.image), "order": c.order, "visible": c.visible} for c in BlogCategory.objects.filter(visible=True).order_by("order", "name")]
    return JsonResponse({"seo": _seo(page.seo if page else {}), "hero": _object(config.get("hero")) or {"title": page.title, "description": page.intro or None}, "categories": categories, "featured": featured, "sections": _object(config.get("sections")), "cta": _object(config.get("cta")) or None})


@require_GET
@cache_control(public=True, max_age=60, stale_while_revalidate=120)
def articles(request):
    try:
        page = max(1, min(int(request.GET.get("page", "1")), 10000))
    except ValueError:
        return JsonResponse({"detail": "Invalid page"}, status=400)
    blog_page = PublicPage.objects.filter(kind=PublicPage.Kind.BLOG, published=True).first()
    configured_size = _object(blog_page.settings).get("pageSize") if blog_page else None
    page_size = min(100, max(1, configured_size)) if type(configured_size) is int else 12
    qs = _published_articles()
    search = request.GET.get("search", "")[:100].strip()
    category = request.GET.get("category", "")[:100]
    if search:
        qs = qs.filter(Q(title__icontains=search) | Q(summary__icontains=search))
    if category:
        qs = qs.filter(category__slug=category)
    if request.GET.get("featured") == "true":
        qs = qs.filter(featured=True)
    total = qs.count()
    page_count = (total + page_size - 1) // page_size
    rows = qs.order_by("-published_at", "order")[((page - 1) * page_size):(page * page_size)]
    return JsonResponse({"items": [_article_summary(a) for a in rows], "page": page, "pageCount": page_count, "total": total})


@require_GET
@cache_control(public=True, max_age=60, stale_while_revalidate=120)
def article_detail(request, slug):
    article = _published_articles().filter(slug=slug).first()
    if not article:
        return JsonResponse({"detail": "Not found"}, status=404)
    previous = _published_articles().filter(published_at__lt=article.published_at).order_by("-published_at").first()
    next_article = _published_articles().filter(published_at__gt=article.published_at).order_by("published_at").first()
    related = _published_articles().filter(pk__in=article.related_articles.values("pk")).exclude(pk=article.pk).order_by("-published_at", "order")[:6]
    payload = {**_article_summary(article), "subtitle": article.subtitle or None, "updatedAt": article.updated_at.isoformat(), "body": _array(article.body), "tags": _array(article.tags),
        "tableOfContents": None, "shareable": article.shareable, "related": [_article_summary(item) for item in related],
        "previous": {"slug": previous.slug, "title": previous.title} if previous else None,
        "next": {"slug": next_article.slug, "title": next_article.title} if next_article else None, "seo": _seo(article.seo)}
    return JsonResponse(payload)


@require_GET
@cache_control(public=True, max_age=60, stale_while_revalidate=120)
def legal_document(request, kind):
    if kind not in {LegalDocument.Kind.TERMS, LegalDocument.Kind.PRIVACY}:
        return JsonResponse({"detail": "Not found"}, status=404)
    item = LegalDocument.objects.filter(kind=kind, published=True).order_by("-created_at").first()
    if not item:
        return JsonResponse({"detail": "Not found"}, status=404)
    return JsonResponse({"seo": _seo(item.seo), "title": item.title, "intro": item.intro or None, "version": item.version,
        "effectiveDate": item.effective_at.isoformat() if item.effective_at else None, "updatedAt": item.created_at.isoformat(),
        "sections": _array(item.sections), "contactNote": None,
        "attachment": {"label": item.attachment_label, "url": item.attachment.url} if item.attachment else None})


@require_GET
@cache_control(public=True, max_age=300, stale_while_revalidate=600)
def sitemap_entries(request):
    origin = settings.PUBLIC_SITE_URL
    parsed = urlparse(origin)
    loopback_http = (
        getattr(settings, "ALLOW_LOOPBACK_HTTP_PUBLIC_SITE_URL", False)
        and parsed.scheme == "http"
        and parsed.hostname in {"localhost", "127.0.0.1", "::1"}
    )
    if not parsed.netloc or (parsed.scheme != "https" and not loopback_http):
        return JsonResponse({"detail": "PUBLIC_SITE_URL is not configured."}, status=503)
    paths = ["/", "/assessments", "/pricing"]
    pages = set(PublicPage.objects.filter(published=True).values_list("kind", flat=True))
    for kind in (PublicPage.Kind.ABOUT, PublicPage.Kind.CONTACT, PublicPage.Kind.BLOG):
        if kind in pages:
            paths.append({PublicPage.Kind.ABOUT: "/about", PublicPage.Kind.CONTACT: "/contact", PublicPage.Kind.BLOG: "/blog"}[kind])
    for kind, path in ((LegalDocument.Kind.TERMS, "/terms"), (LegalDocument.Kind.PRIVACY, "/privacy")):
        if LegalDocument.objects.filter(kind=kind, published=True).exists():
            paths.append(path)
    paths.extend(f"/assessments/{item.pk}" for item in Assessment.objects.filter(published=True, versions__status=AssessmentVersion.Status.PUBLISHED).distinct())
    paths.extend(f"/blog/{slug}" for slug in _published_articles().values_list("slug", flat=True))
    return JsonResponse({"urls": [origin + path for path in paths]})


@require_POST
def contact_submit(request):
    # Fingerprint is one-way and only used for a small abuse throttle.
    fingerprint = hashlib.sha256((request.META.get("REMOTE_ADDR", "") + settings.SECRET_KEY).encode()).hexdigest()
    key = f"contact:{fingerprint}"
    if cache.add(key, 1, 3600):
        attempts = 1
    else:
        try:
            attempts = cache.incr(key)
        except ValueError:
            cache.add(key, 1, 3600)
            attempts = 1
    if attempts > 3:
        return JsonResponse({"status": "rejected", "message": "درخواست‌های زیادی ثبت شده است.", "fieldErrors": {}}, status=429)
    try:
        body = json.loads(request.body)
        values = body.get("values")
    except (json.JSONDecodeError, AttributeError):
        values = None
    if not isinstance(values, dict) or len(values) > 40 or any(not isinstance(k, str) or not isinstance(v, str) or len(k) > 80 or len(v) > 4000 for k, v in values.items()):
        return JsonResponse({"status": "rejected", "message": "اطلاعات فرم معتبر نیست.", "fieldErrors": {}}, status=400)
    page = PublicPage.objects.filter(kind=PublicPage.Kind.CONTACT, published=True).first()
    form_config = _object(_object(page.settings).get("form")) if page else {}
    raw_fields = form_config.get("fields", [])
    allowed = _validated_contact_fields(raw_fields)
    if allowed is None:
        return JsonResponse({"status": "rejected", "message": "فرم تماس در دسترس نیست.", "fieldErrors": {}}, status=503)
    errors = {}
    clean_values = {key: value.strip() for key, value in values.items()}
    for key, field in allowed.items():
        val = clean_values.get(key, "")
        maximum = field.get("maxLength") or 4000
        if field.get("required") and not val:
            errors[key] = "تکمیل این مورد ضروری است."
        elif len(val) > maximum:
            errors[key] = "طول اطلاعات بیش از حد مجاز است."
        elif val and field["type"] == "email" and not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", val):
            errors[key] = "نشانی ایمیل معتبر نیست."
        elif val and field["type"] == "phone" and not re.fullmatch(r"\+?\d[\d\s-]{6,17}", val):
            errors[key] = "شماره تماس معتبر نیست."
        elif field.get("type") == "select" and val and val not in {o.get("value") for o in field.get("options", []) if isinstance(o, dict)}:
            errors[key] = "گزینه انتخاب‌شده معتبر نیست."
    if errors or set(values) - set(allowed):
        return JsonResponse({"status": "rejected", "message": "لطفاً اطلاعات فرم را بررسی کنید.", "fieldErrors": errors}, status=400)
    ContactSubmission.objects.create(values=clean_values, remote_fingerprint=fingerprint)
    return JsonResponse({"status": "accepted", "message": None}, status=201)


def _validated_contact_fields(fields):
    if not isinstance(fields, list) or not fields:
        return None
    allowed = {}
    supported_types = {"text", "phone", "email", "textarea", "select"}
    for field in fields:
        if not isinstance(field, dict):
            return None
        field_id, field_type = field.get("id"), field.get("type")
        required, visible = field.get("required", False), field.get("visible", True)
        maximum = field.get("maxLength")
        options = field.get("options", [])
        if (
            not isinstance(field_id, str)
            or not re.fullmatch(r"[A-Za-z0-9_-]{1,80}", field_id)
            or field_id in allowed
            or field_type not in supported_types
            or type(required) is not bool
            or type(visible) is not bool
            or (maximum is not None and (type(maximum) is not int or not 1 <= maximum <= 4000))
            or not isinstance(options, list)
        ):
            return None
        if field_type == "select":
            option_values = [option.get("value") for option in options if isinstance(option, dict)]
            if (
                len(option_values) != len(options)
                or not option_values
                or any(not isinstance(value, str) or not value or len(value) > 200 for value in option_values)
                or len(set(option_values)) != len(option_values)
            ):
                return None
        allowed[field_id] = field
    return {field_id: field for field_id, field in allowed.items() if field.get("visible", True)}
