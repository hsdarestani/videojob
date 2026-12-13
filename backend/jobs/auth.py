from hashlib import sha256
from datetime import timedelta
from django.utils.timezone import now
from rest_framework.authentication import BaseAuthentication, get_authorization_header
from rest_framework.exceptions import AuthenticationFailed
from drf_spectacular.extensions import OpenApiAuthenticationExtension
from .models import Device


def digest(value):
    return sha256(value).hexdigest()


class DeviceAuth(BaseAuthentication):
    def authenticate(self, request):
        h = get_authorization_header(request).split()
        if not h:
            return
        if len(h) != 2 or h[0] != b"Bearer":
            raise AuthenticationFailed()
        d = (
            Device.objects.select_related("user")
            .filter(
                digest=digest(h[1]),
                created__gt=now() - timedelta(days=1),
                user__is_active=True,
            )
            .first()
        )
        if not d:
            raise AuthenticationFailed()
        return d.user, d


class DeviceScheme(OpenApiAuthenticationExtension):
    target_class = DeviceAuth
    name = "device"

    def get_security_definition(self, auto_schema):
        return {"type": "http", "scheme": "bearer"}
