from django.http import JsonResponse


def api_errors(get_response):
    def middleware(request):
        response = get_response(request)
        if (request.path_info.startswith("/api/") and response.status_code >= 400
                and response.get("Content-Type", "").startswith("text/html")):
            # Keep status and headers (including Allow, Retry-After and cookies).
            response.content = JsonResponse({"detail": "Request failed."}).content
            response["Content-Type"] = "application/json"
            response["Content-Length"] = str(len(response.content))
            response["Cache-Control"] = "private, no-store"
        return response

    return middleware
