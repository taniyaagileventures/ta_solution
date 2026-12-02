"""Shared fixtures for the hiring tests."""

from django.contrib.auth import get_user_model
from rest_framework.test import APITestCase

from apps.organizations.models import Membership, Organization, Role

from ..models import Education, ExperienceLevel, JobRequest, JobType, WorkMode

User = get_user_model()


class HiringTestCase(APITestCase):
    """Two organizations, one user per role in the first, and a job request raised by its admin."""

    def setUp(self):
        self.org = Organization.objects.create(name="Acme Corp", slug="acme-corp")
        self.other_org = Organization.objects.create(name="Beta Corp", slug="beta-corp")

        self.admin = self._make_member("admin@acme.test", "Admin User", self.org, Role.ORG_ADMIN)
        self.ta = self._make_member("ta@acme.test", "TA User", self.org, Role.TA)
        self.interviewer = self._make_member("int@acme.test", "Interviewer User", self.org, Role.INTERVIEWER)
        self.employee = self._make_member("emp@acme.test", "Employee User", self.org, Role.EMPLOYEE)
        self.other_admin = self._make_member("admin@beta.test", "Beta Admin", self.other_org, Role.ORG_ADMIN)

        self.job_request = JobRequest.objects.create(
            organization=self.org,
            number=1,
            raised_by=self.admin,
            job_title="Backend Engineer",
            department="Engineering",
            job_type=JobType.FULL_TIME,
            work_mode=WorkMode.HYBRID,
            location="Bengaluru",
            openings=2,
            experience_level=ExperienceLevel.MID,
            experience_min=3,
            experience_max=6,
            minimum_education=Education.GRADUATE,
            skills_technical=["Python", "Django"],
            skills_soft=["Communication"],
            job_summary="Build APIs.",
            key_responsibilities="Design services\nReview code",
        )
        self.url = f"/api/job-requests/{self.job_request.id}/"

    def _make_member(self, email, full_name, org, role):
        user = User.objects.create_user(email=email, password="Password123!", full_name=full_name)
        Membership.objects.create(user=user, organization=org, role=role)
        return user

    def _payload(self, **overrides):
        payload = {
            "job_title": "Senior Backend Engineer",
            "department": "Platform",
            "job_type": JobType.CONTRACT,
            "work_mode": WorkMode.REMOTE,
            "location": "Remote India",
            "openings": 3,
            "experience_level": ExperienceLevel.SENIOR,
            "experience_min": 5,
            "experience_max": 9,
            "minimum_education": Education.POST_GRADUATE,
            "skills_technical": ["Python", "Django", "PostgreSQL"],
            "skills_soft": ["Leadership", "Teamwork"],
            "job_summary": "Design and scale backend services.",
            "key_responsibilities": "Own the API\nMentor engineers",
        }
        payload.update(overrides)
        return payload

    def login(self, email: str) -> None:
        self.client.force_authenticate(User.objects.get(email=email))
