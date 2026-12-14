"""Permission-scoped human operations. No automated approval or unsafe media release."""
from django import forms
from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from django.contrib.auth.models import User
from django.contrib.sessions.models import Session
from django.core.exceptions import PermissionDenied
from django.db import transaction
from django.template.response import TemplateResponse
from django.utils.timezone import now
from django.utils.html import format_html

from .models import Asset, Audit, Company, Device, Job, Membership, Profile, Report, Ticket
from .events import signal_update


def record(request, action, obj, reason):
    Audit.objects.create(actor=request.user, action=action, reference=str(obj.pk), reason=reason)


class NoCreateDelete(admin.ModelAdmin):
    actions = None
    list_per_page = 30
    show_full_result_count = False
    ordering = ("-pk",)

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class ReasonForm(forms.ModelForm):
    decision_reason = forms.CharField(max_length=1000, required=True, widget=forms.Textarea,
                             help_text="Record the evidence or reason for this human decision. Avoid unnecessary personal data.")


class CompanyForm(ReasonForm):
    class Meta:
        model = Company
        fields = ["approved"]


class CompanyReviewAdmin(NoCreateDelete):
    search_fields = ["name"]
    form = CompanyForm
    list_display = ["id", "name", "approved", "created"]
    list_filter = ["approved", "created"]
    fields = ["name", "description", "locations", "approved", "decision_reason"]
    readonly_fields = ["name", "description", "locations"]

    def get_queryset(self, request):
        return super().get_queryset(request).filter(sandbox=None)

    @transaction.atomic
    def save_model(self, request, obj, form, change):
        current = Company.objects.select_for_update().get(pk=obj.pk, sandbox=None)
        current.approved = obj.approved
        current.save(update_fields=["approved"])
        record(request, "company.approved" if current.approved else "company.suspended", current, form.cleaned_data["decision_reason"])


class JobForm(ReasonForm):
    class Meta:
        model = Job
        fields = ["suspended"]


class JobReviewAdmin(NoCreateDelete):
    search_fields = ["title", "company__name", "city"]
    form = JobForm
    list_display = ["id", "title", "company", "suspended", "expires"]
    list_filter = ["suspended", "country"]
    fields = ["title", "company", "description", "suspended", "decision_reason"]
    readonly_fields = ["title", "company", "description"]

    def get_queryset(self, request):
        return super().get_queryset(request).filter(company__sandbox=None)

    @transaction.atomic
    def save_model(self, request, obj, form, change):
        current = Job.objects.select_for_update().get(pk=obj.pk, company__sandbox=None)
        current.suspended = obj.suspended
        current.save(update_fields=["suspended"])
        record(request, "vacancy.suspended" if current.suspended else "vacancy.restored", current, form.cleaned_data["decision_reason"])


class ReportForm(ReasonForm):
    class Meta:
        model = Report
        fields = ["resolved"]


class ReportReviewAdmin(NoCreateDelete):
    search_fields = ["job__title","job__company__name"]
    form = ReportForm
    list_display = ["id", "job", "created", "resolved"]
    list_filter = ["resolved"]
    fields = ["job", "report_reason", "created", "resolved", "decision_reason"]
    readonly_fields = ["job", "report_reason", "created"]

    @admin.display(description="Reported reason")
    def report_reason(self, obj):
        return obj.reason

    def get_queryset(self, request):
        return super().get_queryset(request).filter(job__company__sandbox=None)

    @transaction.atomic
    def save_model(self, request, obj, form, change):
        current = Report.objects.select_for_update().get(pk=obj.pk, job__company__sandbox=None)
        current.resolved = obj.resolved
        current.save(update_fields=["resolved"])
        record(request, "report.resolved" if current.resolved else "report.reopened", current, form.cleaned_data["decision_reason"])


class ScopedMembershipAdmin(NoCreateDelete):
    search_fields = ["company__name"]
    list_display = ["id", "company", "user_id", "owner"]
    fields = ["company", "user_id", "owner"]
    readonly_fields = fields

    def get_queryset(self, request):
        return super().get_queryset(request).filter(company__sandbox=None, user__profile__sandbox=None)

    def has_change_permission(self, request, obj=None):
        return False


class AccountForm(ReasonForm):
    operation = forms.ChoiceField(choices=[("suspend","Suspend account"),("restore","Restore account")])

    class Meta:
        model = Profile
        fields = []


@admin.register(Profile)
class Accounts(NoCreateDelete):
    form = AccountForm
    list_display = ["id", "user_id", "role", "active", "created"]
    list_filter = ["role", "user__is_active"]
    fields = ["user_id", "role", "active", "operation", "decision_reason"]
    readonly_fields = ["user_id", "role", "active"]

    @admin.display(boolean=True)
    def active(self, obj):
        return obj.user.is_active

    def get_queryset(self, request):
        return super().get_queryset(request).filter(sandbox=None, user__is_staff=False, user__is_superuser=False).select_related("user")

    @transaction.atomic
    def save_model(self, request, obj, form, change):
        p = Profile.objects.select_for_update().get(pk=obj.pk, sandbox=None)
        u = User.objects.select_for_update().get(pk=p.user_id, is_staff=False, is_superuser=False)
        if u.pk == request.user.pk:
            raise PermissionDenied
        active = form.cleaned_data["operation"] == "restore"
        u.is_active = active
        u.save(update_fields=["is_active"])
        Device.objects.filter(user=u).delete()
        # The configured Django database session backend stores session payloads.
        # Remove existing sessions so a later restore does not revive old credentials.
        for session in Session.objects.filter(expire_date__gt=now()).iterator(chunk_size=200):
            if session.get_decoded().get("_auth_user_id") == str(u.pk):
                session.delete()
        record(request, "account.restored" if active else "account.suspended", p, form.cleaned_data["decision_reason"])


class AssetForm(ReasonForm):
    operation = forms.ChoiceField(choices=[("hold","Hold ready asset"),("release","Accept appeal"),("reject","Reject appeal")])

    class Meta:
        model = Asset
        fields = []

    def clean(self):
        data = super().clean()
        action = data.get("operation")
        a = self.instance
        if action == "hold" and a.state != "ready":
            raise forms.ValidationError("Only scanned, ready assets can enter this human review.")
        if action in ("release","reject") and (a.state != "held" or not a.appeal):
            raise forms.ValidationError("A held asset with a submitted appeal is required.")
        return data


@admin.register(Asset)
class AssetReviews(NoCreateDelete):
    form = AssetForm
    list_display = ["id", "kind", "state", "approved", "created"]
    list_filter = ["kind", "state", "approved"]
    fields = ["id", "kind", "state", "approved", "moderation_note", "appeal", "preview", "operation", "decision_reason"]
    readonly_fields = fields[:-2]

    @admin.display(description="Private video preview")
    def preview(self, obj):
        if obj.state != "held" or obj.kind not in ("intro", "job"):
            return "—"
        return format_html('<a href="/moderation/{}" target="_blank" rel="noopener">Open held video</a>', obj.pk)

    def get_queryset(self, request):
        return super().get_queryset(request).filter(owner__profile__isnull=False, owner__profile__sandbox=None)

    @transaction.atomic
    def save_model(self, request, obj, form, change):
        # PostgreSQL must lock the asset row, not the nullable reverse-profile join.
        a = Asset.objects.select_for_update(of=("self",)).get(
            pk=obj.pk, owner__profile__isnull=False, owner__profile__sandbox=None
        )
        action = form.cleaned_data["operation"]
        if action == "hold":
            if a.state != "ready":
                raise PermissionDenied
            for app in a.application_set.select_related("job__company"):
                signal_update(app)
            a.application_set.clear()
            a.job_set.clear()
            Company.objects.filter(logo=a).update(logo=None)
            a.state = "held"
            a.appeal = ""
        else:
            if a.state != "held" or not a.appeal:
                raise PermissionDenied
            # A malware/worker quarantine is never releasable here. Only previously
            # scanned ready media may return to ready, and must be approved anew.
            a.state = "ready" if action == "release" else "rejected"
        a.approved = False
        a.moderation_note = form.cleaned_data["decision_reason"]
        a.save(update_fields=["state","approved","moderation_note","appeal"])
        record(request, "asset.review."+action, a, form.cleaned_data["decision_reason"])


@admin.register(Audit)
class AuditTrail(NoCreateDelete):
    list_display = ["id", "created", "action", "reference"]
    fields = ["created", "actor_id", "action", "reference", "reason"]
    readonly_fields = fields
    list_filter = ["action"]
    search_fields = ["=reference"]

    def has_change_permission(self, request, obj=None):
        return False


# Non-superuser operators must use the narrow, audited Profile workflow,
# not the general User editor (which also changes staff roles and passwords).
admin.site.unregister(User)


@admin.register(User)
class PrivilegedUsers(UserAdmin):
    def has_view_permission(self, request, obj=None):
        return request.user.is_superuser and super().has_view_permission(request, obj)

    def has_add_permission(self, request):
        return request.user.is_superuser

    def has_change_permission(self, request, obj=None):
        return request.user.is_superuser

    def has_delete_permission(self, request, obj=None):
        return request.user.is_superuser


admin.site.site_header = "VideoJob · Operations"
admin.site.site_title = "VideoJob"
admin.site.index_template = "admin/jobs/operations_index.html"


def dashboard(request):
    cards = []
    sources = [
        ("jobs.view_profile", "Active accounts", Profile.objects.filter(sandbox=None,user__is_active=True,user__is_staff=False,user__is_superuser=False), "admin:jobs_profile_changelist"),
        ("jobs.view_company", "Companies pending approval", Company.objects.filter(sandbox=None,approved=False), "admin:jobs_company_changelist"),
        ("jobs.view_job", "Suspended vacancies", Job.objects.filter(company__sandbox=None,suspended=True), "admin:jobs_job_changelist"),
        ("jobs.view_report", "Open reports", Report.objects.filter(job__company__sandbox=None,resolved=False), "admin:jobs_report_changelist"),
        ("jobs.view_asset", "Media awaiting review", Asset.objects.filter(owner__profile__isnull=False,owner__profile__sandbox=None,state__in=["quarantine","held"]), "admin:jobs_asset_changelist"),
        ("jobs.view_ticket", "Open support tickets", Ticket.objects.filter(author__profile__sandbox=None,resolved=False), "admin:jobs_ticket_changelist"),
    ]
    filters = {
        "admin:jobs_profile_changelist": "user__is_active__exact=1",
        "admin:jobs_company_changelist": "approved__exact=0",
        "admin:jobs_job_changelist": "suspended__exact=1",
        "admin:jobs_report_changelist": "resolved__exact=0",
        "admin:jobs_asset_changelist": "state__in=quarantine,held",
        "admin:jobs_ticket_changelist": "resolved__exact=0",
    }
    for permission,label,rows,url in sources:
        if request.user.has_perm(permission):
            cards.append({"label":label,"count":rows.count(),"url":url,"query":filters[url]})
    return TemplateResponse(request, "admin/jobs/operations_dashboard.html", {
        **admin.site.each_context(request), "title":"Operations dashboard", "cards":cards,
    })
