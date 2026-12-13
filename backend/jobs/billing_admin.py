"""Read-only, permission-scoped test receipts. No hosted payment links."""
from django.contrib import admin
from django.db.models import Count, Sum
from .models import BillingEvent, Subscription, Profile


class Ledger(admin.ModelAdmin):
    actions = None

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False

    def has_view_permission(self, request, obj=None):
        return request.user.has_perm("jobs.view_" + self.model._meta.model_name)


@admin.register(Subscription)
class Subscriptions(Ledger):
    list_display = ("id", "created", "price", "paid_until", "ended")
    fields = (*list_display, "provider_ref")
    list_filter = ("ended", "created")
    search_fields = ("=provider_ref",)


@admin.register(BillingEvent)
class Receipts(Ledger):
    change_list_template = "admin/jobs/receipts.html"
    list_display = ("event", "created", "invoice", "currency", "amount_minor")
    fields = (*list_display, "subscription")
    list_filter = ("currency", "created")
    search_fields = ("=event", "=invoice")

    def changelist_view(self, request, extra_context=None):
        response = super().changelist_view(request, extra_context)
        context = getattr(response, "context_data", None)
        if context and "cl" in context:
            context["totals"] = (
                context["cl"].queryset.filter(invoice__isnull=False)
                .values("currency")
                .annotate(receipts=Count("pk"), gross=Sum("amount_minor"))
                .order_by("currency")
            )
            if request.user.has_perm("jobs.view_profile"):
                context["accounts"] = (
                    Profile.objects.filter(sandbox=None, user__is_active=True)
                    .values("role").annotate(total=Count("pk")).order_by("role")
                )
        return response


from .billing_models import Voucher, PostingPackage, PostingUse, PostingCredit


@admin.register(Voucher)
class Vouchers(admin.ModelAdmin):
    list_display = ("id", "enabled", "redeemed", "capacity", "expires")
    readonly_fields = ("redeemed",)

    def get_readonly_fields(self, request, obj=None):
        return ("redeemed", "code") if obj else ("redeemed",)


@admin.register(PostingPackage)
class Packages(admin.ModelAdmin):
    list_display = ("company", "approved", "extra", "expires")

    def get_readonly_fields(self, request, obj=None):
        return ("company",) if obj else ()


@admin.register(PostingCredit, PostingUse)
class Usage(Ledger):
    list_display = ("id", "company", "created", "job_id")


from .billing_models import VideoBoost


@admin.register(VideoBoost)
class Boosts(admin.ModelAdmin):
    list_display = ("id", "company", "job", "created", "expires", "paused")
    readonly_fields = ("id", "created", "company", "job", "price", "hours",
                       "payment", "session", "expires")
    list_filter = ("paused",)

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False
