import uuid

from django.conf import settings
from django.db import models

from apps.organizations.models import Organization


class JobType(models.TextChoices):
    FULL_TIME = "full_time", "Full-time"
    PART_TIME = "part_time", "Part-time"
    CONTRACT = "contract", "Contract"
    INTERNSHIP = "internship", "Internship"


class WorkMode(models.TextChoices):
    ONSITE = "onsite", "Onsite"
    HYBRID = "hybrid", "Hybrid"
    REMOTE = "remote", "Remote"


class ExperienceLevel(models.TextChoices):
    FRESHER = "fresher", "Fresher"
    JUNIOR = "junior", "Junior"
    MID = "mid", "Mid"
    SENIOR = "senior", "Senior"
    LEAD = "lead", "Lead"


class Education(models.TextChoices):
    TWELFTH = "12th", "12th"
    DIPLOMA = "diploma", "Diploma"
    GRADUATE = "graduate", "Graduate"
    POST_GRADUATE = "post_graduate", "Post-graduate"
    PHD = "phd", "PhD"


class SalaryPeriod(models.TextChoices):
    PER_MONTH = "per_month", "Per month"
    PER_YEAR = "per_year", "Per year"


class Benefit(models.TextChoices):
    HEALTH_INSURANCE = "health_insurance", "Health insurance"
    PF = "pf", "PF"
    BONUS = "bonus", "Bonus"
    PAID_LEAVE = "paid_leave", "Paid leave"
    GRATUITY = "gratuity", "Gratuity"
    LEARNING_BUDGET = "learning_budget", "Learning budget"


class JobRequest(models.Model):
    """A job requisition raised by an Organization Admin and visible to TA.

    Fields follow the "Job Requisition Form: Minimum Fields" specification;
    fields 1-13 are required, salary (14) and benefits (15) are optional.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="job_requests")
    number = models.PositiveIntegerField(editable=False)
    raised_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="job_requests_raised"
    )

    job_title = models.CharField(max_length=150)  # 1
    department = models.CharField(max_length=120)  # 2
    job_type = models.CharField(max_length=20, choices=JobType.choices)  # 3
    work_mode = models.CharField(max_length=20, choices=WorkMode.choices)  # 4
    location = models.CharField(max_length=150)  # 5
    openings = models.PositiveIntegerField()  # 6
    experience_level = models.CharField(max_length=20, choices=ExperienceLevel.choices)  # 7
    experience_min = models.PositiveSmallIntegerField()  # 8
    experience_max = models.PositiveSmallIntegerField()  # 8
    minimum_education = models.CharField(max_length=20, choices=Education.choices)  # 9
    skills_technical = models.JSONField(default=list)  # 10
    skills_soft = models.JSONField(default=list)  # 11
    job_summary = models.TextField()  # 12
    key_responsibilities = models.TextField()  # 13

    salary_min = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)  # 14
    salary_max = models.DecimalField(max_digits=12, decimal_places=2, null=True, blank=True)  # 14
    salary_period = models.CharField(max_length=10, choices=SalaryPeriod.choices, default=SalaryPeriod.PER_YEAR)
    currency = models.CharField(max_length=3, default="INR")
    benefits = models.JSONField(default=list, blank=True)  # 15
    benefits_other = models.CharField(max_length=200, blank=True)  # 15

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [models.UniqueConstraint(fields=["organization", "number"], name="unique_request_number_per_org")]

    def __str__(self):
        return f"{self.reference} {self.job_title}"

    @property
    def reference(self) -> str:
        return f"REQ-{self.number:04d}"


class JDSource(models.TextChoices):
    AI = "ai", "Generated with AI"
    MANUAL = "manual", "Written manually"


class JDStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    PENDING_APPROVAL = "pending_approval", "Awaiting approval"
    CHANGES_REQUESTED = "changes_requested", "Changes requested"
    APPROVED = "approved", "Approved"
    PUBLISHED = "published", "Published"


class JobDescription(models.Model):
    """The job description Talent Acquisition prepares for a job request (one per request)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    job_request = models.OneToOneField(JobRequest, on_delete=models.CASCADE, related_name="job_description")
    title = models.CharField(max_length=150)
    overview = models.TextField()
    responsibilities = models.JSONField(default=list)
    required_qualifications = models.JSONField(default=list)
    preferred_qualifications = models.JSONField(default=list, blank=True)
    skills = models.JSONField(default=list, blank=True)
    compensation = models.CharField(max_length=300, blank=True)
    benefits = models.JSONField(default=list, blank=True)
    additional_info = models.TextField(blank=True)

    source = models.CharField(max_length=10, choices=JDSource.choices, default=JDSource.MANUAL)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="job_descriptions"
    )

    # Approval workflow: TA submits, the organization admin approves or asks for changes, TA publishes.
    status = models.CharField(max_length=20, choices=JDStatus.choices, default=JDStatus.DRAFT)
    submitted_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    submitted_at = models.DateTimeField(null=True, blank=True)
    reviewed_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    reviewed_at = models.DateTimeField(null=True, blank=True)
    review_feedback = models.TextField(blank=True)
    published_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL, related_name="+")
    published_at = models.DateTimeField(null=True, blank=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    def __str__(self):
        return f"JD for {self.job_request}"
