import uuid

from django.conf import settings
from django.db import models

from apps.organizations.models import Membership, Organization


class EmploymentType(models.TextChoices):
    FULL_TIME = "full_time", "Full-Time"
    CONTRACT = "contract", "Contract"
    INTERN = "intern", "Intern"


class WorkMode(models.TextChoices):
    ONSITE = "onsite", "Onsite"
    HYBRID = "hybrid", "Hybrid"
    REMOTE = "remote", "Remote"


class HiringType(models.TextChoices):
    NEW = "new", "New Hiring"
    BACKFILL = "backfill", "Backfill"
    REPLACEMENT = "replacement", "Replacement"


class Priority(models.TextChoices):
    HIGH = "high", "High"
    MEDIUM = "medium", "Medium"
    LOW = "low", "Low"


class JobRequest(models.Model):
    """A hiring request raised by an Organization Admin and visible to TA.

    Fields follow the "Minimum Mandatory Fields for New Hiring" specification.
    """

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="job_requests")
    number = models.PositiveIntegerField(editable=False)
    raised_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, on_delete=models.PROTECT, related_name="job_requests_raised"
    )

    # 1. Position information
    job_title = models.CharField(max_length=150)
    department = models.CharField(max_length=120)
    hiring_manager = models.ForeignKey(Membership, on_delete=models.PROTECT, related_name="+")
    positions = models.PositiveIntegerField()
    employment_type = models.CharField(max_length=20, choices=EmploymentType.choices)
    work_mode = models.CharField(max_length=20, choices=WorkMode.choices)
    work_location = models.CharField(max_length=150)

    # 2. Hiring details
    hiring_type = models.CharField(max_length=20, choices=HiringType.choices)
    priority = models.CharField(max_length=10, choices=Priority.choices)
    target_joining_date = models.DateField()

    # 3. Candidate requirements
    job_description = models.TextField()
    required_skills = models.JSONField(default=list)
    minimum_experience = models.DecimalField(max_digits=4, decimal_places=1)
    education_qualification = models.CharField(max_length=150)

    # 4. Compensation (annual)
    salary_min = models.DecimalField(max_digits=12, decimal_places=2)
    salary_max = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="INR")

    # 5. Business justification
    business_justification = models.TextField()

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        constraints = [
            models.UniqueConstraint(fields=["organization", "number"], name="unique_request_number_per_org")
        ]

    @property
    def reference(self) -> str:
        return f"REQ-{self.number:04d}"

    def __str__(self):
        return f"{self.reference} {self.job_title}"
