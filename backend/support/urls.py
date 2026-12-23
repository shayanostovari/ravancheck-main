from django.urls import path

from . import views

urlpatterns = [
    path("configuration/", views.configuration, name="support-configuration"),
    path("tickets/", views.ticket_list, name="support-ticket-list"),
    path("tickets/create/", views.ticket_create, name="support-ticket-create"),
    path("tickets/<uuid:ticket_id>/", views.ticket_detail, name="support-ticket-detail"),
    path("tickets/<uuid:ticket_id>/messages/", views.ticket_reply, name="support-ticket-reply"),
    path("attachments/<uuid:attachment_id>/", views.attachment_download, name="support-attachment-download"),
]
