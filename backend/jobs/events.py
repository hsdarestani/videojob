from importlib import import_module
from django.conf import settings
from types import SimpleNamespace
from django.contrib.auth import get_user
from channels.db import database_sync_to_async
from django.db import transaction
from channels.generic.websocket import AsyncJsonWebsocketConsumer
from channels.layers import get_channel_layer
from asgiref.sync import async_to_sync


def signal_update(a):
    # Only send an invalidation. All actual data must pass the fresh REST permission check.
    ids = [
        a.candidate_id,
        *a.job.company.membership_set.values_list("user_id", flat=True),
    ]

    def send():
        for pk in ids:
            async_to_sync(get_channel_layer().group_send)(
                f"user.{pk}", {"type": "refresh"}
            )

    transaction.on_commit(send, robust=True)


class Updates(AsyncJsonWebsocketConsumer):
    async def connect(self):
        u = self.scope["user"]
        if not u.is_authenticated:
            return await self.close()
        self.group = f"user.{u.pk}"
        await self.channel_layer.group_add(self.group, self.channel_name)
        await self.accept()

    @database_sync_to_async
    def session_valid(self):
        # The ASGI scope caches the handshake identity. Re-read the original
        # session and verify its authentication hash and active account.
        old = self.scope["session"]
        session = import_module(settings.SESSION_ENGINE).SessionStore(old.session_key)
        return get_user(SimpleNamespace(session=session)).pk == self.scope["user"].pk

    async def refresh(self, event):
        if not await self.session_valid():
            await self.channel_layer.group_discard(self.group, self.channel_name)
            return await self.close(code=4401)
        await self.send_json({"refresh": True})

    async def disconnect(self, code):
        if hasattr(self, "group"):
            await self.channel_layer.group_discard(self.group, self.channel_name)
