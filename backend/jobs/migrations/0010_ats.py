from django.conf import settings
from django.db import migrations, models as m


def base():
    return [
        ("id", m.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
        ("created", m.DateTimeField(auto_now_add=True)),
        ("author", m.ForeignKey(settings.AUTH_USER_MODEL, on_delete=m.SET_NULL, null=True)),
    ]


class Migration(migrations.Migration):
    dependencies = [
        migrations.swappable_dependency(settings.AUTH_USER_MODEL),
        ("jobs", "0009_programme_sessions"),
    ]
    operations = [
        migrations.CreateModel(
            name="ReviewRevision",
            fields=base() + [
                ("application", m.ForeignKey("jobs.application", on_delete=m.CASCADE)),
                ("document", m.ForeignKey("jobs.asset", on_delete=m.CASCADE, null=True)),
                ("text", m.CharField(max_length=2000)),
            ],
        ),
        migrations.CreateModel(
            name="SpendRevision",
            fields=base() + [
                ("job", m.ForeignKey("jobs.job", on_delete=m.CASCADE)),
                ("amount", m.DecimalField(max_digits=12, decimal_places=2)),
                ("currency", m.CharField(max_length=3)),
            ],
        ),
    ]
