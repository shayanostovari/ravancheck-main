from functools import wraps

from django.http import JsonResponse


def api_login_required(view):
    """Return a stable JSON 401 for anonymous callers of function-based API views."""

    @wraps(view)
    def wrapped(request, *args, **kwargs):
        if request.user.is_authenticated:
            return view(request, *args, **kwargs)
        response = JsonResponse({"error": {"kind": "unauthenticated"}}, status=401)
        response["Cache-Control"] = "private, no-store, no-cache, must-revalidate"
        return response

    return wrapped
