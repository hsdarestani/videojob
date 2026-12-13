from django.urls import path

from . import media

urlpatterns = [
    path("api/applications/<int:pk>/revoke/", media.revoke),
    path("api/assets/<uuid:pk>/extract/", media.extract),
]
