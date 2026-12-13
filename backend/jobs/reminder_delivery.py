"""Generate privacy-safe push receipts only in isolated test transports."""
from datetime import timedelta
from django.conf import settings
from django.db import transaction
from django.utils.timezone import now
from drf_spectacular.utils import extend_schema
from rest_framework.decorators import api_view
from rest_framework import serializers

from .models import Profile, ReminderDevice, ReminderDelivery
from .hiring import interviews, reminder_enabled, private
from .views import audit, one, require, valid


class Destination(serializers.Serializer):
    action = serializers.ChoiceField(choices=["enable", "disable", "invalidate"])


class SimulatedPush:
    def deliver(self, token, *, key, payload):
        # The sandbox provider persists a delivery receipt, never the payload.
        device = ReminderDevice.objects.get(token=token)
        if device.invalid:
            return "invalid"
        _, created = ReminderDelivery.objects.get_or_create(device=device, meeting_id=key)
        return "sent" if created else "duplicate"


def simulate(profile):
    return settings.DEV or (settings.SANDBOX and profile.sandbox is not None)


@transaction.atomic
def dispatch(user, provider):
    profile = Profile.objects.select_for_update().filter(
        user=user, adult=True, user__is_active=True
    ).first()
    if not profile or not simulate(profile) or not reminder_enabled(user):
        return 0
    device = ReminderDevice.objects.select_for_update().filter(user=user, invalid=False).first()
    if not device:
        return 0
    sent = 0
    current = now()
    due = interviews(user).filter(starts__gt=current, starts__lte=current + timedelta(days=1))
    for meeting in due.exclude(reminderdelivery__device=device)[:50]:
        result = provider.deliver(device.token, key=meeting.pk, payload={"refresh": True})
        if result == "invalid":
            device.invalid = True
            device.save(update_fields=["invalid"])
            break
        sent += int(result == "sent")
    return sent


@extend_schema(request=Destination, responses=dict)
@api_view(["GET", "POST"])
@transaction.atomic
def destination(r):
    profile = one(Profile.objects.select_for_update(), user=r.user, adult=True)
    require(simulate(profile))
    devices = ReminderDevice.objects.filter(user=r.user)
    if r.method == "POST":
        action = valid(Destination, r).validated_data["action"]
        if action == "enable":
            devices.filter(invalid=True).delete()
            devices.get_or_create(user=r.user)
        elif action == "disable":
            devices.delete()
        else:
            devices.update(invalid=True)
        audit(r.user, "push." + action, profile.pk)
    return private({"enabled": devices.filter(invalid=False).exists(),
                    "invalid": devices.filter(invalid=True).exists()})
