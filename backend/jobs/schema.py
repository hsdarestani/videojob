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
    job_id = s.IntegerField()
    company = s.CharField()
    anonymous = s.BooleanField()
    profile = s.DictField()
    message = s.CharField()
    documents = s.ListField(child=s.UUIDField())
    intro = s.UUIDField(allow_null=True)
    questions = s.ListField(child=s.CharField())
    answers = s.ListField(child=s.CharField())
    history = s.ListField(child=s.DictField())


class Toggle(s.Serializer):
    video = s.UUIDField(required=False)
    enabled = s.BooleanField(default=True)
    folder = s.CharField(required=False)
    reason = s.CharField(required=False)


class VideoStyle(s.Serializer):
    template = s.ChoiceField(choices=["plain", "night", "sun"])
    framing = s.ChoiceField(choices=["fit", "fill"], required=False)
    placement = s.ChoiceField(choices=["template", "top", "bottom"], required=False)


class EditRecipe(VideoStyle):
    source = s.ChoiceField(choices=["clip", "still"])
    muted = s.BooleanField(required=False)
    caption = s.RegexField(r"^[^\x00-\x1f\x7f]+$", allow_blank=True, max_length=23)
    start = s.DecimalField(max_digits=5, decimal_places=2, min_value=0, max_value=179)
    end = s.DecimalField(max_digits=5, decimal_places=2, min_value=1, max_value=180)
    licensed = s.BooleanField()
    reviewed = s.BooleanField()

    def validate(self, data):
        if not (data["licensed"] and data["reviewed"]) or data["end"] - data["start"] < 1:
            raise s.ValidationError("Review and license at least one second")
        if data["source"] == "still" and (data["start"] or data["end"] > 15 or not data["caption"]):
            raise s.ValidationError("Still cards require text and 1–15 seconds")
        for key in ["start", "end"]:
            data[key] = float(data[key])
        return data


class Upload(s.Serializer):
    recipe = s.JSONField(required=False)
    kind = s.ChoiceField(choices=["job", "intro", "cv", "certificate", "logo", "photo"])
    file = s.FileField()


class StoryRecipe(VideoStyle):
    captions = s.ListField(
        child=s.RegexField(r"^[^\x00-\x1f\x7f]+$", allow_blank=True, max_length=23),
        min_length=2, max_length=6,
    )
    seconds = s.IntegerField(min_value=2, max_value=6)
    licensed = s.BooleanField()
    reviewed = s.BooleanField()

    def validate(self, data):
        if not (data["licensed"] and data["reviewed"]) or not any(data["captions"]):
            raise s.ValidationError("Review and license all scenes and add a title")
        return data


class StoryUpload(s.Serializer):
    recipe = s.JSONField()
    images = s.ListField(child=s.FileField(), min_length=2, max_length=6)


class CandidateAlias(s.Serializer):
    alias = s.CharField()


class SandboxRole(s.Serializer):
    role = s.ChoiceField(choices=["candidate", "employer"])
    device = s.BooleanField(required=False, write_only=True)
    token = s.CharField(required=False, read_only=True)
