"""Bounded, version-aware import for legacy assessment JSON and schema v2."""

from __future__ import annotations

import hashlib
import json
import re
from dataclasses import dataclass
from typing import Any

from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction

from .models import (
    Assessment,
    AssessmentCategory,
    AssessmentMediaAsset,
    AssessmentVersion,
    ImportRecord,
    Question,
    QuestionOption,
)

MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_BATCH_FILES = 20
MAX_BATCH_BYTES = 25 * 1024 * 1024
MAX_BATCH_FORMS = 500
MAX_BATCH_QUESTIONS = 10_000
MAX_BATCH_OPTIONS = 100_000
MAX_JSON_DEPTH = 20
MAX_FORMS = 100
MAX_QUESTIONS_PER_FORM = 1000
MAX_OPTIONS_PER_QUESTION = 100
MAX_TEXT_LENGTH = 20_000
MEDIA_CODE = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
SOURCE_ID = re.compile(r"^[A-Za-z0-9._:-]{1,200}$")
V2_QUESTION_TYPES = {
    "single_choice_text": Question.Type.SINGLE,
    "multiple_selection_text": Question.Type.MULTIPLE,
    "single_choice_image": Question.Type.IMAGE,
}
ASSESSMENT_METADATA_FIELDS = {
    "title", "english_title", "short_description", "description", "target_population",
    "estimated_duration_minutes", "instructions", "featured", "display_order",
    "catalog_visible", "public_cover", "public_cover_alt",
}


@dataclass(frozen=True)
class ImportPreview:
    sha256: str
    forms: list[dict[str, Any]]
    warnings: list[str]
    question_count: int
    option_count: int
    schema_version: int = 1


class ImportValidationError(ValueError):
    def __init__(self, errors: list[dict[str, str]]):
        self.errors = errors
        super().__init__("ساختار فایل آزمون معتبر نیست.")


class ImportMappingError(ValueError):
    pass


class DuplicateImport(Exception):
    def __init__(self, record: ImportRecord):
        self.record = record
        super().__init__("این فایل پیش‌تر وارد شده است.")


def validate_batch(sources: list[tuple[str, bytes | str]]) -> list[ImportPreview]:
    """Validate one bounded batch before any assessment rows are written."""
    errors: list[dict[str, str]] = []
    if not sources:
        raise ImportValidationError([{"location": "batch.files", "message": "حداقل یک فایل لازم است."}])
    if len(sources) > MAX_BATCH_FILES:
        raise ImportValidationError([{"location": "batch.files", "message": f"حداکثر {MAX_BATCH_FILES} فایل در هر نوبت مجاز است."}])
    raw_sources = [source.encode("utf-8") if isinstance(source, str) else source for _, source in sources]
    if sum(map(len, raw_sources)) > MAX_BATCH_BYTES:
        raise ImportValidationError([{"location": "batch.size", "message": "حجم مجموع فایل‌های این نوبت از ۲۵ مگابایت بیشتر است."}])
    previews: list[ImportPreview] = []
    for (filename, _), raw in zip(sources, raw_sources, strict=True):
        try:
            previews.append(validate_source(raw))
        except ImportValidationError as exc:
            errors.extend({"location": f"{filename} · {item['location']}", "message": item["message"]} for item in exc.errors)
    if errors:
        raise ImportValidationError(errors)
    forms = sum(len(item.forms) for item in previews)
    questions = sum(item.question_count for item in previews)
    options = sum(item.option_count for item in previews)
    for location, count, limit, label in (
        ("batch.forms", forms, MAX_BATCH_FORMS, "فرم"),
        ("batch.questions", questions, MAX_BATCH_QUESTIONS, "سؤال"),
        ("batch.options", options, MAX_BATCH_OPTIONS, "گزینه"),
    ):
        if count > limit:
            errors.append({"location": location, "message": f"حداکثر {limit} {label} در هر نوبت مجاز است."})
    if errors:
        raise ImportValidationError(errors)
    return previews


def _object_without_duplicate_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError(f"کلید تکراری JSON: {key}")
        result[key] = value
    return result


def _depth(value: Any) -> int:
    maximum = 0
    pending = [(value, 0)]
    while pending:
        current, current_level = pending.pop()
        maximum = max(maximum, current_level)
        if isinstance(current, dict):
            pending.extend((child, current_level + 1) for child in current.values())
        elif isinstance(current, list):
            pending.extend((child, current_level + 1) for child in current)
    return maximum


def _text(value, location, errors, *, required=False, limit=MAX_TEXT_LENGTH):
    if value is None and not required:
        return ""
    if not isinstance(value, str) or (required and not value.strip()) or len(value) > limit:
        state = "متن غیرخالی" if required else "متن"
        errors.append({"location": location, "message": f"این فیلد باید {state} و حداکثر {limit:,} نویسه باشد."})
        return ""
    return value


def _identifier(value, location, errors, *, media=False):
    pattern = MEDIA_CODE if media else SOURCE_ID
    maximum = 100 if media else 200
    if not isinstance(value, str) or len(value) > maximum or not pattern.fullmatch(value):
        errors.append({"location": location, "message": "شناسه باید پایدار و فقط شامل حروف/اعداد لاتین و نشانه‌های مجاز باشد."})
        return ""
    return value


def _position(value, location, errors):
    if type(value) is not int or value < 0 or value > 1_000_000:
        errors.append({"location": location, "message": "جایگاه باید عدد صحیح نامنفی باشد."})
        return 0
    return value


def _media(value, location, errors):
    if value is None:
        return None
    return _identifier(value, location, errors, media=True)


def _legacy_source(data, errors):
    if set(data) != {"forms"}:
        errors.append({"location": "root", "message": "در قالب legacy فقط کلید forms پشتیبانی می‌شود."})
    forms = data.get("forms")
    if not isinstance(forms, list) or not forms:
        errors.append({"location": "forms", "message": "forms باید فهرست غیرخالی باشد."})
        return [], 0, 0
    if len(forms) > MAX_FORMS:
        errors.append({"location": "forms", "message": f"حداکثر {MAX_FORMS} فرم در هر فایل مجاز است."})
    normalized, question_total, option_total = [], 0, 0
    for fi, form in enumerate(forms):
        fp = f"forms[{fi}]"
        if not isinstance(form, dict):
            errors.append({"location": fp, "message": "فرم باید شیء باشد."})
            continue
        if set(form) != {"title", "questions"}:
            errors.append({"location": fp, "message": "در قالب legacy فقط title و questions پشتیبانی می‌شوند."})
        title = _text(form.get("title"), f"{fp}.title", errors, required=True)
        questions = form.get("questions")
        if not isinstance(questions, list) or not questions:
            errors.append({"location": f"{fp}.questions", "message": "فهرست سؤال‌ها باید غیرخالی باشد."})
            continue
        if len(questions) > MAX_QUESTIONS_PER_FORM:
            errors.append({"location": f"{fp}.questions", "message": f"حداکثر {MAX_QUESTIONS_PER_FORM} سؤال برای هر فرم مجاز است."})
        normalized_questions, type_counts, form_options = [], {"single_choice": 0, "multiple_choice": 0}, 0
        for qi, question in enumerate(questions):
            qp = f"{fp}.questions[{qi}]"
            if not isinstance(question, dict):
                errors.append({"location": qp, "message": "سؤال باید شیء باشد."})
                continue
            if set(question) != {"question", "multi", "options"}:
                errors.append({"location": qp, "message": "در قالب legacy فقط question و multi و options پشتیبانی می‌شوند."})
            prompt = _text(question.get("question"), f"{qp}.question", errors, required=True)
            multi = question.get("multi")
            if type(multi) is not bool:
                errors.append({"location": f"{qp}.multi", "message": "multi باید مقدار منطقی واقعی باشد."})
                multi = False
            kind = Question.Type.MULTIPLE if multi else Question.Type.SINGLE
            type_counts["multiple_choice" if multi else "single_choice"] += 1
            options = question.get("options")
            if not isinstance(options, list) or not options:
                errors.append({"location": f"{qp}.options", "message": "گزینه‌ها باید فهرست غیرخالی باشند."})
                options = []
            if len(options) > MAX_OPTIONS_PER_QUESTION:
                errors.append({"location": f"{qp}.options", "message": f"حداکثر {MAX_OPTIONS_PER_QUESTION} گزینه برای هر سؤال مجاز است."})
            normalized_options = []
            for oi, option in enumerate(options):
                label = _text(option, f"{qp}.options[{oi}]", errors, required=True)
                normalized_options.append({"source_id": "", "source_position": oi, "order": oi, "label": label, "media": None, "image_alt": ""})
            form_options += len(options)
            normalized_questions.append({
                "source_id": "", "source_position": qi, "order": qi, "type": kind,
                "text": prompt, "instructions": "", "media": None, "image_alt": "", "required": False,
                "selection_min": None, "selection_max": 1 if not multi else None,
                "options": normalized_options,
            })
        question_total += len(questions)
        option_total += form_options
        normalized.append({"index": fi, "code": "", "title": title, "english_title": "", "category_code": "",
            "short_description": "", "description": "", "target_population": "", "duration_minutes": None,
            "instructions": "", "featured": False, "display_order": 0, "question_count": len(questions),
            "option_count": form_options, "question_types": type_counts, "questions": normalized_questions})
    return normalized, question_total, option_total


def _versioned_source(data, errors):
    if set(data) != {"schemaVersion", "forms"} or type(data.get("schemaVersion")) is not int or data.get("schemaVersion") != 2:
        errors.append({"location": "schemaVersion", "message": "قالب نسخه‌دار باید schemaVersion برابر ۲ داشته باشد و فقط schemaVersion و forms در ریشه داشته باشد."})
    forms = data.get("forms")
    if not isinstance(forms, list) or not forms:
        errors.append({"location": "forms", "message": "forms باید فهرست غیرخالی باشد."})
        return [], 0, 0
    if len(forms) > MAX_FORMS:
        errors.append({"location": "forms", "message": f"حداکثر {MAX_FORMS} فرم در هر فایل مجاز است."})
    normalized, question_total, option_total = [], 0, 0
    form_codes = set()
    allowed_form = {"code", "title", "englishTitle", "category", "shortDescription", "description", "targetPopulation", "durationMinutes", "instructions", "featured", "displayOrder", "questions"}
    for fi, form in enumerate(forms):
        fp = f"forms[{fi}]"
        if not isinstance(form, dict):
            errors.append({"location": fp, "message": "فرم باید شیء باشد."})
            continue
        if set(form) - allowed_form:
            errors.append({"location": fp, "message": "فرم دارای کلیدهای پشتیبانی‌نشده است."})
        code = _identifier(form.get("code"), f"{fp}.code", errors, media=True)
        if code in form_codes:
            errors.append({"location": f"{fp}.code", "message": "شناسهٔ فرم در همین فایل تکراری است."})
        form_codes.add(code)
        title = _text(form.get("title"), f"{fp}.title", errors, required=True, limit=300)
        english = _text(form.get("englishTitle", ""), f"{fp}.englishTitle", errors, limit=300)
        category = form.get("category", "")
        if category and (not isinstance(category, str) or not MEDIA_CODE.fullmatch(category)):
            errors.append({"location": f"{fp}.category", "message": "دسته باید شناسهٔ پایدار لاتین باشد."})
            category = ""
        short = _text(form.get("shortDescription", ""), f"{fp}.shortDescription", errors, limit=500)
        description = _text(form.get("description", ""), f"{fp}.description", errors)
        target = _text(form.get("targetPopulation", ""), f"{fp}.targetPopulation", errors, limit=300)
        instructions = _text(form.get("instructions", ""), f"{fp}.instructions", errors)
        duration = form.get("durationMinutes")
        if duration is not None and (type(duration) is not int or not 1 <= duration <= 1440):
            errors.append({"location": f"{fp}.durationMinutes", "message": "زمان تقریبی باید عدد صحیح بین ۱ تا ۱۴۴۰ دقیقه یا null باشد."})
            duration = None
        featured = form.get("featured", False)
        if type(featured) is not bool:
            errors.append({"location": f"{fp}.featured", "message": "featured باید مقدار منطقی باشد."})
            featured = False
        display_order = form.get("displayOrder", 0)
        display_order = _position(display_order, f"{fp}.displayOrder", errors)
        raw_questions = form.get("questions")
        if not isinstance(raw_questions, list) or not raw_questions:
            errors.append({"location": f"{fp}.questions", "message": "فهرست سؤال‌ها باید غیرخالی باشد."})
            raw_questions = []
        if len(raw_questions) > MAX_QUESTIONS_PER_FORM:
            errors.append({"location": f"{fp}.questions", "message": f"حداکثر {MAX_QUESTIONS_PER_FORM} سؤال برای هر فرم مجاز است."})
        questions, question_ids, question_positions, question_orders, type_counts, form_options = [], set(), set(), set(), {}, 0
        question_allowed = {"id", "position", "order", "type", "text", "instructions", "required", "selection", "media", "imageAlt", "options"}
        option_allowed = {"id", "position", "order", "text", "media", "imageAlt"}
        for qi, raw_question in enumerate(raw_questions):
            qp = f"{fp}.questions[{qi}]"
            if not isinstance(raw_question, dict):
                errors.append({"location": qp, "message": "سؤال باید شیء باشد."})
                continue
            if set(raw_question) - question_allowed:
                errors.append({"location": qp, "message": "سؤال دارای کلیدهای پشتیبانی‌نشده است."})
            qid = _identifier(raw_question.get("id"), f"{qp}.id", errors)
            qpos = _position(raw_question.get("position"), f"{qp}.position", errors)
            order = _position(raw_question.get("order", qpos), f"{qp}.order", errors)
            if qid in question_ids or qpos in question_positions or order in question_orders:
                errors.append({"location": qp, "message": "شناسه و جایگاه مبدأ سؤال باید یکتا باشند."})
            question_ids.add(qid); question_positions.add(qpos); question_orders.add(order)
            raw_type = raw_question.get("type")
            if raw_type not in V2_QUESTION_TYPES:
                errors.append({"location": f"{qp}.type", "message": "نوع سؤال پشتیبانی نمی‌شود."})
                raw_type = "single_choice_text"
            question_type = V2_QUESTION_TYPES[raw_type]
            type_counts[raw_type] = type_counts.get(raw_type, 0) + 1
            text = _text(raw_question.get("text", ""), f"{qp}.text", errors, required=raw_type != "single_choice_image")
            instructions_q = _text(raw_question.get("instructions", ""), f"{qp}.instructions", errors)
            required = raw_question.get("required")
            if type(required) is not bool:
                errors.append({"location": f"{qp}.required", "message": "required باید مقدار منطقی واقعی باشد."})
                required = False
            media = _media(raw_question.get("media"), f"{qp}.media", errors)
            image_alt = _text(raw_question.get("imageAlt", ""), f"{qp}.imageAlt", errors, limit=300)
            if raw_type == "single_choice_image" and not media:
                errors.append({"location": f"{qp}.media", "message": "سؤال تصویری تک‌گزینه‌ای باید به رسانهٔ محرمانهٔ بارگذاری‌شده ارجاع دهد."})
            if media and not image_alt:
                image_alt = ""  # Import uses the owner-approved asset alt text.
            raw_options = raw_question.get("options")
            if not isinstance(raw_options, list) or not raw_options:
                errors.append({"location": f"{qp}.options", "message": "گزینه‌ها باید فهرست غیرخالی باشند."})
                raw_options = []
            if len(raw_options) > MAX_OPTIONS_PER_QUESTION:
                errors.append({"location": f"{qp}.options", "message": f"حداکثر {MAX_OPTIONS_PER_QUESTION} گزینه برای هر سؤال مجاز است."})
            options, option_ids, option_positions, option_orders = [], set(), set(), set()
            for oi, raw_option in enumerate(raw_options):
                op = f"{qp}.options[{oi}]"
                if not isinstance(raw_option, dict):
                    errors.append({"location": op, "message": "گزینه باید شیء باشد."})
                    continue
                if set(raw_option) - option_allowed:
                    errors.append({"location": op, "message": "گزینه دارای کلیدهای پشتیبانی‌نشده است."})
                oid = _identifier(raw_option.get("id"), f"{op}.id", errors)
                opos = _position(raw_option.get("position"), f"{op}.position", errors)
                oorder = _position(raw_option.get("order", opos), f"{op}.order", errors)
                if oid in option_ids or opos in option_positions or oorder in option_orders:
                    errors.append({"location": op, "message": "شناسه و جایگاه مبدأ گزینه باید یکتا باشند."})
                option_ids.add(oid); option_positions.add(opos); option_orders.add(oorder)
                label = _text(raw_option.get("text", ""), f"{op}.text", errors, required=raw_type != "single_choice_image")
                option_media = _media(raw_option.get("media"), f"{op}.media", errors)
                option_alt = _text(raw_option.get("imageAlt", ""), f"{op}.imageAlt", errors, limit=300)
                if raw_type == "single_choice_image" and not option_media:
                    errors.append({"location": f"{op}.media", "message": "هر گزینهٔ تصویری باید به رسانهٔ محرمانهٔ بارگذاری‌شده ارجاع دهد."})
                options.append({"source_id": oid, "source_position": opos, "order": oorder, "label": label,
                    "media": option_media, "image_alt": option_alt})
            selection = raw_question.get("selection")
            if not isinstance(selection, dict) or set(selection) != {"min", "max"}:
                errors.append({"location": f"{qp}.selection", "message": "selection باید دقیقاً min و max داشته باشد."})
                minimum, maximum = 0, 1
            else:
                minimum, maximum = selection.get("min"), selection.get("max")
                if type(minimum) is not int or type(maximum) is not int or minimum < 0 or maximum < 1 or minimum > maximum or maximum > len(options):
                    errors.append({"location": f"{qp}.selection", "message": "حدود انتخاب باید اعداد صحیح سازگار با شمار گزینه‌ها باشند."})
                    minimum, maximum = 0, min(1, len(options))
                if required and minimum < 1:
                    errors.append({"location": f"{qp}.selection.min", "message": "سؤال اجباری باید حداقل یک انتخاب داشته باشد."})
                if not required and minimum != 0:
                    errors.append({"location": f"{qp}.selection.min", "message": "برای سؤال اختیاری، حداقل انتخاب باید صفر باشد."})
                if raw_type in {"single_choice_text", "single_choice_image"} and maximum != 1:
                    errors.append({"location": f"{qp}.selection.max", "message": "سؤال تک‌گزینه‌ای باید حداکثر انتخاب برابر یک داشته باشد."})
            questions.append({"source_id": qid, "source_position": qpos, "order": order, "type": question_type,
                "text": text, "instructions": instructions_q, "media": media, "image_alt": image_alt,
                "required": required, "selection_min": minimum, "selection_max": maximum, "options": options})
            form_options += len(options)
        question_total += len(raw_questions); option_total += form_options
        normalized.append({"index": fi, "code": code, "title": title, "english_title": english, "category_code": category,
            "short_description": short, "description": description, "target_population": target,
            "duration_minutes": duration, "instructions": instructions, "featured": featured,
            "display_order": display_order, "question_count": len(raw_questions), "option_count": form_options,
            "question_types": type_counts, "questions": questions})
    return normalized, question_total, option_total


def validate_source(source: bytes | str) -> ImportPreview:
    raw = source.encode("utf-8") if isinstance(source, str) else source
    if len(raw) > MAX_FILE_BYTES:
        raise ImportValidationError([{"location": "file", "message": "حجم فایل از ۵ مگابایت بیشتر است."}])
    try:
        text = raw.decode("utf-8", errors="strict")
    except UnicodeDecodeError as exc:
        raise ImportValidationError([{"location": "file.encoding", "message": f"فایل باید UTF-8 باشد (بایت {exc.start})."}]) from exc
    try:
        data = json.loads(text, object_pairs_hook=_object_without_duplicate_keys)
    except (json.JSONDecodeError, ValueError, RecursionError) as exc:
        raise ImportValidationError([{"location": "file.json", "message": f"JSON قابل‌خواندن نیست: {exc}"}]) from exc
    if _depth(data) > MAX_JSON_DEPTH:
        raise ImportValidationError([{"location": "file", "message": "ساختار JSON بیش از حد تو در تو است."}])
    if not isinstance(data, dict):
        raise ImportValidationError([{"location": "root", "message": "ریشهٔ JSON باید یک شیء باشد."}])
    errors: list[dict[str, str]] = []
    version = data.get("schemaVersion", 1)
    if version == 2:
        forms, questions, options = _versioned_source(data, errors)
        warnings = ["این فایل ساختار نسخهٔ ۲ دارد؛ سؤال‌ها و گزینه‌ها فقط از رسانه‌های محرمانهٔ بارگذاری‌شده در Admin استفاده می‌کنند. ورود همچنان draft و غیرقابل‌اجرا است."]
    else:
        forms, questions, options = _legacy_source(data, errors)
        warnings = ["قالب legacy اطلاعات زمان، دستورالعمل، شناسه و قواعد انتخاب ندارد؛ مقادیر موجود در پنل برای هر آزمون قابل تنظیم هستند و فرم draft می‌ماند."]
    if errors:
        raise ImportValidationError(errors)
    return ImportPreview(hashlib.sha256(raw).hexdigest(), forms, warnings, questions, options, int(version) if type(version) is int else 1)


def _resolve_media(code, assets, location):
    if not code:
        return None, ""
    asset = assets.get(code)
    if not asset:
        raise ImportMappingError(f"{location}: رسانهٔ محرمانهٔ «{code}» در بانک رسانه‌های بارگذاری‌شدهٔ Admin پیدا نشد.")
    return asset.image, asset.alt


def _normalized_metadata(form, provided):
    result = {
        "title": form["title"], "english_title": form.get("english_title", ""),
        "short_description": form.get("short_description", ""), "description": form.get("description", ""),
        "target_population": form.get("target_population", ""),
        "estimated_duration_minutes": form.get("duration_minutes"), "instructions": form.get("instructions", ""),
        "featured": form.get("featured", False), "display_order": form.get("display_order", 0),
    }
    result.update({k: v for k, v in (provided or {}).items() if k in ASSESSMENT_METADATA_FIELDS})
    return result


def import_source(
    source: bytes | str,
    *,
    filename: str,
    codes: list[str] | None = None,
    category: AssessmentCategory | None = None,
    actor=None,
    new_version: bool = False,
    form_mappings: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """Import forms as non-executable drafts; form_mappings supports per-form Admin metadata."""
    raw = source.encode("utf-8") if isinstance(source, str) else source
    preview = validate_source(raw)
    if form_mappings is not None:
        if len(form_mappings) != len(preview.forms):
            raise ImportMappingError("برای هر فرم باید یک تنظیم مستقل ارسال شود.")
        mappings = [dict(item) for item in form_mappings]
    else:
        if codes is None:
            codes = [item["code"] for item in preview.forms]
        if len(codes) != len(preview.forms) or any(not isinstance(code, str) or not code.strip() for code in codes):
            raise ImportMappingError("برای هر فرم باید یک شناسهٔ پایدار و صریح ارائه شود.")
        mappings = [{"code": code.strip(), "category": category, "mode": "new_version" if new_version else "create"} for code in codes]
    if len({item.get("code") for item in mappings}) != len(mappings):
        raise ImportMappingError("شناسه‌های فرم‌ها باید یکتا باشند.")
    data = json.loads(raw.decode("utf-8"), object_pairs_hook=_object_without_duplicate_keys)
    imported, report_forms = [], []
    try:
        with transaction.atomic():
            if ImportRecord.objects.select_for_update().filter(sha256=preview.sha256).exists():
                raise DuplicateImport(ImportRecord.objects.select_related("assessment", "version").get(sha256=preview.sha256))
            all_media = {code for form in preview.forms for question in form["questions"]
                         for code in [question.get("media"), *(option.get("media") for option in question["options"])] if code}
            assets = {asset.code: asset for asset in AssessmentMediaAsset.objects.filter(code__in=all_media)}
            missing_media = all_media - set(assets)
            if missing_media:
                raise ImportMappingError("رسانهٔ محرمانهٔ بارگذاری‌نشده یا غیرمجاز: " + ", ".join(sorted(missing_media)))
            for idx, (form, mapping) in enumerate(zip(preview.forms, mappings, strict=True)):
                code = (mapping.get("code") or form.get("code") or "").strip()
                if not MEDIA_CODE.fullmatch(code):
                    raise ImportMappingError(f"فرم {idx + 1}: شناسه باید slug پایدار لاتین باشد.")
                mapped_category = mapping.get("category")
                if isinstance(mapped_category, str):
                    mapped_category = AssessmentCategory.objects.filter(code=mapped_category).first()
                if mapped_category is None and form.get("category_code"):
                    mapped_category = AssessmentCategory.objects.filter(code=form["category_code"]).first()
                    if mapped_category is None:
                        raise ImportMappingError(f"فرم {code}: دستهٔ «{form['category_code']}» در Admin وجود ندارد.")
                mode = mapping.get("mode", "create")
                if mode not in {"create", "new_version"}:
                    raise ImportMappingError(f"فرم {code}: نوع ورود معتبر نیست.")
                supplied_metadata = mapping.get("metadata")
                metadata = _normalized_metadata(form, supplied_metadata)
                assessment = Assessment.objects.select_for_update().filter(code=code).first()
                if assessment is None:
                    if mode == "new_version":
                        raise ImportMappingError(f"شناسهٔ {code} برای ساخت نسخهٔ تازه موجود نیست.")
                    if mapped_category is None:
                        raise ImportMappingError(f"فرم {code}: برای آزمون جدید باید دسته انتخاب کنید.")
                    assessment = Assessment(code=code, category=mapped_category, **metadata)
                    assessment.full_clean()
                    assessment.save()
                    version_number = 1
                else:
                    if mode != "new_version":
                        raise ImportMappingError(f"شناسهٔ {code} از قبل وجود دارد؛ گزینهٔ «نسخهٔ جدید» را برای همین فرم انتخاب کنید.")
                    latest = assessment.versions.select_for_update().order_by("-number").first()
                    version_number = (latest.number if latest else 0) + 1
                    if supplied_metadata is not None:
                        for field, value in metadata.items():
                            setattr(assessment, field, value)
                        if mapped_category is not None:
                            assessment.category = mapped_category
                        assessment.full_clean()
                        assessment.save()

                version = AssessmentVersion.objects.create(assessment=assessment, number=version_number,
                    status=AssessmentVersion.Status.DRAFT, source_sha256=preview.sha256,
                    source_filename=filename[:255], created_by=actor if getattr(actor, "is_authenticated", False) else None,
                    instructions=(metadata.get("instructions", "") if supplied_metadata is not None or not assessment.instructions
                                  else assessment.instructions))
                option_count = 0
                for q in form["questions"]:
                    qimage, qalt = _resolve_media(q.get("media"), assets, f"{code} سؤال {q['source_position']}")
                    question = Question(version=version, source_id=q.get("source_id") or f"{code}:q:{q['source_position'] + 1}",
                        source_position=q["source_position"], order=q["order"], type=q["type"], text=q["text"],
                        instructions=q["instructions"], image=qimage or "", image_alt=q.get("image_alt") or qalt,
                        required=q["required"], selection_min=q["selection_min"], selection_max=q["selection_max"])
                    question.full_clean(); question.save()
                    for option in q["options"]:
                        oimage, oalt = _resolve_media(option.get("media"), assets, f"{code} سؤال {q['source_position']} گزینه {option['source_position']}")
                        answer = QuestionOption(question=question,
                            source_id=option.get("source_id") or f"{code}:q:{q['source_position'] + 1}:o:{option['source_position'] + 1}",
                            source_position=option["source_position"], order=option["order"], label=option["label"],
                            image=oimage or "", image_alt=option.get("image_alt") or oalt)
                        answer.full_clean(); answer.save()
                        option_count += 1
                imported.append((assessment, version))
                report_forms.append({"index": idx, "code": code, "assessment_id": assessment.pk,
                    "version_id": str(version.pk), "version_number": version.number, "status": version.status,
                    "questions": len(form["questions"]), "options": option_count})
            primary_assessment, primary_version = imported[0]
            record = ImportRecord.objects.create(sha256=preview.sha256, filename=filename[:255],
                status=ImportRecord.Status.COMPLETED, assessment=primary_assessment, version=primary_version,
                actor=actor if getattr(actor, "is_authenticated", False) else None,
                report={"schemaVersion": preview.schema_version, "forms": report_forms, "warnings": preview.warnings, "draft": True})
    except IntegrityError as exc:
        prior = ImportRecord.objects.select_related("assessment", "version").filter(sha256=preview.sha256).first()
        if prior:
            raise DuplicateImport(prior) from exc
        raise
    except ValidationError as exc:
        raise ImportMappingError(f"اطلاعات آزمون معتبر نیست: {exc}") from exc
    return {"sha256": preview.sha256, "filename": filename, "status": "imported_as_draft", "duplicate": False,
        "forms": report_forms, "question_count": preview.question_count, "option_count": preview.option_count,
        "warnings": preview.warnings, "import_record_id": record.pk}
