"""Loopback-only test harness. No outgoing email, Redis or production database."""

from .settings import *

if not DEV or SANDBOX or not env.get("VJ_MAIL_TEST_DIR"):
    raise RuntimeError("Requires a disposable local mailbox")
ROOT = Path(env["VJ_MAIL_TEST_DIR"])
EMAIL_BACKEND = "django.core.mail.backends.filebased.EmailBackend"
EMAIL_FILE_PATH = ROOT / "outbox"
EMAIL_HOST = "local.invalid"
IDENTITY_ORIGIN = "http://127.0.0.1:3000"
IDENTITY_RECIPIENTS = {"test-mailbox@example.invalid"}
DATABASES = {
    "default": {"ENGINE": "django.db.backends.sqlite3", "NAME": ROOT / "mail.sqlite3"}
}
CELERY_TASK_ALWAYS_EAGER = True
CELERY_BROKER_URL = "memory://"
CACHES = {"default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache"}}
CHANNEL_LAYERS = {"default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}}
