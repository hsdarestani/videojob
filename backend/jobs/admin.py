from django.contrib import admin
from .models import Company, Membership, Job, Report, Audit

admin.site.site_header = "VideoJob · Operations"


@admin.register(Company)
class Companies(admin.ModelAdmin):
    list_display = ["name", "approved", "created"]

    def save_model(self, request, obj, form, change):
        super().save_model(request, obj, form, change)
        Audit.objects.create(
            actor=request.user,
            action="company.approved" if obj.approved else "company.pending",
            reference=str(obj.pk),
        )


@admin.register(Job)
class Jobs(admin.ModelAdmin):
    list_display = ["title", "company", "suspended", "expires"]
    fields = ["title", "company", "description", "suspended"]
    readonly_fields = ["title", "company", "description"]


admin.site.register([Membership, Report])

from .models import Ticket


@admin.register(Ticket)
class Support(admin.ModelAdmin):
    list_display = ["subject", "created", "resolved"]
    readonly_fields = ["author", "subject", "body"]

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
