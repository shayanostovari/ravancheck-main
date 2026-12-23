from django.contrib import admin
from django.http import JsonResponse
from django.urls import include, path
from django.db import connection
from django.db.utils import DatabaseError

from content.views import public_asset


def health(request):
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except DatabaseError:
        response = JsonResponse({"status": "unavailable", "database": "unavailable"}, status=503)
    else:
        response = JsonResponse({"status": "ok", "database": "ok"})
    response["Cache-Control"] = "no-store"
    return response


urlpatterns = [path("admin/", admin.site.urls), path("api/v1/health/", health, name="health")]
urlpatterns += [path("media/public/<path:asset_path>", public_asset, name="public-asset")]
urlpatterns += [path("api/v1/auth/", include("accounts.urls"))]
urlpatterns += [path("api/v1/", include("content.urls"))]
urlpatterns += [path("api/v1/", include("patients.urls"))]
urlpatterns += [path("api/v1/", include("organizations.urls"))]
urlpatterns += [path("api/v1/dashboard/", include("core.urls"))]
urlpatterns += [path("api/v1/support/", include("support.urls"))]
urlpatterns += [path("api/v1/", include("assignments.urls"))]
