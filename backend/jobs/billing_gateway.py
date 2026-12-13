"""Opt-in Stripe test-mode adapter. Webhook endpoint version 2024-06-20."""
import hmac
import json
import re
import time
from http.client import HTTPSConnection
from os import environ
from urllib.parse import urlencode

from django.conf import settings


def enabled():
    return (
        settings.DEV and not settings.SANDBOX
        and environ.get("VJ_BILLING_TEST") == "1"
        and environ.get("VJ_STRIPE_KEY", "").startswith("sk_test_")
        and environ.get("VJ_STRIPE_HOOK", "").startswith("whsec_")
        and bool(re.fullmatch(r"https://[a-zA-Z0-9.-]+", environ.get("VJ_CHECKOUT_ORIGIN", "")))
    )


class StripeTest:
    def checkout(self, *, account, approved_price_id, idempotency_key):
        if not enabled():
            raise ValueError()
        origin = environ["VJ_CHECKOUT_ORIGIN"]
        body = urlencode({
            "mode": "subscription",
            "success_url": origin + "/",
            "cancel_url": origin + "/",
            "subscription_data[metadata][videojob]": account,
            "line_items[0][price]": approved_price_id,
            "line_items[0][quantity]": 1,
            "allow_promotion_codes": "true" if environ.get("VJ_PROMO_TEST") == "1" else "false",
        })
        conn = HTTPSConnection("api.stripe.com", timeout=8)
        try:
            conn.request("POST", "/v1/checkout/sessions", body, {
                "Content-Type": "application/x-www-form-urlencoded",
                "Authorization": "Bearer " + environ["VJ_STRIPE_KEY"],
                "Idempotency-Key": idempotency_key,
                "Stripe-Version": "2024-06-20",
            })
            response = conn.getresponse()
            if response.status != 200:
                raise ValueError()
            result = json.loads(response.read(65536))
            url = result["url"]
            if result["livemode"] is not False or not url.startswith("https://checkout.stripe.com/"):
                raise ValueError()
            return url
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
        if event["livemode"] is not False or event["api_version"] != "2024-06-20":
            raise ValueError()
        return event
