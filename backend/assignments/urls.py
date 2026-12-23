from django.urls import path

from . import views

urlpatterns = [
    path("results/", views.result_list, name="result-list"),
    path("results/<uuid:assignment_id>/", views.result_detail, name="result-detail"),
    path("results/<uuid:assignment_id>/answers/", views.result_answers, name="result-answers"),
    path("results/<uuid:assignment_id>/answers/media/question/<uuid:question_id>/", views.result_answer_question_media, name="result-answer-question-media"),
    path("results/<uuid:assignment_id>/answers/media/option/<uuid:question_id>/<uuid:option_id>/", views.result_answer_option_media, name="result-answer-option-media"),
    path("patients/<uuid:patient_id>/results/comparison/", views.result_comparison, name="result-comparison"),
    path("assignments/", views.assignment_list, name="assignment-list"),
    path("assignments/create/", views.assignment_create, name="assignment-create"),
    path("assignments/<uuid:assignment_id>/revoke/", views.assignment_revoke, name="assignment-revoke"),
    path("runner/<str:token>/", views.runner_open, name="runner-open"),
    path("runner/<str:token>/status/", views.runner_status, name="runner-status"),
    path("runner/<str:token>/submit/", views.runner_submit, name="runner-submit"),
    path("runner/media/<str:signed_ref>/", views.runner_media, name="runner-media"),
]
