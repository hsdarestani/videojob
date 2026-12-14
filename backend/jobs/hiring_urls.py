from django.urls import path
from . import hiring

from .reminder_delivery import destination
urlpatterns = [
    path("api/hiring/destination/", destination),
    path("api/hiring/<int:pk>/", hiring.hiring),
    path("api/hiring/<int:pk>/feedback/", hiring.feedback),
    path("api/hiring/<int:pk>/templates/", hiring.templates),
    path("api/hiring/<int:pk>/copy/", hiring.agreement_copy),
    path("api/hiring/<int:pk>/agreements/<uuid:reference>.pdf", hiring.agreement_pdf),
    path("api/hiring/reminders/", hiring.reminders),
    path("api/hiring/signatures/", hiring.signed),
]
