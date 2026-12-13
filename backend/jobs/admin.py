from django.contrib import admin
from .models import Company, Membership, Job, Report, Audit
from .operations import CompanyReviewAdmin, JobReviewAdmin, ReportReviewAdmin, ScopedMembershipAdmin

admin.site.site_header = "VideoJob · Operations"


admin.site.register(Company, CompanyReviewAdmin)
admin.site.register(Job, JobReviewAdmin)
admin.site.register(Report, ReportReviewAdmin)
admin.site.register(Membership, ScopedMembershipAdmin)

from .models import Ticket


@admin.register(Ticket)
class Support(admin.ModelAdmin):
    ordering = ("resolved", "-created")
    search_fields = ["subject"]
    list_per_page = 30
    list_display = ["id", "subject", "created", "resolved"]
    readonly_fields = ["author", "subject", "body"]
    list_filter = ["resolved"]

    def get_queryset(self, request):
        return super().get_queryset(request).filter(author__profile__sandbox=None)

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def save_model(self, request, obj, form, change):
        obj.save(update_fields=["response", "resolved"])
        Audit.objects.create(actor=request.user, action="support.review", reference=str(obj.pk))

from . import community_admin
from . import billing_admin

from django.db import transaction
from .models import IdentityCheck
from .federation import enabled as identity_enabled


@admin.register(IdentityCheck)
class IdentityReview(admin.ModelAdmin):
    list_display = ["profile", "state", "updated"]
    readonly_fields = list_display
    actions = ["verify", "revoke"]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def has_change_permission(self, request, obj=None):
        return identity_enabled() and super().has_change_permission(request, obj)

    @transaction.atomic
    def decide(self, request, queryset, state):
        from .views import require, audit
        require(self.has_change_permission(request) and request.user.is_staff)
        rows = queryset.select_for_update(of=("self",)).filter(
            profile__adult=True, profile__sandbox=None, profile__user__is_active=True,
            profile__role="candidate",
        ).exclude(profile__user=request.user)
        if state == "verified":
            rows = rows.filter(state="pending")
        for check in rows:
            check.state = state
            check.save()
            audit(request.user, "identity." + state, check.pk)

    @admin.action(permissions=["change"], description="Verify pending synthetic identities")
    def verify(self, request, queryset):
        self.decide(request, queryset, "verified")

    @admin.action(permissions=["change"], description="Revoke synthetic badges")
    def revoke(self, request, queryset):
        self.decide(request, queryset, "revoked")
from . import production
