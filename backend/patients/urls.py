from django.urls import path

from . import views

urlpatterns = [
    path("patients/", views.patients, name="patient-list"),
    path("patients/create/", views.patient_create, name="patient-create"),
    path("patients/<uuid:patient_id>/", views.patient_detail, name="patient-detail"),
    path("patients/<uuid:patient_id>/update/", views.patient_update, name="patient-update"),
    path("patients/<uuid:patient_id>/documents/", views.documents, name="patient-documents"),
    path("patients/<uuid:patient_id>/documents/upload/", views.document_upload, name="patient-document-upload"),
    path("documents/<uuid:document_id>/", views.document_download, name="patient-document-download"),
]
