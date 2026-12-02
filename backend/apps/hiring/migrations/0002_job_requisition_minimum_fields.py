from django.db import migrations, models


def carry_over(apps, schema_editor):
    """Map the old request fields onto the new ones for any existing rows."""
    JobRequest = apps.get_model("hiring", "JobRequest")
    for r in JobRequest.objects.all():
        r.job_summary = r.job_description
        r.key_responsibilities = r.job_description
        r.skills_technical = r.required_skills
        r.experience_min = int(r.minimum_experience)
        r.experience_max = int(r.minimum_experience) + 2
        r.minimum_education = "graduate"
        r.job_type = "internship" if r.job_type == "intern" else r.job_type
        r.salary_period = "per_year"
        r.save()


class Migration(migrations.Migration):

    dependencies = [
        ("hiring", "0001_initial"),
    ]

    operations = [
        migrations.RenameField("jobrequest", "positions", "openings"),
        migrations.RenameField("jobrequest", "employment_type", "job_type"),
        migrations.RenameField("jobrequest", "work_location", "location"),
        migrations.AlterField(
            "jobrequest",
            "job_type",
            models.CharField(
                max_length=20,
                choices=[
                    ("full_time", "Full-time"),
                    ("part_time", "Part-time"),
                    ("contract", "Contract"),
                    ("internship", "Internship"),
                ],
            ),
        ),
        migrations.AddField(
            "jobrequest",
            "experience_level",
            models.CharField(
                max_length=20,
                default="mid",
                choices=[
                    ("fresher", "Fresher"),
                    ("junior", "Junior"),
                    ("mid", "Mid"),
                    ("senior", "Senior"),
                    ("lead", "Lead"),
                ],
            ),
            preserve_default=False,
        ),
        migrations.AddField(
            "jobrequest", "experience_min", models.PositiveSmallIntegerField(default=0), preserve_default=False
        ),
        migrations.AddField(
            "jobrequest", "experience_max", models.PositiveSmallIntegerField(default=0), preserve_default=False
        ),
        migrations.AddField(
            "jobrequest",
            "minimum_education",
            models.CharField(
                max_length=20,
                default="graduate",
                choices=[
                    ("12th", "12th"),
                    ("diploma", "Diploma"),
                    ("graduate", "Graduate"),
                    ("post_graduate", "Post-graduate"),
                    ("phd", "PhD"),
                ],
            ),
            preserve_default=False,
        ),
        migrations.AddField("jobrequest", "skills_technical", models.JSONField(default=list)),
        migrations.AddField("jobrequest", "skills_soft", models.JSONField(default=list)),
        migrations.AddField(
            "jobrequest", "job_summary", models.TextField(default=""), preserve_default=False
        ),
        migrations.AddField(
            "jobrequest", "key_responsibilities", models.TextField(default=""), preserve_default=False
        ),
        migrations.AddField(
            "jobrequest",
            "salary_period",
            models.CharField(
                max_length=10,
                default="per_year",
                choices=[("per_month", "Per month"), ("per_year", "Per year")],
            ),
        ),
        migrations.AddField("jobrequest", "benefits", models.JSONField(default=list, blank=True)),
        migrations.AddField(
            "jobrequest",
            "benefits_other",
            models.CharField(max_length=200, blank=True, default=""),
            preserve_default=False,
        ),
        migrations.AlterField(
            "jobrequest",
            "salary_min",
            models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True),
        ),
        migrations.AlterField(
            "jobrequest",
            "salary_max",
            models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True),
        ),
        migrations.RunPython(carry_over, migrations.RunPython.noop),
        migrations.RemoveField("jobrequest", "hiring_manager"),
        migrations.RemoveField("jobrequest", "hiring_type"),
        migrations.RemoveField("jobrequest", "priority"),
        migrations.RemoveField("jobrequest", "target_joining_date"),
        migrations.RemoveField("jobrequest", "job_description"),
        migrations.RemoveField("jobrequest", "required_skills"),
        migrations.RemoveField("jobrequest", "minimum_experience"),
        migrations.RemoveField("jobrequest", "education_qualification"),
        migrations.RemoveField("jobrequest", "business_justification"),
    ]
