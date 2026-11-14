import re

from fastapi import Request


def error_fields(request: Request, code: str) -> dict[str, object]:
    fields: dict[str, object] = {"code": code, "method": request.method}
    request_id = request.headers.get("x-request-id", "")
    if re.fullmatch(r"[A-Za-z0-9_-]{1,128}", request_id):
        fields["request_id"] = request_id
    route = request.scope.get("route")
    if route is not None:
        fields["route"] = route.path
    return fields
