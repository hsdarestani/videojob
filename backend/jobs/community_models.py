from django.db import models as m
from .models import Record, Profile, User, Company, Job, Application
from uuid import uuid4


class Talent(Record):
    candidate = m.ForeignKey(Profile, m.CASCADE)
    company = m.ForeignKey(Company, m.CASCADE)

    class Meta:
        unique_together = ("company", "candidate")


class Review(Record):
    application = m.ForeignKey(Application, m.CASCADE)
    kind = m.CharField(
        max_length=12, choices=[("employee", "Employee"), ("process", "Application")]
    )
    score = m.PositiveSmallIntegerField()
    body = m.CharField(max_length=800)
    published = m.BooleanField(default=False)

    class Meta:
        unique_together = ("application", "kind")


class Programme(Record):
    fair = m.ForeignKey("self", m.CASCADE, null=True, blank=True, related_name="booths")
    provider = m.URLField(null=True, blank=True, max_length=500)
    company = m.ForeignKey(Company, m.CASCADE)
    kind = m.CharField(
        max_length=12,
        choices=[
            ("course", "Course"),
            ("fair", "Career fair"),
            ("live", "Live recruiting"),
        ],
    )
    title = m.CharField(max_length=120)
    description = m.CharField(max_length=1000)
    starts = m.DateTimeField()
    ends = m.DateTimeField()
    capacity = m.PositiveSmallIntegerField()
    published = m.BooleanField(default=False)


class Attendance(Record):
    event = m.ForeignKey(Programme, m.CASCADE)
    candidate = m.ForeignKey(Profile, m.CASCADE)
    banned = m.BooleanField(default=False)

    class Meta:
        unique_together = ("event", "candidate")


class Question(Record):
    seat = m.ForeignKey(Attendance, m.CASCADE)
    body = m.CharField(max_length=500)
    answer = m.CharField(max_length=800, blank=True)
    hidden = m.BooleanField(default=False)


class Referral(Record):
    code = m.UUIDField(default=uuid4, unique=True)
    job = m.ForeignKey(Job, m.CASCADE)
    source = m.ForeignKey(Profile, m.CASCADE)

    class Meta:
        unique_together = ("source", "job")


class Attribution(Record):
    referral = m.ForeignKey(Referral, m.CASCADE)
    application = m.OneToOneField(Application, m.CASCADE)


class Choice(Record):
    profile = m.ForeignKey(Profile, m.CASCADE)
    purpose = m.CharField(max_length=24)
    enabled = m.BooleanField()
    version = m.CharField(max_length=30)


class RecruiterLink(Record):
    office_locations = m.JSONField(null=True, blank=True)
    company = m.ForeignKey(Company, m.CASCADE)
    issuer = m.ForeignKey(User, m.CASCADE)
    recipient = m.CharField(max_length=64)
    digest = m.CharField(max_length=64, unique=True)


class CV(Record):
    candidate = m.ForeignKey(Profile, m.CASCADE)
    title = m.CharField(max_length=80)
    body = m.TextField(max_length=5000)
    approved = m.BooleanField(default=False)

    class Meta:
        unique_together = ("candidate", "title")


class ProfileVisit(Record):
    candidate = m.ForeignKey(Profile, m.CASCADE)
    company = m.ForeignKey(Company, m.CASCADE)
    day = m.DateField()

    class Meta:
        unique_together = ("candidate", "company", "day")
