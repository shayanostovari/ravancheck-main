from django.urls import path

from . import views

urlpatterns = [
    path("clinic/overview/", views.clinic_overview, name="clinic-overview"),
    path("clinic/psychologists/", views.clinic_psychologists, name="clinic-psychologists"),
    path("clinic/psychologists/<int:psychologist_id>/", views.clinic_psychologist_detail, name="clinic-psychologist-detail"),
    path("clinic/patients/", views.clinic_patients, name="clinic-patients"),
    path("clinic/patients/<uuid:patient_id>/", views.clinic_patient_detail, name="clinic-patient-detail"),
    path("clinic/assignments/", views.clinic_assignments, name="clinic-assignments"),
    path("clinic/results/", views.clinic_results, name="clinic-results"),
    path("subscriptions/overview/", views.overview, name="subscription-overview"),
    path("subscriptions/plans/", views.plans, name="subscription-plans"),
    path("subscriptions/quotes/<slug:plan_id>/", views.quote, name="subscription-quote"),
    path("subscriptions/discounts/apply/", views.apply_discount, name="subscription-discount-apply"),
    path("subscriptions/payments/session/", views.payment_session, name="payment-session"),
    path("subscriptions/payments/development/<str:reference>/complete/", views.development_payment_complete, name="development-payment-complete"),
    path("subscriptions/payments/results/<str:reference>/", views.payment_result, name="payment-result"),
    path("transactions/", views.transactions, name="transaction-list"),
    path("transactions/<uuid:transaction_id>/", views.transaction_detail, name="transaction-detail"),
]
