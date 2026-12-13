from django.urls import path

from . import ai_views

urlpatterns = [
    path("api/ai/options/", ai_views.options),
    path("api/ai/usage/", ai_views.usage),
    path("api/ai/draft/", ai_views.draft),
    path("api/ai/<uuid:pk>/review/", ai_views.review),
]
