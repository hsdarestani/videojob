from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("jobs", "0023_payment_refunds")]
    operations = [
        migrations.AddField(model_name="asset", name="moderation_note",
                            field=models.CharField(max_length=1000, blank=True)),
        migrations.AddField(model_name="asset", name="appeal",
                            field=models.CharField(max_length=1000, blank=True)),
        migrations.AddField(model_name="audit", name="reason",
                            field=models.CharField(max_length=1000, blank=True)),
    ]
