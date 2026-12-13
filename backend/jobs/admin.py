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
