"""Office-specific authorization. Legacy memberships retain existing access."""
from django.db.models import Exists, OuterRef, Q
from rest_framework import serializers as s
from .models import Membership, OfficeGrant, Job
from .views import require


def jobs_for(user, queryset=None):
    if queryset is None:
        queryset = Job.objects.all()
    member = Membership.objects.filter(user=user, company_id=OuterRef("company_id"))
    full = member.filter(Q(owner=True) | Q(office_limited=False))
    scoped = OfficeGrant.objects.filter(
        membership__user=user, membership__company_id=OuterRef("company_id"), city__iexact=OuterRef("city")
    )
    return queryset.filter(Exists(full) | Exists(scoped))


def scope_locations(company, data):
    """Null explicitly grants company-wide access; [] denies all offices."""
    if data is None:
        return None
    rows = s.ListField(child=s.CharField(max_length=100), max_length=50).run_validation(data)
    allowed = {location.casefold(): location for location in company.locations}
    require(all(row.casefold() in allowed for row in rows))
    return list(dict.fromkeys(allowed[row.casefold()] for row in rows))


def set_scope(member, locations):
    require(not member.owner)
    member.office_limited = locations is not None
    member.save(update_fields=["office_limited"])
    member.office_grants.all().delete()
    OfficeGrant.objects.bulk_create([OfficeGrant(membership=member, city=city) for city in locations or []])
