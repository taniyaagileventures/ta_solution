from decimal import Decimal

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.organizations.models import Membership, Organization, Role

from .models import Education, ExperienceLevel, JobRequest, JobType, WorkMode
from .serializers import REQUIRED_FIELDS

User = get_user_model()


class JobRequestTests(APITestCase):
    """Job requisition fields, edit rules, and role/tenant authorization."""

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

    # --- creating ---------------------------------------------------------

    def test_admin_creates_request_with_only_required_fields(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post("/api/job-requests/", self._payload(), format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["reference"], "REQ-0002")
        self.assertIsNone(res.data["salary_min"])
        self.assertEqual(res.data["benefits"], [])

    def test_all_required_fields_are_enforced(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post("/api/job-requests/", {}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(set(res.data["errors"]), set(REQUIRED_FIELDS))

    def test_optional_salary_and_benefits_are_saved(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(
            "/api/job-requests/",
            self._payload(
                salary_min="80000", salary_max="120000", salary_period="per_month", currency="inr",
                benefits=["health_insurance", "pf", "pf"], benefits_other="Gym",
            ),
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data["salary_period"], "per_month")
        self.assertEqual(res.data["currency"], "INR")
        self.assertEqual(res.data["benefits"], ["health_insurance", "pf"])
        self.assertEqual(res.data["benefits_other"], "Gym")

    def test_validation_rules(self):
        self.client.force_authenticate(user=self.admin)
        cases = {
            "openings": self._payload(openings=0),
            "experience_max": self._payload(experience_min=5, experience_max=2),
            "salary_max": self._payload(salary_min="200", salary_max="100"),
            "salary_min": self._payload(salary_max="100"),
            "skills_soft": self._payload(skills_soft=["  "]),
            "job_title": self._payload(job_title="   "),
            "job_type": self._payload(job_type="freelance"),
            "benefits": self._payload(benefits=["yacht"]),
        }
        for field, payload in cases.items():
            res = self.client.post("/api/job-requests/", payload, format="json")
            self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST, field)
            self.assertIn(field, res.data["errors"], field)

    # --- reading and authorization ---------------------------------------

    def test_org_admin_and_ta_can_list_and_retrieve_job_requests(self):
        for user in (self.admin, self.ta):
            self.client.force_authenticate(user=user)
            list_res = self.client.get("/api/job-requests/")
            self.assertEqual(list_res.status_code, status.HTTP_200_OK)
            self.assertEqual(len(list_res.data), 1)
            detail_res = self.client.get(self.url)
            self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
            self.assertEqual(detail_res.data["reference"], "REQ-0001")

    def test_other_roles_cannot_view_or_create(self):
        for user in (self.interviewer, self.employee):
            self.client.force_authenticate(user=user)
            self.assertEqual(self.client.get("/api/job-requests/").status_code, status.HTTP_403_FORBIDDEN)
        self.client.force_authenticate(user=self.ta)
        res = self.client.post("/api/job-requests/", self._payload(), format="json")
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_other_organization_cannot_see_or_edit(self):
        self.client.force_authenticate(user=self.other_admin)
        self.assertEqual(self.client.get("/api/job-requests/").data, [])
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_404_NOT_FOUND)
        res = self.client.patch(self.url, {"job_title": "Cross-tenant"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    # --- editing ----------------------------------------------------------

    def test_org_admin_can_patch_and_put_job_request(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.patch(self.url, {"job_title": "Staff Engineer", "openings": 4}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["job_title"], "Staff Engineer")
        self.assertEqual(res.data["openings"], 4)
        self.assertEqual(res.data["reference"], "REQ-0001")

        res = self.client.put(self.url, self._payload(), format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["job_title"], "Senior Backend Engineer")
        self.job_request.refresh_from_db()
        self.assertEqual(self.job_request.organization_id, self.org.id)
        self.assertEqual(self.job_request.raised_by_id, self.admin.id)

    def test_partial_patch_validates_ranges_against_existing_instance(self):
        self.client.force_authenticate(user=self.admin)
        bad = self.client.patch(self.url, {"experience_max": 1}, format="json")  # existing min is 3
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("experience_max", bad.data["errors"])

        self.client.patch(self.url, {"salary_min": "100", "salary_max": "200"}, format="json")
        bad = self.client.patch(self.url, {"salary_max": "50"}, format="json")
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        ok = self.client.patch(self.url, {"salary_max": "300"}, format="json")
        self.assertEqual(Decimal(ok.data["salary_max"]), Decimal("300"))

    def test_non_admin_roles_cannot_edit_job_request(self):
        for user in (self.ta, self.interviewer, self.employee):
            self.client.force_authenticate(user=user)
            res = self.client.patch(self.url, {"job_title": "Hacked"}, format="json")
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)


class OrganizationVisibilityTests(APITestCase):
    """Organization settings, roles, and employees are admin-only."""

    def setUp(self):
        org = Organization.objects.create(name="Acme", slug="acme")
        self.users = {}
        for role in Role.values:
            u = User.objects.create_user(email=f"{role}@acme.test", password="Password123!", full_name=role)
            Membership.objects.create(user=u, organization=org, role=role)
            self.users[role] = u

    def test_organization_endpoint_is_admin_only(self):
        for role, user in self.users.items():
            self.client.force_authenticate(user=user)
            expected = status.HTTP_200_OK if role == Role.ORG_ADMIN else status.HTTP_403_FORBIDDEN
            self.assertEqual(self.client.get("/api/organization/").status_code, expected, role)

    def test_roles_endpoint_is_admin_only(self):
        self.client.force_authenticate(user=self.users[Role.ORG_ADMIN])
        res = self.client.get("/api/roles/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 4)
        self.assertTrue(all(r["member_count"] == 1 for r in res.data))

        for role in (Role.TA, Role.INTERVIEWER, Role.EMPLOYEE):
            self.client.force_authenticate(user=self.users[role])
            self.assertEqual(self.client.get("/api/roles/").status_code, status.HTTP_403_FORBIDDEN, role)

    def test_employees_endpoint_is_admin_only(self):
        self.client.force_authenticate(user=self.users[Role.ORG_ADMIN])
        list_res = self.client.get("/api/employees/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_res.data), 4)
        detail_url = f"/api/employees/{self.users[Role.EMPLOYEE].membership.id}/"
        self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_200_OK)

        for role in (Role.TA, Role.INTERVIEWER, Role.EMPLOYEE):
            self.client.force_authenticate(user=self.users[role])
            self.assertEqual(self.client.get("/api/employees/").status_code, status.HTTP_403_FORBIDDEN, role)
            self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_403_FORBIDDEN, role)
