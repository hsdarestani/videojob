from rest_framework import serializers as s


def canonical(endpoints):
    return [
        entry
        for entry in endpoints
        if entry[0].endswith("/") or entry[0].endswith("{name}")
    ]


class Consent(s.Serializer):
    consent = s.BooleanField()


class Receipt(s.Serializer):
    id = s.IntegerField()
    status = s.CharField()


class Entry(Receipt):
    job = s.CharField()
    company = s.CharField()
    anonymous = s.BooleanField()
    profile = s.DictField()
    message = s.CharField()
    documents = s.ListField(child=s.UUIDField())
    answers = s.ListField(child=s.CharField())
    history = s.ListField(child=s.DictField())


class Toggle(s.Serializer):
    enabled = s.BooleanField(default=True)
    folder = s.CharField(required=False)
    reason = s.CharField(required=False)


class Upload(s.Serializer):
    kind = s.ChoiceField(choices=["job", "intro", "cv", "certificate", "logo", "photo"])
    file = s.FileField()


class CandidateAlias(s.Serializer):
    alias = s.CharField()


class SandboxRole(s.Serializer):
    role = s.ChoiceField(choices=["candidate", "employer"])
    device = s.BooleanField(required=False, write_only=True)
    token = s.CharField(required=False, read_only=True)
