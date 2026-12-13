"""Mode-bound Stripe adapter. Webhook endpoint version 2024-06-20."""
import hmac
import json
import re
import time
from http.client import HTTPSConnection
from os import environ
from urllib.parse import urlencode

from django.conf import settings


def live():
    from .identity import public_policy

    return bool(
        not settings.DEV and not settings.SANDBOX and public_policy()
        and environ.get("VJ_BILLING_LIVE") == "1"
        and environ.get("VJ_BILLING_TEST") != "1"
        and environ.get("VJ_CATALOG_APPROVED") == settings.LEGAL_APPROVED_VERSION
        and environ.get("VJ_CHECKOUT_ORIGIN") == settings.IDENTITY_ORIGIN
        and re.fullmatch(r"(sk|rk)_live_[A-Za-z0-9]{16,}", environ.get("VJ_STRIPE_KEY", ""))
        and re.fullmatch(r"whsec_[A-Za-z0-9]{16,}", environ.get("VJ_STRIPE_HOOK", ""))
    )


def enabled():
    if live():
        return True
    return (
        settings.DEV and not settings.SANDBOX
        and environ.get("VJ_BILLING_TEST") == "1"
        and environ.get("VJ_STRIPE_KEY", "").startswith("sk_test_")
        and environ.get("VJ_STRIPE_HOOK", "").startswith("whsec_")
        and bool(re.fullmatch(r"https://[a-zA-Z0-9.-]+", environ.get("VJ_CHECKOUT_ORIGIN", "")))
    )


class StripeGateway:
    def checkout(self, *, account, approved_price_id, idempotency_key, posting=False, boost=False):
        if not enabled():
            raise ValueError()
        origin = environ["VJ_CHECKOUT_ORIGIN"]
        body = urlencode({
            "mode": "payment" if posting or boost else "subscription",
            "success_url": origin + "/",
            "cancel_url": origin + "/",
            ("metadata[boost]" if boost else "metadata[posting]" if posting else "subscription_data[metadata][videojob]"): account,
            "line_items[0][price]": approved_price_id,
            "line_items[0][quantity]": 1,
            "allow_promotion_codes": "true" if settings.DEV and environ.get("VJ_PROMO_TEST") == "1" else "false",
        })
        result = self.request("POST", "/v1/checkout/sessions", body, idempotency_key)
        url = result["url"]
        if result["livemode"] is not live() or not url.startswith("https://checkout.stripe.com/"):
            raise ValueError()
        return (result["id"], url) if boost else url

    def request(self, method, path, body=None, key=None):
        if not enabled():
            raise ValueError()
        conn = HTTPSConnection("api.stripe.com", timeout=8)
        try:
            conn.request(method, path, body, {
                "Content-Type": "application/x-www-form-urlencoded",
                "Authorization": "Bearer " + environ["VJ_STRIPE_KEY"],
                **({"Idempotency-Key": key} if key else {}),
                "Stripe-Version": "2024-06-20",
            })
            response = conn.getresponse()
            if response.status != 200:
                raise ValueError()
            return json.loads(response.read(65536))
        finally:
            conn.close()

    def verify(self, *, raw, signature):
        if not enabled() or len(raw) > 262144:
            raise ValueError()
        pairs = [part.partition("=") for part in signature.split(",")]
        timestamp = next((v for k, _, v in pairs if k == "t"), "")
        if abs(time.time() - int(timestamp)) > 300:
            raise ValueError()
        digest = hmac.new(environ["VJ_STRIPE_HOOK"].encode(), timestamp.encode() + b"." + raw, "sha256").hexdigest()
        if not any(hmac.compare_digest(digest, v) for k, _, v in pairs if k == "v1"):
            raise ValueError()
        event = json.loads(raw)
        if event["livemode"] is not live() or event["api_version"] != "2024-06-20":
            raise ValueError()
        return event
