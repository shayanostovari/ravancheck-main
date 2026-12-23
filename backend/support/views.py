import re
from datetime import timedelta

from core.decorators import api_login_required
from django.core.cache import cache
from django.db import transaction
from django.db.models import Q
from django.http import FileResponse, JsonResponse
from django.utils import timezone
from django.views.decorators.cache import cache_control
from django.views.decorators.csrf import csrf_protect
from django.views.decorators.http import require_GET, require_POST

from .models import SupportAttachment, SupportCategory, SupportMessage, SupportTicket


MAX_FILE_SIZE = 10 * 1024 * 1024


def _no_store(response):
    response["Cache-Control"] = "private, no-store, no-cache, must-revalidate"
    response["Referrer-Policy"] = "no-referrer"
    return response


def _message_json(message):
    author = message.author
    name = " ".join(part for part in (author.first_name, author.last_name) if part).strip() or ("پشتیبانی روانچک" if author.is_staff else "شما")
    attachments = [{
        "id": str(item.pk), "name": item.original_name, "sizeBytes": item.size_bytes,
        "url": f"/api/v1/support/attachments/{item.pk}/",
    } for item in message.attachments.all()]
    return {"id": str(message.pk), "author": {"name": name, "role": "support" if author.is_staff else "user", "roleLabel": "پشتیبانی" if author.is_staff else "کاربر"},
        "sentAt": message.sent_at.isoformat(), "body": message.body, "attachments": attachments}


def _ticket_summary(ticket):
    labels = dict(SupportTicket.Status.choices)
    return {"id": str(ticket.pk), "reference": ticket.reference, "subject": ticket.subject,
        "categoryId": str(ticket.category_id), "categoryTitle": ticket.category.title,
        "status": ticket.status, "statusLabel": labels.get(ticket.status), "createdAt": ticket.created_at.isoformat(),
        "updatedAt": ticket.updated_at.isoformat(), "lastReplyAt": ticket.last_reply_at.isoformat() if ticket.last_reply_at else None}


def _ticket_detail(ticket):
    return {**_ticket_summary(ticket), "participants": [],
        "messages": [_message_json(message) for message in ticket.messages.select_related("author").prefetch_related("attachments")],
        "capabilities": {"canReply": ticket.status != SupportTicket.Status.CLOSED, "canAttach": ticket.status != SupportTicket.Status.CLOSED,
            "canClose": False, "canReopen": False, "replyRestrictionReason": "درخواست بسته شده است." if ticket.status == SupportTicket.Status.CLOSED else None}}


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def configuration(request):
    categories = [{"id": str(item.pk), "title": item.title, "description": item.description or None,
        "order": item.order, "visible": item.visible, "available": item.available}
        for item in SupportCategory.objects.filter(visible=True).order_by("order", "title")]
    qs = SupportTicket.objects.filter(owner=request.user)
    return _no_store(JsonResponse({
        "categories": categories, "priorities": [],
        "attachments": {"accept": ".pdf,.png,.jpg,.jpeg", "restrictions": ["هر فایل حداکثر ۱۰ مگابایت", "حداکثر ۳ فایل در هر پیام"], "maxSizeBytes": MAX_FILE_SIZE, "maxFiles": 3},
        "capabilities": {"canCreateTicket": bool(categories), "canAttach": True, "createRestrictionReason": None if categories else "دسته پشتیبانی هنوز پیکربندی نشده است."},
        "summary": {"total": qs.count(), "open": qs.filter(status__in=(SupportTicket.Status.OPEN, SupportTicket.Status.AWAITING_SUPPORT)).count(),
            "awaitingSupport": qs.filter(status=SupportTicket.Status.AWAITING_SUPPORT).count(), "closed": qs.filter(status=SupportTicket.Status.CLOSED).count()},
        "content": {"description": None, "privacyNotice": None, "instructions": [], "faqs": [], "contactMethods": [], "workingHours": None, "resources": [], "announcements": []},
    }))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def ticket_list(request):
    qs = SupportTicket.objects.filter(owner=request.user).select_related("category")
    search = request.GET.get("search", "")[:100].strip()
    if search:
        qs = qs.filter(Q(subject__icontains=search) | Q(id__icontains=search))
    status = request.GET.get("status", "all")
    if status != "all" and status in SupportTicket.Status.values:
        qs = qs.filter(status=status)
    category = request.GET.get("category", "")
    if category:
        qs = qs.filter(category_id=category)
    order = {"oldest": "created_at", "updated": "-updated_at"}.get(request.GET.get("sort"), "-created_at")
    qs = qs.order_by(order)
    try:
        page = max(1, int(request.GET.get("page", "1")))
    except ValueError:
        return _no_store(JsonResponse({"detail": "شماره صفحه معتبر نیست."}, status=400))
    total, size = qs.count(), 20
    return _no_store(JsonResponse({"items": [_ticket_summary(t) for t in qs[(page-1)*size:page*size]], "total": total, "page": page, "pageSize": size}))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def ticket_detail(request, ticket_id):
    ticket = SupportTicket.objects.filter(pk=ticket_id, owner=request.user).select_related("category").first()
    if not ticket:
        return _no_store(JsonResponse({"detail": "درخواست پیدا نشد."}, status=404))
    return _no_store(JsonResponse(_ticket_detail(ticket)))


def _attach_files(message, files):
    if len(files) > 3:
        raise ValueError("حداکثر ۳ فایل در هر پیام مجاز است.")
    records = []
    for upload in files:
        if upload.size <= 0 or upload.size > MAX_FILE_SIZE:
            raise ValueError("حجم فایل باید از ۱۰ مگابایت کمتر باشد.")
        head = upload.read(16)
        upload.seek(0)
        if head.startswith(b"%PDF-"):
            content_type = "application/pdf"
        elif head.startswith(b"\x89PNG\r\n\x1a\n"):
            content_type = "image/png"
        elif head.startswith(b"\xff\xd8\xff"):
            content_type = "image/jpeg"
        else:
            raise ValueError("نوع واقعی فایل مجاز نیست.")
        name = re.sub(r"[^\w.\- ]", "_", upload.name.rsplit("/", 1)[-1].rsplit("\\", 1)[-1])[:180] or "attachment"
        records.append(SupportAttachment(message=message, file=upload, original_name=name, content_type=content_type, size_bytes=upload.size))
    SupportAttachment.objects.bulk_create(records)


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True)
def ticket_create(request):
    category_id = request.POST.get("categoryId", "")
    category = SupportCategory.objects.filter(pk=category_id, visible=True, available=True).first() if category_id.isdigit() else None
    subject = request.POST.get("subject", "").strip()
    body = request.POST.get("body", "").strip()
    files = request.FILES.getlist("attachments")
    if not category or not subject or len(subject) > 180 or not body or len(body) > 12000:
        return _no_store(JsonResponse({"error": {"kind": "validation", "fieldErrors": {"subject": "موضوع، دسته و متن پیام لازم است."}}}, status=400))
    key = f"support-create:{request.user.pk}"
    if cache.get(key, 0) >= 5:
        return _no_store(JsonResponse({"detail": "درخواست‌های زیادی ثبت شده است."}, status=429))
    try:
        with transaction.atomic():
            ticket = SupportTicket.objects.create(owner=request.user, category=category, subject=subject, status=SupportTicket.Status.AWAITING_SUPPORT)
            message = SupportMessage.objects.create(ticket=ticket, author=request.user, body=body)
            _attach_files(message, files)
    except ValueError as exc:
        return _no_store(JsonResponse({"error": {"kind": "validation", "fieldErrors": {"attachments": str(exc)}}}, status=400))
    cache.set(key, cache.get(key, 0) + 1, 3600)
    return _no_store(JsonResponse(_ticket_summary(ticket), status=201))


@api_login_required
@csrf_protect
@require_POST
@cache_control(private=True, no_store=True)
def ticket_reply(request, ticket_id):
    ticket = SupportTicket.objects.filter(pk=ticket_id, owner=request.user).select_related("category").first()
    if not ticket:
        return _no_store(JsonResponse({"detail": "درخواست پیدا نشد."}, status=404))
    if ticket.status == SupportTicket.Status.CLOSED:
        return _no_store(JsonResponse({"detail": "به درخواست بسته‌شده نمی‌توان پاسخ داد."}, status=409))
    body = request.POST.get("body", "").strip()
    files = request.FILES.getlist("attachments")
    if not body or len(body) > 12000:
        return _no_store(JsonResponse({"error": {"kind": "validation", "fieldErrors": {"body": "متن پیام را وارد کنید."}}}, status=400))
    try:
        with transaction.atomic():
            message = SupportMessage.objects.create(ticket=ticket, author=request.user, body=body)
            _attach_files(message, files)
            ticket.status = SupportTicket.Status.AWAITING_SUPPORT
            ticket.last_reply_at = timezone.now()
            ticket.save(update_fields=("status", "last_reply_at", "updated_at"))
    except ValueError as exc:
        return _no_store(JsonResponse({"error": {"kind": "validation", "fieldErrors": {"attachments": str(exc)}}}, status=400))
    return _no_store(JsonResponse(_ticket_detail(ticket)))


@api_login_required
@require_GET
@cache_control(private=True, no_store=True, no_cache=True, must_revalidate=True)
def attachment_download(request, attachment_id):
    item = SupportAttachment.objects.select_related("message__ticket").filter(pk=attachment_id, message__ticket__owner=request.user).first()
    if not item and request.user.is_superuser:
        item = SupportAttachment.objects.select_related("message__ticket").filter(pk=attachment_id).first()
    if not item:
        return _no_store(JsonResponse({"detail": "پیوست پیدا نشد."}, status=404))
    response = FileResponse(item.file.open("rb"), as_attachment=True, filename=item.original_name, content_type=item.content_type)
    response["Cache-Control"] = "private, no-store"
    response["Referrer-Policy"] = "no-referrer"
    response["X-Content-Type-Options"] = "nosniff"
    return response
