"""Identity and tenancy of the store-review workspace."""

from uuid import UUID

REVIEW_TENANT = UUID("69f0baa2-ec59-42be-8ed2-701ae41c68f3")
REVIEW_ACCOUNTS = {
    "candidate": "store-candidate@videojob.smarbiz.sbs",
    "employer": "store-employer@videojob.smarbiz.sbs",
}
REVIEW_CONSENT = "store-review-synthetic"


def reviewer(user):
    profile = getattr(user, "profile", None)
    return bool(
        profile and profile.adult and profile.sandbox == REVIEW_TENANT
        and profile.consent_version == REVIEW_CONSENT
        and user.email == user.username == REVIEW_ACCOUNTS.get(profile.role)
        and not user.is_staff and not user.is_superuser
    )
