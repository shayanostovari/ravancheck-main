from django.conf import settings
from django.core.management.base import BaseCommand, CommandError
from django.db import connection, transaction

from content.models import Announcement, FAQ, NavigationItem, PublicPage, SiteSettings


SEED_GROUP = "staging-preview-v1"
NOTICE_TITLE = "محتوای staging"
NOTICE_BODY = "این متن‌ها پیش‌نمایش داخلی و تأییدنشده‌اند؛ قیمت، تصویر و اطلاعات تماس مصوب ارائه نشده‌اند."
STAGING_COPY = "این بخش محتوای نمونهٔ staging است و پیش از انتشار عمومی باید توسط مالک بازبینی و تأیید شود."


def _route(label, route):
    return {"label": label, "destination": {"type": "route", "route": route}}


def _home_sections():
    return [
        {
            "id": "staging-hero-v1", "type": "hero", "order": 1, "visible": True,
            "eyebrow": "پیش‌نمایش داخلی · محتوای تأییدنشده",
            "title": "روانچک", "subtitle": "محیط بررسی staging",
            "description": "این صفحه برای بازبینی چیدمان و ساختار محتوای سایت آماده شده است. متن نهایی هنوز تأیید نشده است.",
            "image": None,
            "primaryAction": {"label": "دربارهٔ این پیش‌نمایش", "destination": {"type": "route", "route": "about"}},
            "secondaryAction": {"label": "ساختار صفحهٔ تعرفه", "destination": {"type": "route", "route": "pricing"}},
            "items": [{"id": "staging-logo-placeholder-v1", "title": "لوگوی مصوب", "text": "در انتظار دریافت؛ تصویر فعلاً جای‌نگهدار است.", "icon": "image", "order": 1, "visible": True}],
        },
        {
            "id": "staging-trust-v1", "type": "trust", "order": 2, "visible": True,
            "eyebrow": "وضعیت محتوا", "title": "پیش‌نمایش staging",
            "items": [
                {"id": "staging-label-v1", "label": "فقط برای بازبینی داخلی", "icon": "eye", "order": 1, "visible": True},
                {"id": "staging-review-v1", "label": "متن‌ها تأیید نشده‌اند", "icon": "file", "order": 2, "visible": True},
                {"id": "staging-media-v1", "label": "تصاویر مصوب در انتظار دریافت", "icon": "image", "order": 3, "visible": True},
            ],
        },
        {
            "id": "staging-features-v1", "type": "features", "order": 3, "visible": True,
            "eyebrow": "ساختار صفحه", "title": "بخش‌های قابل ویرایش از پنل مدیریت",
            "description": "عنوان‌ها و چیدمان زیر نمونهٔ staging هستند؛ هیچ آمار یا قیمت مصوبی در این صفحه درج نشده است.",
            "items": [
                {"id": "staging-feature-home-v1", "icon": "layout", "title": "صفحهٔ خانه", "text": "بخش‌های این صفحه از محتوای ذخیره‌شده در Django خوانده می‌شوند.", "order": 1, "visible": True},
                {"id": "staging-feature-pages-v1", "icon": "file", "title": "صفحه‌های عمومی", "text": "ساختار نمونهٔ درباره، تعرفه و تماس در Django Admin قابل ویرایش است.", "order": 2, "visible": True},
                {"id": "staging-feature-media-v1", "icon": "image", "title": "جای‌نگهدار رسانه", "text": "تصویرهای تأییدشده و لوگوی کامل هنوز ارائه نشده‌اند.", "order": 3, "visible": True},
            ],
        },
        {
            "id": "staging-steps-v1", "type": "steps", "order": 4, "visible": True,
            "eyebrow": "روند تکمیل محتوا", "title": "از پیش‌نمایش تا تأیید نهایی",
            "items": [
                {"id": "staging-step-review-v1", "title": "بازبینی ساختار", "text": "چیدمان صفحه‌ها در محیط خصوصی staging بررسی می‌شود.", "order": 1, "visible": True},
                {"id": "staging-step-copy-v1", "title": "جایگزینی متن نمونه", "text": "متن نهایی فقط پس از دریافت و تأیید مالک در Django Admin ثبت می‌شود.", "order": 2, "visible": True},
                {"id": "staging-step-approval-v1", "title": "تأیید انتشار", "text": "انتشار عمومی خارج از این seed و نیازمند تأیید جداگانه است.", "order": 3, "visible": True},
            ],
        },
        {
            "id": "staging-cta-v1", "type": "cta", "order": 5, "visible": True,
            "title": "محتوای این سایت هنوز برای انتشار تأیید نشده است.",
            "description": STAGING_COPY,
            "primaryAction": {"label": "مشاهدهٔ صفحهٔ درباره", "destination": {"type": "route", "route": "about"}},
            "secondaryAction": {"label": "راه‌های تماس", "destination": {"type": "route", "route": "contact"}},
        },
    ]


def _about_sections():
    return [
        {
            "id": "staging-about-hero-v1", "type": "hero", "order": 1, "visible": True,
            "eyebrow": "درباره روانچک · پیش‌نمایش staging",
            "title": "معرفی روانچک", "subtitle": "ساختار نمونهٔ صفحهٔ درباره",
            "description": STAGING_COPY, "decoration": "arc",
            "primaryAction": {"label": "صفحهٔ تعرفه", "destination": {"type": "route", "route": "pricing"}},
        },
        {
            "id": "staging-about-story-v1", "type": "story", "order": 2, "visible": True,
            "eyebrow": "روانچک چیست؟", "title": "ابزاری برای کار روزانهٔ متخصص",
            "description": "این عنوان از ساختار پیش‌نمایش موجود گرفته شده و متن نهایی آن تأیید نشده است.",
            "image": None,
            "body": [{"type": "paragraph", "text": "این متن نمونه نمایشی است و فقط برای نشان‌دادن چیدمان صفحه نوشته شده است. متن نهایی از پنل مدیریت روانچک ثبت می‌شود."}],
        },
        {
            "id": "staging-about-features-v1", "type": "features", "order": 3, "visible": True,
            "eyebrow": "ساختار نمونه", "title": "بخش‌های محتوایی برای بازبینی",
            "items": [
                {"id": "staging-about-feature-catalog-v1", "icon": "clipboard", "title": "بانک آزمون", "text": "عنوان برگرفته از پیش‌نمایش؛ توضیح نهایی و محتوای کاتالوگ در انتظار تأیید است.", "order": 1, "visible": True},
                {"id": "staging-about-feature-records-v1", "icon": "users", "title": "پروندهٔ مراجع", "text": "عنوان نمایشی برای بررسی چیدمان؛ هیچ دادهٔ مراجع در این صفحه قرار ندارد.", "order": 2, "visible": True},
                {"id": "staging-about-feature-admin-v1", "icon": "layout", "title": "مدیریت محتوا", "text": "این متن نمونه از PostgreSQL خوانده می‌شود و در Django Admin قابل ویرایش است.", "order": 3, "visible": True},
            ],
        },
        {
            "id": "staging-about-steps-v1", "type": "steps", "order": 4, "visible": True,
            "eyebrow": "روند تکمیل", "title": "بازبینی این صفحه",
            "items": [
                {"id": "staging-about-step-layout-v1", "title": "بررسی ساختار", "text": "ترتیب و نمایش بخش‌های نمونه بازبینی می‌شوند.", "order": 1, "visible": True},
                {"id": "staging-about-step-copy-v1", "title": "تأیید متن", "text": "متن نهایی باید از سوی مالک ارائه و تأیید شود.", "order": 2, "visible": True},
                {"id": "staging-about-step-media-v1", "title": "افزودن رسانهٔ مصوب", "text": "تصویر فعلی خالی است تا فایل‌های تأییدشده دریافت شوند.", "order": 3, "visible": True},
            ],
        },
        {
            "id": "staging-about-cta-v1", "type": "cta", "order": 5, "visible": True,
            "title": "متن و تصویر نهایی در انتظار تأیید مالک است.",
            "primaryAction": {"label": "صفحهٔ تماس staging", "destination": {"type": "route", "route": "contact"}},
        },
    ]


def _pages():
    seo = {"title": "پیش‌نمایش خصوصی روانچک · staging", "description": STAGING_COPY, "robots": "noindex,nofollow,noarchive"}
    return [
        {
            "kind": PublicPage.Kind.HOME, "title": "روانچک | پیش‌نمایش staging", "intro": STAGING_COPY,
            "content": _home_sections(), "settings": {"eyebrow": "پیش‌نمایش staging"}, "seo": seo, "published": True,
        },
        {
            "kind": PublicPage.Kind.ABOUT, "title": "درباره روانچک | staging", "intro": STAGING_COPY,
            "content": _about_sections(), "settings": {"eyebrow": "درباره ما · پیش‌نمایش staging"}, "seo": seo, "published": True,
        },
        {
            "kind": PublicPage.Kind.PRICING, "title": "اشتراک‌ها | پیش‌نمایش staging", "intro": "ساختار صفحهٔ تعرفه در حال بازبینی است؛ هیچ قیمت یا طرح خرید مصوبی ثبت نشده است.",
            "content": [],
            "settings": {
                "eyebrow": "تعرفه‌ها · پیش‌نمایش staging",
                "note": "قیمت و طرح قابل خرید در این محیط ثبت نشده است. این ساختار نمونهٔ staging است و تأیید مالک نشده است.",
                "faqEyebrow": "پرسش‌های پیش‌نمایش", "faqTitle": "اطلاعات staging",
            },
            "seo": seo, "published": True,
        },
        {
            "kind": PublicPage.Kind.CONTACT, "title": "تماس با روانچک | staging",
            "intro": "ساختار نمونهٔ صفحهٔ تماس؛ اطلاعات رسمی هنوز ارائه و تأیید نشده است.", "content": [],
            "settings": {
                "eyebrow": "تماس با ما · پیش‌نمایش staging",
                "instructions": "ایمیل، شماره، نشانی و فرم تماس مصوب در این محیط ارائه نشده‌اند؛ این صفحه فقط جای‌نگهدار staging است.",
                "image": None, "phones": [], "emails": [], "address": None,
                "workingHours": [], "social": [], "map": None,
            },
            "seo": seo, "published": True,
        },
    ]


HEADER_NAVIGATION = [
    ("خانه", "home", 1),
    ("بانک آزمون‌ها", "assessments", 2),
    ("اشتراک‌ها", "pricing", 3),
    ("درباره ما", "about", 4),
    ("تماس با ما", "contact", 5),
]
FOOTER_NAVIGATION = [
    ("درباره ما", "about", 1),
    ("اشتراک‌ها", "pricing", 2),
    ("تماس با ما", "contact", 3),
]
STAGING_FAQS = [
    ("وضعیت متن‌های این سایت چیست؟", "متن‌های فعلی نمونهٔ staging هستند و برای انتشار عمومی تأیید نشده‌اند."),
    ("آیا قیمت یا طرح مصوبی در این محیط وجود دارد؟", "خیر. هیچ مبلغ یا طرح قابل خریدی در این پیش‌نمایش ثبت نشده است."),
    ("لوگو و تصویرهای صفحه کجا هستند؟", "فایل لوگوی کامل و تصویرهای مصوب هنوز ارائه نشده‌اند؛ اجزای صفحه جای‌نگهدار دارند."),
    ("آیا این محتوا برای انتشار عمومی آماده است؟", "خیر. محتوا فقط برای بازبینی داخلی staging است و پیش از انتشار نیاز به تأیید مالک دارد."),
]


class Command(BaseCommand):
    help = "Create-only seed for the private staging public-content CMS. Dry-run unless --apply is passed."

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true", help="Write missing rows to the PostgreSQL staging database.")

    def handle(self, *args, **options):
        apply = options["apply"]
        if apply and (settings.SETTINGS_MODULE != "config.settings.staging" or settings.DEBUG):
            raise CommandError("--apply is allowed only with config.settings.staging and DEBUG=False.")
        if apply and connection.vendor != "postgresql":
            raise CommandError("--apply requires PostgreSQL; no records were changed.")

        counts = {"created": 0, "preserved": 0}

        def record(label, exists, create):
            if exists:
                counts["preserved"] += 1
                self.stdout.write(f"PRESERVE {label}: an existing record was left unchanged.")
            elif apply:
                create()
                counts["created"] += 1
                self.stdout.write(f"CREATED {label}.")
            else:
                counts["created"] += 1
                self.stdout.write(f"WOULD CREATE {label}.")

        def create_pages():
            for values in _pages():
                kind = values["kind"]
                record(
                    f"PublicPage:{kind}",
                    PublicPage.objects.filter(kind=kind).exists(),
                    lambda values=values: PublicPage.objects.create(**values),
                )

        def create_navigation(menu, rows):
            if NavigationItem.objects.filter(menu=menu).exists():
                counts["preserved"] += 1
                self.stdout.write(f"PRESERVE NavigationItem:{menu}: existing menu rows were left unchanged.")
                return
            for label, route, order in rows:
                record(
                    f"NavigationItem:{menu}:{route}", False,
                    lambda label=label, route=route, order=order: NavigationItem.objects.create(
                        menu=menu, label=label, destination={"type": "route", "route": route},
                        order=order, visible=True,
                    ),
                )

        def apply_seed():
            record(
                "SiteSettings:singleton",
                SiteSettings.objects.exists(),
                lambda: SiteSettings.objects.create(
                    site_name="روانچک · محیط خصوصی staging",
                    brand_name_fa="روانچک", brand_name_en="RavanCheck",
                    tagline="پیش‌نمایش staging · لوگوی مصوب هنوز ارائه نشده",
                    footer_tagline="محتوای نمونه برای بازبینی داخلی",
                    footer_note="این صفحه خصوصی و محتوای آن تأییدنشده است.",
                    seo_title_suffix="روانچک · staging",
                    seo_default_description=STAGING_COPY,
                    contact_emails=[], contact_phones=[], support_phone="",
                    business_hours=[], address="", social_links=[], copyright="",
                ),
            )
            record(
                f"Announcement:{NOTICE_TITLE}",
                Announcement.objects.filter(title=NOTICE_TITLE).exists(),
                lambda: Announcement.objects.create(
                    title=NOTICE_TITLE, body=NOTICE_BODY, order=0, visible=True,
                ),
            )
            create_navigation(NavigationItem.Menu.HEADER, HEADER_NAVIGATION)
            create_navigation(NavigationItem.Menu.FOOTER, FOOTER_NAVIGATION)
            create_pages()
            for index, (question, answer) in enumerate(STAGING_FAQS, start=1):
                record(
                    f"FAQ:{index}",
                    FAQ.objects.filter(group=SEED_GROUP, question=question).exists(),
                    lambda question=question, answer=answer, index=index: FAQ.objects.create(
                        question=question, answer=answer, group=SEED_GROUP,
                        order=index, visible=True,
                    ),
                )

        if apply:
            with transaction.atomic():
                apply_seed()
            self.stdout.write(self.style.SUCCESS(
                f"Staging content seed completed: created={counts['created']}, preserved={counts['preserved']}."
            ))
        else:
            apply_seed()
            self.stdout.write(self.style.WARNING(
                f"Dry run only: would_create={counts['created']}, existing_preserved={counts['preserved']}. "
                "No database rows were changed. Use --apply only on the private staging PostgreSQL."
            ))
