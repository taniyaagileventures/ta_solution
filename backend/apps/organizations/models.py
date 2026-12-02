import uuid

from django.conf import settings
from django.db import models
from django.utils.text import slugify


class Role(models.TextChoices):
    ORG_ADMIN = "org_admin", "Organization Admin"
    TA = "ta", "Talent Acquisition"
    INTERVIEWER = "interviewer", "Interviewer"
    EMPLOYEE = "employee", "Employee"


class Organization(models.Model):
    """A tenant. Every organization-scoped record hangs off this."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150)
    slug = models.SlugField(max_length=170, unique=True)
    industry = models.CharField(max_length=100, blank=True)
    is_active = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return self.name

    @classmethod
    def unique_slug(cls, name: str) -> str:
        base = slugify(name)[:150] or "org"
        slug, n = base, 2
        while cls.objects.filter(slug=slug).exists():
            slug = f"{base}-{n}"
            n += 1
        return slug


class Membership(models.Model):
    """Links a user to exactly one organization with one role (an employee record)."""

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="membership"
    )
    organization = models.ForeignKey(
        Organization, on_delete=models.CASCADE, related_name="memberships"
    )
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.EMPLOYEE)
    job_title = models.CharField(max_length=120, blank=True)
    department = models.CharField(max_length=120, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["user__full_name"]

    def __str__(self):
        return f"{self.user.email} @ {self.organization.name} ({self.role})"
