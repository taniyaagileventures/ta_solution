from rest_framework.views import exception_handler


def api_exception_handler(exc, context):
    """Return every error as {"detail": str, "errors": {field: [msgs]}}.

    The frontend relies on this shape to show form and toast messages.
    """
    response = exception_handler(exc, context)
    if response is None:
        return None

    data = response.data
    if isinstance(data, dict) and set(data.keys()) <= {"detail", "code", "messages"}:
        detail = data.get("detail")
        response.data = {"detail": str(detail) if detail else "Request failed.", "errors": {}}
    elif isinstance(data, dict):
        errors = {k: v if isinstance(v, list) else [str(v)] for k, v in data.items()}
        first = next(iter(errors.values()), ["Invalid request."])
        response.data = {"detail": str(first[0]), "errors": errors}
    elif isinstance(data, list):
        response.data = {"detail": str(data[0]) if data else "Invalid request.", "errors": {}}
    return response
