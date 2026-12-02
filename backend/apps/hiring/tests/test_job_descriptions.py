"""Job description endpoints: save, read, generate (AI draft), permissions and tenancy."""

from unittest import mock

from ..jd_agent import JDGenerationError
from ..models import JobDescription
from .base import HiringTestCase
from .fakes import good_draft


class JobDescriptionApiTests(HiringTestCase):
    def setUp(self):
        super().setUp()
        self.jd_url = f"{self.url}job-description/"
        self.payload = {
            "title": "Backend Engineer",
            "overview": "Build APIs.",
            "responsibilities": ["Design services", " Review code ", "Design services"],
            "required_qualifications": ["3+ years"],
            "skills": ["Python"],
            "source": "ai",
        }

    def test_ta_saves_then_replaces_the_job_description(self):
        self.login("ta@acme.test")
        res = self.client.put(self.jd_url, self.payload, format="json")
        self.assertEqual(res.status_code, 201, res.content)
        self.assertEqual(res.data["responsibilities"], ["Design services", "Review code"])  # trimmed, de-duplicated
        self.assertEqual(res.data["source"], "ai")
        self.assertEqual(res.data["created_by_name"], "TA User")

        res = self.client.put(
            self.jd_url, {**self.payload, "title": "Senior Backend Engineer", "source": "manual"}, format="json"
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(JobDescription.objects.count(), 1)
        self.assertEqual(res.data["source"], "manual")

    def test_job_request_exposes_its_job_description(self):
        self.login("ta@acme.test")
        self.assertIsNone(self.client.get(self.url).data["job_description"])
        self.client.put(self.jd_url, self.payload, format="json")
        self.assertEqual(self.client.get(self.url).data["job_description"]["title"], "Backend Engineer")
        self.assertEqual(self.client.get(self.jd_url).status_code, 200)

    def test_get_is_404_before_creation(self):
        self.login("ta@acme.test")
        self.assertEqual(self.client.get(self.jd_url).status_code, 404)

    def test_validation(self):
        self.login("ta@acme.test")
        res = self.client.put(self.jd_url, {**self.payload, "responsibilities": [" "], "title": " "}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("responsibilities", res.data["errors"])
        self.assertIn("title", res.data["errors"])

    def test_only_ta_can_write_or_generate_but_admin_can_read(self):
        for email in ["admin@acme.test", "int@acme.test", "emp@acme.test"]:
            self.login(email)
            self.assertEqual(self.client.put(self.jd_url, self.payload, format="json").status_code, 403, email)
            self.assertEqual(self.client.post(f"{self.jd_url}generate/").status_code, 403, email)
        self.login("ta@acme.test")
        self.client.put(self.jd_url, self.payload, format="json")
        self.login("admin@acme.test")
        self.assertEqual(self.client.get(self.jd_url).status_code, 200)
        self.login("emp@acme.test")
        self.assertEqual(self.client.get(self.jd_url).status_code, 403)

    def test_other_organization_cannot_touch_it(self):
        self.login("admin@beta.test")
        self.assertEqual(self.client.get(self.jd_url).status_code, 404)

    def test_generate_returns_a_draft_and_saves_nothing(self):
        self.login("ta@acme.test")
        draft = {**good_draft().model_dump(), "warnings": [], "attempts": 1}
        with mock.patch("apps.hiring.views.generate_job_description", return_value=draft) as gen:
            res = self.client.post(f"{self.jd_url}generate/")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data["title"], "Backend Engineer")
        self.assertEqual(gen.call_args.args[0].id, self.job_request.id)
        self.assertEqual(JobDescription.objects.count(), 0)

    def test_generate_surfaces_agent_errors_as_503(self):
        self.login("ta@acme.test")
        with mock.patch("apps.hiring.views.generate_job_description", side_effect=JDGenerationError("AI is down")):
            res = self.client.post(f"{self.jd_url}generate/")
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.data["detail"], "AI is down")
