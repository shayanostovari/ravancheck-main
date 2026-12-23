from __future__ import annotations

import warnings
from dataclasses import dataclass
from io import BytesIO

from PIL import Image, UnidentifiedImageError
from django.db.models.fields.files import FieldFile

MAX_ASSESSMENT_IMAGE_BYTES = 5 * 1024 * 1024
MAX_ASSESSMENT_IMAGE_PIXELS = 40_000_000
SUPPORTED_IMAGE_FORMATS = {
    "PNG": ("image/png", {"png"}),
    "JPEG": ("image/jpeg", {"jpg", "jpeg"}),
    "WEBP": ("image/webp", {"webp"}),
}


@dataclass(frozen=True)
class ImageDetails:
    content_type: str
    extension: str
    width: int
    height: int


def inspect_assessment_image(upload) -> ImageDetails:
    """Verify bounded raster image bytes without trusting the client MIME header."""
    if upload.size <= 0 or upload.size > MAX_ASSESSMENT_IMAGE_BYTES:
        raise ValueError("حجم تصویر باید بیشتر از صفر و حداکثر ۵ مگابایت باشد.")

    close_after_inspection = isinstance(upload, FieldFile) and upload._file is None
    if close_after_inspection:
        upload.open("rb")
    position = upload.tell()
    try:
        upload.seek(0)
        raw = upload.read(MAX_ASSESSMENT_IMAGE_BYTES + 1)
        if len(raw) > MAX_ASSESSMENT_IMAGE_BYTES:
            raise ValueError("حجم تصویر باید بیشتر از صفر و حداکثر ۵ مگابایت باشد.")
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            image = Image.open(BytesIO(raw), formats=list(SUPPORTED_IMAGE_FORMATS))
            try:
                image_format = image.format
                dimensions = image.size
                if image_format not in SUPPORTED_IMAGE_FORMATS:
                    raise ValueError("قالب تصویر مجاز نیست.")
                width, height = dimensions
                if width <= 0 or height <= 0 or width * height > MAX_ASSESSMENT_IMAGE_PIXELS:
                    raise ValueError("ابعاد تصویر از حد مجاز بیشتر است.")
                image.verify()
            finally:
                image.close()
        extension = upload.name.rsplit(".", 1)[-1].lower() if "." in upload.name else ""
        content_type, allowed_extensions = SUPPORTED_IMAGE_FORMATS[image_format]
        if extension not in allowed_extensions:
            raise ValueError("پسوند فایل با محتوای واقعی تصویر سازگار نیست.")
        return ImageDetails(content_type, extension, width, height)
    except (UnidentifiedImageError, OSError, Image.DecompressionBombWarning, Image.DecompressionBombError, SyntaxError, EOFError) as exc:
        raise ValueError("محتوای فایل تصویر معتبر یا قابل‌قبول نیست.") from exc
    finally:
        if close_after_inspection:
            upload.close()
        else:
            upload.seek(position)
