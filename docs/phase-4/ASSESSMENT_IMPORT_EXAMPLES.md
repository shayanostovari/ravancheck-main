# نمونه‌های مصنوعی ورود assessment

هیچ نمونه‌ای در این سند محتوای بیمار یا منبع واقعی نیست. `synthetic-*`ها باید پیش از import تصویری، در Admin به دارایی raster محرمانهٔ مصنوعی وصل شده باشند.

## یک فایل معتبر با هر سه نوع سؤال

```json
{
  "schemaVersion": 2,
  "forms": [{
    "code": "synthetic-v2-form",
    "title": "فرم نمونهٔ ساختگی",
    "englishTitle": "Synthetic V2 Form",
    "category": "general",
    "shortDescription": "توضیح کوتاه ساختگی",
    "description": "توضیح کامل ساختگی",
    "targetPopulation": "گروه مصنوعی",
    "durationMinutes": 12,
    "instructions": "دستورالعمل ساختگی",
    "featured": false,
    "displayOrder": 2,
    "questions": [
      {
        "id": "synthetic-q-text", "position": 10, "order": 0,
        "type": "single_choice_text", "text": "پرسش متنی نمونه؟",
        "required": true, "selection": {"min": 1, "max": 1}, "media": null,
        "options": [
          {"id": "synthetic-a", "position": 0, "order": 0, "text": "گزینهٔ الف", "media": null},
          {"id": "synthetic-b", "position": 1, "order": 1, "text": "گزینهٔ ب", "media": null}
        ]
      },
      {
        "id": "synthetic-q-multi", "position": 20, "order": 1,
        "type": "multiple_selection_text", "text": "پرسش چندانتخابی نمونه؟",
        "required": false, "selection": {"min": 0, "max": 2},
        "options": [
          {"id": "synthetic-multi-a", "position": 0, "order": 0, "text": "انتخاب الف"},
          {"id": "synthetic-multi-b", "position": 1, "order": 1, "text": "انتخاب ب"}
        ]
      },
      {
        "id": "synthetic-q-image", "position": 30, "order": 2,
        "type": "single_choice_image", "text": "",
        "required": true, "selection": {"min": 1, "max": 1},
        "media": "synthetic-question-image", "imageAlt": "تصویر ساختگی سؤال",
        "options": [
          {"id": "synthetic-img-a", "position": 0, "order": 0, "text": "", "media": "synthetic-option-image-a", "imageAlt": "تصویر گزینهٔ الف"},
          {"id": "synthetic-img-b", "position": 1, "order": 1, "text": "", "media": "synthetic-option-image-b", "imageAlt": "تصویر گزینهٔ ب"}
        ]
      }
    ]
  }]
}
```

کدهای `category` و رسانه‌ها باید در محیط مقصد موجود باشند. شناسه‌های `id`، `position` و `order` در هر محدوده یکتا هستند. import فایل تنها نسخهٔ draft می‌سازد.

## شکل‌های حداقلی سه نوع

### متن تک‌گزینه‌ای

```json
{"id":"synthetic-single","position":0,"type":"single_choice_text","text":"پرسش نمونه؟","required":true,"selection":{"min":1,"max":1},"options":[{"id":"synthetic-single-a","position":0,"text":"الف"},{"id":"synthetic-single-b","position":1,"text":"ب"}]}
```

### متن چندانتخابی

```json
{"id":"synthetic-multiple","position":1,"type":"multiple_selection_text","text":"چند مورد نمونه؟","required":false,"selection":{"min":0,"max":2},"options":[{"id":"synthetic-multi-a","position":0,"text":"الف"},{"id":"synthetic-multi-b","position":1,"text":"ب"}]}
```

### تک‌گزینه‌ای تصویری

```json
{"id":"synthetic-image","position":2,"type":"single_choice_image","text":"","required":true,"selection":{"min":1,"max":1},"media":"synthetic-question-image","options":[{"id":"synthetic-image-a","position":0,"text":"","media":"synthetic-option-image-a"},{"id":"synthetic-image-b","position":1,"text":"","media":"synthetic-option-image-b"}]}
```

## قالب legacy

```json
{"forms":[{"title":"فرم نمونهٔ legacy","questions":[{"question":"پرسش ساختگی؟","multi":false,"options":["الف","ب"]}]}]}
```

legacy همچنان پذیرفته می‌شود؛ شناسه و جایگاه پایدار برای سؤال/گزینه به‌صورت داخلی ساخته و metadata از Admin گرفته می‌شود. هیچ یک از ۱۳ فایل اصلی برای ساخت نمونه تغییر یا دوباره import نشده است.
