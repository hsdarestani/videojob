from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("jobs", "0008_community")]
    operations = [
        migrations.AddField(
            model_name="programme",
            name="fair",
            field=models.ForeignKey(
                "jobs.programme", models.CASCADE, null=True, blank=True,
                related_name="booths",
            ),
        ),
        migrations.AddField(
            model_name="programme",
            name="provider",
            field=models.URLField(null=True, blank=True, max_length=500),
        ),
    ]
