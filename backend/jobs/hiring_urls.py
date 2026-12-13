from django.urls import path
from . import hiring

urlpatterns = [
    path("api/hiring/<int:pk>/", hiring.hiring),
    path("api/hiring/<int:pk>/feedback/", hiring.feedback),
    path("api/hiring/reminders/", hiring.reminders),
    path("api/hiring/signatures/", hiring.signed),
]
