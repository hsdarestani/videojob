from django.db import models as m
from django.contrib.auth.models import User
from django.utils.timezone import now
from uuid import uuid4


class Record(m.Model):
    created = m.DateTimeField(auto_now_add=True)

    class Meta:
        abstract = True


class Profile(Record):
    sandbox = m.UUIDField(null=True, db_index=True)
    user = m.OneToOneField(User, m.CASCADE, related_name="profile")
    role = m.CharField(
        max_length=16, choices=[(v, v) for v in ("candidate", "employer")]
    )
    visibility = m.CharField(max_length=12, default="private")
    availability = m.CharField(max_length=12, default="active")
    profession = m.CharField(max_length=120, blank=True)
    city = m.CharField(max_length=100, blank=True)
    employment = m.CharField(max_length=30, blank=True)
    preferences = m.JSONField(default=dict)
    adult = m.BooleanField(default=False)
    consent_version = m.CharField(max_length=30)
    blocked = m.ManyToManyField("Company", related_name="blocked_by")
    following = m.ManyToManyField("Company", related_name="followers")


class Device(Record):
    user = m.ForeignKey(User, m.CASCADE)
    digest = m.CharField(max_length=64, unique=True)


class Company(Record):
    logo = m.ForeignKey("Asset", m.SET_NULL, null=True, blank=True, editable=False)
    sandbox = m.UUIDField(null=True, db_index=True)
    name = m.CharField(max_length=140)
    description = m.TextField(blank=True)
    locations = m.JSONField(default=list)
    benefits = m.JSONField(default=list)
    approved = m.BooleanField(default=False)

    def __str__(self):
        return self.name


class Membership(Record):
    user = m.ForeignKey(User, m.CASCADE)
    company = m.ForeignKey(Company, m.CASCADE)
    owner = m.BooleanField(default=False)
    office_limited = m.BooleanField(default=False)

    class Meta:
        unique_together = ("user", "company")


class Asset(Record):
    recipe = m.JSONField(null=True, editable=False)
    id = m.UUIDField(primary_key=True, default=uuid4, editable=False)
    owner = m.ForeignKey(User, m.CASCADE)
    kind = m.CharField(max_length=20)
    state = m.CharField(max_length=16, default="queued")
    file = m.FileField(upload_to="incoming/")
    duration = m.FloatField(default=0)
    approved = m.BooleanField(default=False)
    moderation_note = m.CharField(max_length=1000, blank=True)
    appeal = m.CharField(max_length=1000, blank=True)


class Job(Record):
    company = m.ForeignKey(Company, m.CASCADE)
    title = m.CharField(max_length=150)
    description = m.TextField()
    city = m.CharField(max_length=100)
    office = m.CharField(max_length=100, blank=True, default="", db_default="")
    country = m.CharField(max_length=2)
    employment = m.CharField(max_length=30)
    industry = m.CharField(max_length=80, blank=True)
    remote = m.BooleanField(default=False)
    experience = m.PositiveSmallIntegerField(default=0)
    hours = m.PositiveSmallIntegerField(null=True)
    shifts = m.BooleanField(default=False)
    immediate = m.BooleanField(default=False)
    benefits = m.JSONField(default=list)
    salary = m.PositiveIntegerField(null=True)
    currency = m.CharField(max_length=3, default="EUR")
    period = m.CharField(max_length=10, default="year")
    questions = m.JSONField(default=list)
    videos = m.ManyToManyField(Asset)
    video_order = m.JSONField(default=list, blank=True)
    publish = m.DateTimeField(default=now)
    expires = m.DateTimeField(null=True)
    suspended = m.BooleanField(default=False)
    public_likes = m.BooleanField(default=False)
    lat = m.FloatField(null=True)
    lon = m.FloatField(null=True)

    def __str__(self):
        return self.title


class Signal(Record):
    profile = m.ForeignKey(Profile, m.CASCADE)
    job = m.ForeignKey(Job, m.CASCADE)
    kind = m.CharField(max_length=14)
    folder = m.CharField(max_length=60, blank=True)

    class Meta:
        unique_together = ("profile", "job", "kind")


STATUS = "submitted viewed review shortlist match interview_requested interview_scheduled interview_completed trial offer negotiation contract_received signed hired rejected withdrawn closed".split()


class Application(Record):
    job = m.ForeignKey(Job, m.CASCADE)
    candidate = m.ForeignKey(User, m.CASCADE)
    anonymous = m.BooleanField()
    snapshot = m.JSONField()
    documents = m.ManyToManyField(Asset)
    message = m.TextField(blank=True)
    answers = m.JSONField(default=list)
    status = m.CharField(
        max_length=32, choices=[(s, s) for s in STATUS], default="submitted"
    )

    class Meta:
        unique_together = ("job", "candidate")


class Event(Record):
    application = m.ForeignKey(Application, m.CASCADE)
    status = m.CharField(max_length=32)


class Communication(Record):
    application = m.ForeignKey(Application, m.CASCADE)
    author = m.ForeignKey(User, m.CASCADE)
    kind = m.CharField(max_length=12)
    text = m.TextField()
    starts = m.DateTimeField(null=True)
    accepted = m.BooleanField(default=False)
    ends = m.DateTimeField(null=True)
    meeting = m.CharField(max_length=12, null=True)
    host = m.ForeignKey(User, m.SET_NULL, null=True, related_name="+")
    cancelled = m.DateTimeField(null=True)


class Report(Record):
    user = m.ForeignKey(User, m.CASCADE)
    job = m.ForeignKey(Job, m.CASCADE)
    reason = m.TextField()
    resolved = m.BooleanField(default=False)


class Audit(Record):
    actor = m.ForeignKey(User, m.SET_NULL, null=True)
    action = m.CharField(max_length=60)
    reference = m.CharField(max_length=64)
    reason = m.CharField(max_length=1000, blank=True)


class Shift(Record):
    job = m.ForeignKey(Job, m.CASCADE)
    starts = m.DateTimeField()
    ends = m.DateTimeField()
    capacity = m.PositiveSmallIntegerField()
    direct = m.BooleanField(default=False)


class Reservation(Record):
    shift = m.ForeignKey(Shift, m.CASCADE)
    candidate = m.ForeignKey(User, m.CASCADE)
    confirmed = m.BooleanField(default=False)

    class Meta:
        unique_together = ("shift", "candidate")


class Invitation(Record):
    job = m.ForeignKey(Job, m.CASCADE)
    candidate = m.ForeignKey(User, m.CASCADE)
    accepted = m.BooleanField(default=False)

    class Meta:
        unique_together = ("job", "candidate")


class Template(Record):
    company = m.ForeignKey(Company, m.CASCADE)
    title = m.CharField(max_length=100)
    text = m.TextField()


class Ticket(Record):
    author = m.ForeignKey(User, m.CASCADE)
    subject = m.CharField(max_length=120)
    body = m.TextField()
    response = m.TextField(blank=True)
    resolved = m.BooleanField(default=False)


from .ai_models import AIAllowance, AIAttempt, AIBudget  # noqa: E402,F401

from .hiring_models import Agreement, ContractTemplate, HireFeedback, InterviewOptOut  # noqa: E402,F401
from .community_models import Talent, Review, Programme, Attendance, Question, Referral, Attribution, Choice, RecruiterLink, CV, ProfileVisit

from .ats_models import ReviewRevision, SpendRevision  # noqa: E402,F401
from .billing_models import BillingEvent, Subscription  # noqa: E402,F401


class ReminderDevice(Record):
    """Opaque sandbox destination. Never accept a real device token in simulation."""
    user = m.OneToOneField(User, m.CASCADE)
    token = m.UUIDField(default=uuid4, unique=True, editable=False)
    invalid = m.BooleanField(default=False)


class ReminderDelivery(Record):
    device = m.ForeignKey(ReminderDevice, m.CASCADE)
    meeting = m.ForeignKey(Communication, m.CASCADE)

    class Meta:
        unique_together = ("device", "meeting")
class ProviderLink(Record):
    user = m.ForeignKey(User, m.CASCADE)
    provider = m.CharField(max_length=12)
    subject_digest = m.CharField(max_length=64)

    class Meta:
        unique_together = [("user", "provider"), ("provider", "subject_digest")]


class IdentityCheck(Record):
    profile = m.OneToOneField(Profile, m.CASCADE)
    state = m.CharField(max_length=12, default="pending")
    updated = m.DateTimeField(auto_now=True)
from .ats_models import SandboxCandidate, SandboxConnection, SandboxSubmission  # noqa: E402,F401


class ProductionRequest(Record):
    company = m.ForeignKey(Company, m.CASCADE)
    owner = m.ForeignKey(User, m.CASCADE)
    brief = m.CharField(max_length=1000)
    quote = m.CharField(max_length=1000, blank=True)
    quoted = m.DateTimeField(null=True)
    accepted = m.DateTimeField(null=True)
    cancelled = m.DateTimeField(null=True)
    delivered = m.DateTimeField(null=True)
    video = m.OneToOneField(Asset, m.SET_NULL, null=True)
    working_video = m.OneToOneField(Asset, m.SET_NULL, null=True, related_name="production_work")


class ConversationRead(m.Model):
    application = m.ForeignKey(Application, m.CASCADE)
    reader = m.ForeignKey(User, m.CASCADE)
    through = m.PositiveBigIntegerField(default=0)

    class Meta:
        unique_together = ("application", "reader")


class MessageRequest(m.Model):
    message = m.OneToOneField(Communication, m.CASCADE)
    author = m.ForeignKey(User, m.CASCADE)
    key = m.UUIDField()

    class Meta:
        unique_together = ("author", "key")


class EventRead(m.Model):
    # Events belong to one candidate via application. Keep the existing event
    # table compatible with the previous release during rolling upgrades.
    event = m.OneToOneField(Event, m.CASCADE, primary_key=True)
    created = m.DateTimeField(auto_now_add=True)

from .demo_models import DemoPurchase, DemoInvoice, DemoIdentity  # noqa: E402,F401


class OfficeGrant(Record):
    membership = m.ForeignKey(Membership, m.CASCADE, related_name="office_grants")
    city = m.CharField(max_length=100)

    class Meta:
        unique_together = ("membership", "city")


class CalendarSubscription(Record):
    profile = m.OneToOneField(Profile, m.CASCADE)
    digest = m.CharField(max_length=64, unique=True)


class PushEndpoint(Record):
    device = m.OneToOneField(Device, m.CASCADE)
    token = m.CharField(max_length=160, unique=True)
    language = m.CharField(max_length=2)
    invalid = m.BooleanField(default=False)
    checked = m.DateTimeField(null=True)


class PushDelivery(Record):
    endpoint = m.ForeignKey(PushEndpoint, m.CASCADE)
    meeting = m.ForeignKey(Communication, m.CASCADE)
    receipt = m.CharField(max_length=64, blank=True)
    token_digest = m.CharField(max_length=64)
    resolved = m.BooleanField(default=False)

    class Meta:
        unique_together = ("endpoint", "meeting")


class AtsAccess(Record):
    company = m.OneToOneField(Company, m.CASCADE)
    issuer = m.ForeignKey(User, m.SET_NULL, null=True)
    destination = m.CharField(max_length=100)
    digest = m.CharField(max_length=64, unique=True)
    reference = m.UUIDField(default=uuid4, unique=True)


class AtsRelease(Record):
    access = m.ForeignKey(AtsAccess, m.CASCADE)
    application = m.ForeignKey(Application, m.SET_NULL, null=True)
    reference = m.UUIDField(default=uuid4, unique=True)
    consented = m.BooleanField(default=False)

    class Meta:
        unique_together = ("access", "application")
