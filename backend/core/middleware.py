class AdminReferrerPolicyMiddleware:
    """Use same-origin referrers for Django Admin's native CSRF-protected forms.

    The site-wide ``no-referrer`` policy makes browsers serialize the Origin of
    native HTML form POSTs as ``null``. Django correctly rejects that opaque
    origin. ``same-origin`` preserves the real Origin for Admin form posts,
    while cross-origin requests still receive no Referer and remain subject to
    Django's normal Origin and CSRF checks.
    """

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        response = self.get_response(request)
        if request.path == "/admin" or request.path.startswith("/admin/"):
            response["Referrer-Policy"] = "same-origin"
        return response
