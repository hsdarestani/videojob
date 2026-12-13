from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("jobs", "0022_video_order")]
    operations = [
        migrations.AddField(
            model_name="postingcredit", name="refunded",
            field=models.DateTimeField(null=True),
        ),
        migrations.CreateModel(
            name="PaymentState",
            fields=[
                ("payment", models.CharField(max_length=128, primary_key=True, serialize=False)),
                ("refunded", models.DateTimeField(null=True)),
            ],
        ),
    ]
