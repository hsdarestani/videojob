"""Loopback browser suite only. Multiple users share one runner IP."""
from .settings import *  # noqa: F403

if not DEV or SANDBOX or PUBLIC_ENROLLMENT:
    raise RuntimeError("Browser fixtures require the local development API")

REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "DEFAULT_THROTTLE_RATES": {
        **REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"],
        "anon": "180/min",
    },
}
