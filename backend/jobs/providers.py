"""Capability contracts only. Providers must be explicitly installed and selected."""

from dataclasses import dataclass
from typing import Protocol, Literal
from django.core.files.storage import default_storage
from django.core.exceptions import ImproperlyConfigured


@dataclass(frozen=True)
class Suggestion:
    text: str
    reasons: tuple[str, ...]
    model: str
    requires_review: Literal[True] = True


class Advisor(Protocol):
    def draft(
        self,
        *,
        task: Literal[
            "cv", "vacancy", "interview", "career", "skills", "fit", "moderation"
        ],
        redacted_input: str,
        locale: str,
    ) -> Suggestion: ...


class Billing(Protocol):
    def checkout(
        self, *, account: str, approved_price_id: str, idempotency_key: str
    ) -> str: ...
    def verify(self, *, raw: bytes, signature: str) -> dict: ...


class Calendar(Protocol):
    def upsert(
        self,
        *,
        grant_ref: str,
        event_id: str,
        starts_utc: str,
        ends_utc: str,
        zone: str,
    ) -> str: ...
    def revoke(self, *, grant_ref: str) -> None: ...


class Signing(Protocol):
    def request(
        self, *, document_digest: str, participants: tuple[str, ...], jurisdiction: str
    ) -> str: ...
    def evidence(self, *, request_id: str) -> bytes: ...


def private_store(bucket=None, endpoint=None):
    if not bucket and not endpoint:
        return default_storage
    if not bucket or not endpoint or not endpoint.startswith("https://"):
        raise ImproperlyConfigured("HTTPS endpoint and bucket required")
    import boto3

    return S3Store(
        boto3.client("s3", endpoint_url=endpoint, region_name="auto"), bucket
    )


class S3Store:
    def __init__(self, client, bucket):
        self.client, self.bucket = client, bucket

    def save(self, name, content):
        self.client.upload_fileobj(
            content,
            self.bucket,
            name,
            ExtraArgs={"ContentType": "application/octet-stream"},
        )
        return name

    def open(self, name):
        return self.client.get_object(Bucket=self.bucket, Key=name)["Body"]

    def delete(self, name):
        self.client.delete_object(Bucket=self.bucket, Key=name)
