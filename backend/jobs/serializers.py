from rest_framework import serializers as s
from .models import Company, Profile, Job, Asset, Application, Communication


class Credentials(s.Serializer):
    email = s.EmailField(max_length=150)
    password = s.CharField(max_length=128, trim_whitespace=False, write_only=True)
    device = s.BooleanField(default=False)
    role = s.ChoiceField(choices=["candidate", "employer"], required=False)
    consent = s.BooleanField(default=False)
    age = s.ChoiceField(choices=["adult", "16-17"], required=False)


class Preferences(s.Serializer):
    skills = s.ListField(
        child=s.CharField(max_length=60), max_length=40, required=False
    )
    languages = s.ListField(
        child=s.CharField(max_length=40), max_length=20, required=False
    )
    interests = s.ListField(
        child=s.CharField(max_length=80), max_length=10, required=False
    )
    hours = s.IntegerField(min_value=1, max_value=168, required=False)
    salary = s.IntegerField(min_value=0, max_value=10000000, required=False)
    currency = s.ChoiceField(choices=["EUR", "CHF"], required=False)
    period = s.ChoiceField(choices=["hour", "month", "year"], required=False)
    instant = s.BooleanField(required=False)
    start = s.CharField(max_length=10, required=False)
    cv = s.CharField(max_length=5000, required=False, allow_blank=True)


class Candidate(s.ModelSerializer):
    visibility = s.ChoiceField(
        choices=["visible", "anonymous", "private"], required=False
    )
    availability = s.ChoiceField(
        choices=["active", "open", "unavailable"], required=False
    )
    preferences = Preferences(required=False)

    class Meta:
        model = Profile
        fields = "role visibility availability preferences profession city employment blocked following".split()
        read_only_fields = ["role", "blocked", "following"]

    def update(self, instance, data):
        if "preferences" in data:
            data["preferences"] = {**instance.preferences, **data["preferences"]}
        return super().update(instance, data)


class Organization(s.ModelSerializer):
    locations = s.ListField(
        child=s.CharField(max_length=100), max_length=50, required=False
    )
    benefits = s.ListField(
        child=s.CharField(max_length=100), max_length=30, required=False
    )

    class Meta:
        model = Company
        fields = "id name description approved locations benefits".split()
        read_only_fields = ["approved"]


class Vacancy(s.ModelSerializer):
    country = s.ChoiceField(choices=["DE", "AT", "CH"])
    employment = s.ChoiceField(
        choices=["full", "part", "mini", "apprenticeship", "internship", "temporary"]
    )
    currency = s.ChoiceField(choices=["EUR", "CHF"], required=False)
    period = s.ChoiceField(choices=["hour", "month", "year"], required=False)
    benefits = s.ListField(
        child=s.CharField(max_length=80), max_length=30, required=False
    )
    questions = s.ListField(
        child=s.CharField(max_length=200), max_length=3, required=False
    )
    videos = s.PrimaryKeyRelatedField(
        queryset=Asset.objects.none(), many=True, required=False
    )
    organization = Organization(source="company", read_only=True)
    lat = s.FloatField(min_value=-90, max_value=90, required=False)
    lon = s.FloatField(min_value=-180, max_value=180, required=False)

    class Meta:
        model = Job
        exclude = ["suspended"]

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        user = self.context.get("user")
        self.fields["company"].queryset = (
            Company.objects.filter(membership__user=user, approved=True)
            if user
            else Company.objects.none()
        )
        if user:
            self.fields["videos"].child_relation.queryset = Asset.objects.filter(
                owner=user, state="ready", kind="job", approved=True
            )

    def validate(self, d):
        from django.utils.timezone import now

        if d.get("expires") and d["expires"] <= max(now(), d.get("publish", now())):
            raise s.ValidationError("Invalid deadline")
        if ("lat" in d) != ("lon" in d):
            raise s.ValidationError("Incomplete location")
        return d


class Submission(s.Serializer):
    anonymous = s.BooleanField(default=False)
    consent = s.BooleanField()
    message = s.CharField(max_length=1500, required=False, allow_blank=True, default="")
    answers = s.ListField(child=s.CharField(max_length=500), max_length=3, default=list)
    documents = s.ListField(child=s.UUIDField(), max_length=10, default=list)


class Discussion(s.ModelSerializer):
    kind = s.ChoiceField(choices=["chat", "note", "interview"])
    text = s.CharField(max_length=2000)

    class Meta:
        model = Communication
        fields = ["id", "kind", "text", "starts", "accepted", "created"]
        read_only_fields = ["accepted"]
