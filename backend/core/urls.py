from django.urls import path

from . import views

urlpatterns = [path("overview/", views.psychologist_overview, name="psychologist-overview")]
