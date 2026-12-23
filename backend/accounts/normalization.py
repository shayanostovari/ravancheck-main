import re


_DIGIT_MAP = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")


def normalize_iranian_mobile(value: str) -> str:
    """Return canonical local 09xxxxxxxxx form or raise ValueError."""
    number = value.translate(_DIGIT_MAP).strip()
    number = re.sub(r"[\s()\-]", "", number)
    if number.startswith("+98"):
        number = "0" + number[3:]
    elif number.startswith("0098"):
        number = "0" + number[4:]
    elif number.startswith("98") and len(number) == 12:
        number = "0" + number[2:]
    elif len(number) == 10 and number.startswith("9"):
        number = "0" + number
    if not re.fullmatch(r"09\d{9}", number):
        raise ValueError("شمارهٔ همراه معتبر نیست.")
    return number
