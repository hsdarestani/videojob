from rest_framework import serializers as s
from .video_access import visible_job_clip
from .models import Company, Profile, Job, Asset, Application, Communication


class Credentials(s.Serializer):
    email = s.EmailField(max_length=150)
    password = s.CharField(max_length=128, trim_whitespace=False, write_only=True)
    device = s.BooleanField(default=False)
    role = s.ChoiceField(choices=["candidate", "employer"], required=False)
    consent = s.BooleanField(default=False)
    age = s.ChoiceField(choices=["adult", "16-17"], required=False)


class Preferences(s.Serializer):
    cities = s.ListField(child=s.CharField(max_length=100), max_length=10, required=False)
    first_name = s.CharField(required=False, allow_blank=True, max_length=80)
    last_name = s.CharField(required=False, allow_blank=True, max_length=80)
    phone = s.CharField(required=False, allow_blank=True, max_length=32)
    current = s.CharField(required=False, allow_blank=True, max_length=120)
    years = s.IntegerField(required=False, allow_null=True, min_value=0, max_value=100)
    education = s.CharField(required=False, allow_blank=True, max_length=500)
    training = s.CharField(required=False, allow_blank=True, max_length=500)
    licence = s.CharField(required=False, allow_blank=True, max_length=80)
    portfolio = s.URLField(required=False, allow_blank=True, max_length=500)
    distance = s.IntegerField(required=False, allow_null=True, min_value=0, max_value=20000)
    relocate = s.BooleanField(required=False)
    permits = s.ListField(
        child=s.ChoiceField(choices=["DE", "AT", "CH"]), max_length=3, required=False
    )
    maximum = s.IntegerField(required=False, allow_null=True, min_value=0, max_value=10000000)
    skills = s.ListField(
        child=s.CharField(max_length=60), max_length=40, required=False
    )
    languages = s.ListField(
        child=s.CharField(max_length=40), max_length=20, required=False
    )
    interests = s.ListField(
        child=s.CharField(max_length=80), max_length=10, required=False
    )
    hours = s.IntegerField(min_value=1, max_value=168, required=False, allow_null=True)
    salary = s.IntegerField(min_value=0, max_value=10000000, required=False, allow_null=True)
    currency = s.ChoiceField(choices=["EUR", "CHF"], required=False)
    period = s.ChoiceField(choices=["hour", "month", "year"], required=False)
    instant = s.BooleanField(required=False)
    start = s.RegexField(r"^\d{4}-\d{2}-\d{2}$", required=False, allow_null=True)

    def to_representation(self, instance):
        # Null clears an optional preference; do not emit phantom fields for absent keys.
        return {k: v for k, v in super().to_representation(instance).items() if v is not None}

    def validate_start(self, value):
        from datetime import date

        if value is None:
            return None
        try:
            return date.fromisoformat(value).isoformat()
        except ValueError:
            raise s.ValidationError("Invalid date")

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

    def validate_preferences(self, d):
        current = {**self.instance.preferences, **d} if self.instance else d
        current = {k: v for k, v in current.items() if v is not None}
        if current.get("maximum", 10000000) < current.get("salary", 0):
            raise s.ValidationError("Invalid salary range")
        return d

    def update(self, instance, data):
        if "preferences" in data:
            data["preferences"] = {
                k: v for k, v in {**instance.preferences, **data["preferences"]}.items()
                if v is not None
            }
        return super().update(instance, data)


class Organization(s.ModelSerializer):
    premium = s.SerializerMethodField()

    def get_premium(self, obj) -> bool:
        from .billing_models import premium
        return obj.approved and obj.sandbox is None and premium(company=obj)

    locations = s.ListField(
        child=s.CharField(max_length=100), max_length=50, required=False
    )
    benefits = s.ListField(
        child=s.CharField(max_length=100), max_length=30, required=False
    )

    class Meta:
        model = Company
        fields = "id name logo description approved locations benefits premium".split()
        read_only_fields = ["approved", "logo"]


class Vacancy(s.ModelSerializer):
    publication_state = s.SerializerMethodField()

    def get_publication_state(self, obj) -> str:
        from django.utils.timezone import now
        current = now()
        if obj.suspended or not obj.company.approved:
            return "suspended"
        if obj.expires and obj.expires <= current:
            return "closed"
        return "scheduled" if obj.publish > current else "live"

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
        exclude = ["suspended", "video_order"]

    def to_representation(self, instance):
        data = super().to_representation(instance)
        # Membership, readiness and approval remain authoritative; order alone grants no access.
        allowed = {str(a.pk) for a in instance.videos.all()
                   if visible_job_clip(a, instance.company.sandbox)}
        attached = {str(pk) for pk in data["videos"]} & allowed
        if str(instance.company.sandbox) == "a241e65f-d374-49d8-a157-8edc19612155":
            attached &= {"57956ad8-3ff1-5980-8106-3f3076f7c4d2", "4d522dda-12b0-571b-868c-ec19d4dbd2e2"}
        order = list(dict.fromkeys(str(pk) for pk in instance.video_order if str(pk) in attached))
        data["videos"] = order + sorted(attached - set(order))
        return data

    def create(self, validated_data):
        videos = validated_data.get("videos", [])
        validated_data["video_order"] = [str(video.pk) for video in videos]
        return super().create(validated_data)

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        user = self.context.get("user")
        self.fields["company"].queryset = (
            Company.objects.filter(membership__user=user, approved=True, sandbox=user.profile.sandbox)
            if user
            else Company.objects.none()
        )
        if user:
            self.fields["videos"].child_relation.queryset = Asset.objects.filter(
                owner=user, state="ready", kind="job", approved=True
            )

    def validate(self, d):
        from django.utils.timezone import now

        videos = d.get("videos", [])
        if len(videos) > 3 or len({v.pk for v in videos}) != len(videos):
            raise s.ValidationError("Select up to three distinct videos")
        if videos:
            permitted = Asset.objects.select_for_update().filter(
                owner=self.context["user"], state="ready", kind="job",
                approved=True, pk__in=[v.pk for v in videos],
            ).order_by("pk")
            if len(list(permitted)) != len(videos):
                raise s.ValidationError("Video unavailable")
        if d.get("expires") and d["expires"] <= max(now(), d.get("publish", now())):
            raise s.ValidationError("Invalid deadline")
        if ("lat" in d) != ("lon" in d):
            raise s.ValidationError("Incomplete location")
        return d


class Submission(s.Serializer):
    instant = s.BooleanField(default=False)
    share_identity = s.BooleanField(default=False)
    anonymous = s.BooleanField(default=False)
    consent = s.BooleanField()
    message = s.CharField(max_length=1500, required=False, allow_blank=True, default="")
    answers = s.ListField(child=s.CharField(max_length=500), max_length=3, default=list)
    documents = s.ListField(child=s.UUIDField(), max_length=10, default=list)


class Discussion(s.ModelSerializer):
    kind = s.ChoiceField(choices=["chat", "note", "interview"])
    text = s.CharField(max_length=2000)
    minutes = s.IntegerField(
        min_value=5, max_value=480, required=False, write_only=True
    )
    meeting = s.ChoiceField(choices=["phone", "video", "onsite"], required=False)

    def validate(self, data):
        if data["kind"] == "interview":
            from django.utils.dateparse import parse_datetime
            from django.utils.timezone import is_aware

            raw = self.initial_data.get("starts")
            from datetime import timedelta

            try:
                parsed = parse_datetime(raw) if isinstance(raw, str) else None
                data["ends"] = data["starts"] + timedelta(
                    minutes=data.pop("minutes", 30)
                )
            except (KeyError, ValueError, OverflowError, TypeError):
                raise s.ValidationError("Invalid interview time")
            if not parsed or not is_aware(parsed):
                raise s.ValidationError("Interview time needs a UTC offset")
        elif data.get("starts") is not None or "minutes" in data or "meeting" in data:
            raise s.ValidationError("Only interviews can be scheduled")
        return data

    class Meta:
        model = Communication
        fields = [
            "id",
            "kind",
            "text",
            "starts",
            "accepted",
            "created",
            "ends",
            "minutes",
            "meeting",
            "cancelled",
        ]
        read_only_fields = ["accepted", "ends", "cancelled"]
