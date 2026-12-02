"""Job request fields, edit rules, and role/tenant authorization."""

from decimal import Decimal

from rest_framework import status

from ..serializers import REQUIRED_FIELDS
from .base import HiringTestCase


class JobRequestTests(HiringTestCase):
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
                salary_min="80000",
                salary_max="120000",
                salary_period="per_month",
                currency="inr",
                benefits=["health_insurance", "pf", "pf"],
                benefits_other="Gym",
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
