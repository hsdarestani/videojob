from django.db import migrations, models as m
import uuid


class Migration(migrations.Migration):
    dependencies = [("jobs", "0010_ats")]
    operations = [
        migrations.CreateModel(
            name="Subscription",
            fields=[
                ("created", m.DateTimeField(auto_now_add=True)),
                ("id", m.UUIDField(primary_key=True, default=uuid.uuid4, editable=False, serialize=False)),
                ("candidate", m.ForeignKey(to="jobs.profile", on_delete=m.CASCADE, null=True)),
                ("company", m.ForeignKey(to="jobs.company", on_delete=m.CASCADE, null=True)),
                ("price", m.CharField(max_length=128)),
                ("provider_ref", m.CharField(max_length=128, unique=True, null=True)),
                ("paid_until", m.DateTimeField(null=True)),
                ("ended", m.BooleanField(default=False)),
            ],
            options={"constraints": [
                m.CheckConstraint(
                    condition=(m.Q(candidate=None, company__isnull=False)
                               | m.Q(company=None, candidate__isnull=False)),
                    name="single_billing_account",
                )
            ]},
        ),
        migrations.CreateModel(
            name="BillingEvent",
            fields=[
                ("id", m.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("created", m.DateTimeField(auto_now_add=True)),
                ("subscription", m.ForeignKey(to="jobs.subscription", on_delete=m.CASCADE)),
                ("event", m.CharField(max_length=128, unique=True)),
                ("invoice", m.CharField(max_length=128, unique=True, null=True)),
                ("amount_minor", m.PositiveBigIntegerField(null=True)),
                ("currency", m.CharField(max_length=3, blank=True)),
                ("hosted", m.URLField(max_length=2048, blank=True)),
            ],
            options={"abstract": False},
        ),
    ]
