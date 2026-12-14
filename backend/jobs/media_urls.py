from django.urls import path

from . import media

urlpatterns = [
    path("api/applications/<int:pk>/revoke/", media.revoke),
    path("api/applications/<int:pk>/introduction/", media.share_introduction),
    path("api/assets/<uuid:pk>/extract/", media.extract),
    path("api/assets/slideshow/", media.slideshow),
    path("api/moderation/media/<uuid:pk>/<str:name>", media.moderation_clip),
]
