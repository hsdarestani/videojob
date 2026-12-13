from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("jobs", "0021_production")]
    operations = [
        migrations.AddField(
            model_name="job", name="video_order",
            field=models.JSONField(default=list, blank=True),
        ),
    ]
