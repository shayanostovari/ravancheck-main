import json
from pathlib import Path

from django.core.management.base import BaseCommand, CommandError
from django.db import transaction

from assessments.importer import (
    MAX_BATCH_BYTES,
    MAX_BATCH_FILES,
    MAX_FILE_BYTES,
    DuplicateImport,
    ImportMappingError,
    ImportValidationError,
    import_source,
    validate_batch,
)
from assessments.models import AssessmentCategory


class Command(BaseCommand):
    help = "اعتبارسنجی یا ورود فایل‌های آزمون JSON به‌صورت پیش‌نویس"

    def add_arguments(self, parser):
        parser.add_argument("files", nargs="+", type=Path, help="یک یا چند فایل JSON")
        parser.add_argument("--dry-run", action="store_true", help="فقط اعتبارسنجی؛ بدون تغییر پایگاه داده")
        parser.add_argument("--category", help="کد دستهٔ موجود در Django Admin")
        parser.add_argument("--code", action="append", default=[], help="شناسهٔ پایدار هر فرم به ترتیب فایل‌ها؛ برای هر فرم یک‌بار تکرار شود")
        parser.add_argument("--new-version", action="store_true", help="ورود به‌عنوان نسخهٔ تازه برای شناسه‌های موجود")

    def handle(self, *args, **options):
        files = options["files"]
        previews = []
        if len(files) > MAX_BATCH_FILES:
            raise CommandError(f"حداکثر {MAX_BATCH_FILES} فایل در هر نوبت مجاز است.")
        raw_files = []
        total_bytes = 0
        for path in files:
            try:
                size = path.stat().st_size
            except OSError as exc:
                raise CommandError(f"{path.name}: فایل خوانده نشد: {exc}") from exc
            if size > MAX_FILE_BYTES:
                raise CommandError(f"{path.name}: حجم فایل از ۵ مگابایت بیشتر است.")
            total_bytes += size
            if total_bytes > MAX_BATCH_BYTES:
                raise CommandError("حجم مجموع فایل‌های این نوبت از ۲۵ مگابایت بیشتر است.")
            try:
                with path.open("rb") as source:
                    raw = source.read(MAX_FILE_BYTES + 1)
            except OSError as exc:
                raise CommandError(f"{path.name}: فایل خوانده نشد: {exc}") from exc
            if len(raw) > MAX_FILE_BYTES:
                raise CommandError(f"{path.name}: حجم فایل از ۵ مگابایت بیشتر است.")
            raw_files.append((path, raw))

        try:
            batch_previews = validate_batch([(path.name, raw) for path, raw in raw_files])
        except ImportValidationError as exc:
            for item in exc.errors:
                self.stderr.write(self.style.ERROR(f"{item['location']}: {item['message']}"))
            raise CommandError("فایل‌ها یا سقف منابع این batch معتبر نیست؛ هیچ داده‌ای وارد نشد.") from exc

        for (path, raw), preview in zip(raw_files, batch_previews, strict=True):
            self.stdout.write(self.style.SUCCESS(
                f"{path.name}: معتبر · فرم={len(preview.forms)} · سؤال={preview.question_count} · گزینه={preview.option_count} · sha256={preview.sha256}"
            ))
            for form in preview.forms:
                self.stdout.write(f"  فرم {form['index'] + 1}: {form['title']} · سؤال={form['question_count']} · گزینه={form['option_count']} · نوع={form['question_types']}")
            previews.append((path, raw, preview))

        if options["dry_run"]:
            self.stdout.write(self.style.WARNING("حالت بررسی: هیچ تغییری در پایگاه داده انجام نشد."))
            return
        if not previews:
            raise CommandError("هیچ فایل معتبری برای ورود وجود ندارد.")
        if not options["category"]:
            raise CommandError("برای ورود واقعی، --category را مشخص کنید.")
        try:
            category = AssessmentCategory.objects.get(code=options["category"])
        except AssessmentCategory.DoesNotExist as exc:
            raise CommandError("کد دسته پیدا نشد؛ ابتدا آن را در Django Admin بسازید.") from exc
        required_codes = sum(len(preview.forms) for _, _, preview in previews)
        if len(options["code"]) != required_codes:
            raise CommandError(f"برای {required_codes} فرم باید دقیقاً {required_codes} گزینهٔ --code تعیین کنید.")

        cursor = 0
        totals = {"files": 0, "forms": 0, "questions": 0, "options": 0, "duplicates": 0}
        imported_results = []
        duplicate_files = []
        with transaction.atomic():
            for path, raw, preview in previews:
                codes = options["code"][cursor:cursor + len(preview.forms)]
                cursor += len(preview.forms)
                try:
                    result = import_source(
                        raw,
                        filename=path.name,
                        codes=codes,
                        category=category,
                        new_version=options["new_version"],
                    )
                except DuplicateImport:
                    totals["duplicates"] += 1
                    duplicate_files.append(path.name)
                    continue
                except (ImportMappingError, ImportValidationError) as exc:
                    raise CommandError(f"{path.name}: ورود انجام نشد: {exc}") from exc
                totals["files"] += 1
                totals["forms"] += len(result["forms"])
                totals["questions"] += result["question_count"]
                totals["options"] += result["option_count"]
                imported_results.append(result)
        for filename in duplicate_files:
            self.stdout.write(self.style.WARNING(f"{filename}: تکراری؛ بدون تغییر"))
        for result in imported_results:
            self.stdout.write(json.dumps(result, ensure_ascii=False))
        self.stdout.write(self.style.SUCCESS(
            f"گزارش: فایل‌های واردشده={totals['files']}، فرم‌ها={totals['forms']}، سؤال‌ها={totals['questions']}، گزینه‌ها={totals['options']}، تکراری‌ها={totals['duplicates']}؛ همهٔ موارد تازه پیش‌نویس هستند."
        ))
