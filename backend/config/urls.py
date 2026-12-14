from jobs import production, operations, demo_commerce
from jobs import federation
from jobs import provider_login
from jobs import push
from jobs import live_rooms
from jobs import ats_bridge
from jobs import ats_sync
from jobs import ats
from jobs import identity, accounts, community
from jobs import insights
from jobs import recruitment as rec
from django.contrib import admin
from django.urls import path
from drf_spectacular.views import SpectacularAPIView
from jobs import views as v, media
from jobs.sandbox import demo

from jobs import billing
from jobs import media_urls, ai_urls, hiring_urls

urlpatterns = (
    media_urls.urlpatterns
    + ai_urls.urlpatterns
    + hiring_urls.urlpatterns
    + billing.urlpatterns
    + [
        path("api/applications/<int:pk>/review-tools/", ats_bridge.review),
        path("api/companies/<int:pk>/ats/", ats_bridge.connector),
        path("api/companies/<int:pk>/ats-connection/", ats_sync.manage),
        path("api/applications/<int:pk>/ats-consent/", ats_sync.consent),
        path("api/ats/feed/", ats_sync.feed, name="ats_feed"),
        path("api/applications/<int:pk>/collaboration/", ats.collaboration),
        path("api/jobs/<int:pk>/costs/", ats.costs),
        path("api/production/<int:pk>/", production.requests),
        path("api/production/delivery/<int:pk>/<str:name>", production.working_media),
        path("api/privacy/", accounts.privacy),
        path("api/privacy/companies/", accounts.companies_to_block),
        path("api/cvs/", accounts.cvs),
        path("api/team/", accounts.team),
        path("api/network/", community.network),
        path("api/programmes/", community.events),
        path("api/programmes/<int:pk>/", community.room),
        path("api/programmes/<int:pk>/agenda/", community.agenda),
        path("api/programmes/<int:pk>/live/ticket/", live_rooms.ticket),
        path("api/programmes/<int:pk>/live/signals/", live_rooms.signals),
        path("api/companies/<int:pk>/content/", v.content),
        path("api/companies/<int:pk>/", insights.company),
        path("api/companies/<int:pk>/analytics/", insights.analytics),
        path("api/notifications/", insights.notifications),
        path("api/reset/", insights.reset),
        path("api/salary-comparison/", insights.salaries),
        path("api/calendar/", insights.calendar),
        path("api/calendar/subscription/", insights.calendar_subscription),
        path("api/calendar/feed/<str:token>.ics", insights.calendar_subscription_feed, name="calendar_subscription_feed"),
        path("api/hiring/push/", push.enrollment),
        path("api/applications/<int:pk>/export/", insights.application_export),
        path("api/jobs/<int:pk>/candidates/", rec.candidates),
        path("api/jobs/<int:pk>/shifts/", rec.shifts),
        path("api/shifts/mine/", rec.my_shifts),
        path("api/shifts/<int:pk>/reserve/", rec.reserve),
        path("api/shifts/<int:pk>/requests/", rec.shift_requests),
        path("api/requests/", rec.requests),
        path("api/requests/<int:pk>/accept/", rec.accept),
        path("api/companies/<int:pk>/templates/", rec.templates),
        path("api/support/", rec.support),
        path("admin/operations/", admin.site.admin_view(operations.dashboard), name="operations_dashboard"),
        path("admin/", admin.site.urls),
        path("api/schema/", SpectacularAPIView.as_view()),
        path("api/demo/", demo),
        path("api/demo-commerce/", demo_commerce.commerce),
        path("api/demo-identity/", demo_commerce.identity),
        path("api/health/", v.health),
        path("api/csrf/", v.csrf),
        path("api/identity/fixture/", federation.federation),
        path("api/identity/providers/", provider_login.start),
        path("api/identity/providers/finish/", provider_login.finish),
        path("api/identity/providers/unlink/", provider_login.unlink),
        path("api/identity/providers/<str:provider>/callback/", provider_login.callback),
        path("api/identity/options/", identity.options),
        path("api/identity/request/", identity.request_link),
        path("api/identity/complete/", identity.complete),
        path("api/identity/policy/", identity.accept_policy),
        path("api/auth/<str:action>/", v.account),
        path("api/me/", v.me),
        path("api/export/", v.export),
        path("api/companies/", v.companies),
        path("api/companies/<int:pk>/<str:action>/", v.company_action),
        path("api/folders/", v.folders),
        path("api/jobs/", v.jobs),
        path("api/jobs/<int:pk>/apply/", v.apply),
        path("api/jobs/<int:pk>/manage/", v.manage_vacancy),
        path("api/jobs/<int:pk>/<str:action>/", v.interact),
        path("api/applications/", v.applications),
        path("api/applications/<int:pk>/messages/", v.conversation),
        path("api/applications/<int:pk>/<str:action>/", v.transition),
        path("api/assets/", media.assets),
        path("api/assets/<uuid:pk>/approve/", media.approve),
        path("api/assets/<uuid:pk>/appeal/", media.appeal),
        path("api/assets/<uuid:pk>/<str:name>", media.file),
    ]
)

# Next's local development proxy normalizes trailing slashes on rewrites.
urlpatterns += [
    path(str(route.pattern).rstrip("/"), route.callback)
    for route in urlpatterns
    if str(route.pattern).startswith("api/") and str(route.pattern).endswith("/")
]
