"""Tests for the AI job-description agent (with a fake LLM) and the job-description endpoints."""

from decimal import Decimal
from unittest import mock

from django.contrib.auth import get_user_model
from django.test import override_settings
from rest_framework.test import APITestCase

from . import jd_agent
from . import tests as base
from .jd_agent import JDDraft, JDGenerationError, generate_job_description
from .models import JobDescription

User = get_user_model()


def good_draft(**overrides):
    data = dict(
        title="Backend Engineer",
        overview="Build and scale the APIs behind our hiring platform.",
        responsibilities=["Design services", "Review code", "Own the API roadmap"],
        required_qualifications=["3-6 years of backend experience", "Graduate degree", "Python and Django"],
        preferred_qualifications=[],
        skills=["Python", "Django", "Communication"],
        compensation="",
        benefits=[],
        additional_info="Hybrid, Bengaluru. We are an equal opportunity employer.",
    )
    data.update(overrides)
    return JDDraft(**data)


class FakeLLM:
    """Stands in for ChatGroq: returns the queued drafts one per call and records the prompts it received."""

    def __init__(self, *drafts):
        self.drafts = list(drafts)
        self.calls = []

    def with_structured_output(self, schema):
        assert schema is JDDraft
        return self

    def invoke(self, messages):
        self.calls.append(messages)
        return self.drafts.pop(0) if len(self.drafts) > 1 else self.drafts[0]


class Fixture(APITestCase):
    """Same organization, users and job request as the job request tests."""

    setUp = base.JobRequestTests.setUp
    _make_member = base.JobRequestTests._make_member

    def _login(self, email):
        self.client.force_authenticate(User.objects.get(email=email))


class JDAgentTests(Fixture):
    def test_clean_draft_is_accepted_in_one_pass(self):
        out = generate_job_description(self.job_request, llm=FakeLLM(good_draft()))
        self.assertEqual(out["attempts"], 1)
        self.assertEqual(out["warnings"], [])
        self.assertEqual(out["title"], "Backend Engineer")

    def test_prompt_contains_every_input_of_the_request(self):
        llm = FakeLLM(good_draft())
        generate_job_description(self.job_request, llm=llm)
        human = llm.calls[0][1][1]
        for text in [
            "Acme Corp", "Backend Engineer", "Engineering", "Full-time", "Hybrid", "Bengaluru", "Openings: 2",
            "3 to 6 years", "Graduate", "Python, Django", "Communication", "Build APIs.", "Design services",
            "Review code", "Salary range: NOT PROVIDED",
        ]:
            self.assertIn(text, human)

    def test_review_loop_feeds_issues_back_and_recovers(self):
        bad = good_draft(
            skills=["Python"], compensation="INR 99", benefits=["Free lunch"], required_qualifications=["Strong coder"]
        )
        llm = FakeLLM(bad, good_draft())
        out = generate_job_description(self.job_request, llm=llm)
        self.assertEqual(out["attempts"], 2)
        self.assertEqual(out["warnings"], [])
        feedback = llm.calls[1][-1][1]
        self.assertIn("Django", feedback)  # skill dropped
        self.assertIn("experience range", feedback)  # experience missing
        self.assertIn("compensation", feedback)  # invented salary
        self.assertIn("benefits", feedback)  # invented benefits

    def test_gives_up_after_max_attempts_and_returns_warnings(self):
        out = generate_job_description(self.job_request, llm=FakeLLM(good_draft(skills=["Python"])))
        self.assertEqual(out["attempts"], jd_agent.MAX_ATTEMPTS)
        self.assertTrue(out["warnings"])

    def test_provided_salary_and_benefits_must_be_used(self):
        self.job_request.salary_min = Decimal("1000000")
        self.job_request.salary_max = Decimal("1500000")
        self.job_request.benefits = ["health_insurance"]
        req = jd_agent.request_to_dict(self.job_request)
        self.assertEqual(req["salary"], "INR 1,000,000 - 1,500,000 per year")
        issues = jd_agent.review_draft(req, good_draft().model_dump())
        self.assertTrue(any("benefits" in i for i in issues))

    @override_settings(GROQ_API_KEY="")
    def test_missing_api_key_is_a_clear_error(self):
        with self.assertRaises(JDGenerationError):
            generate_job_description(self.job_request)

    def test_llm_failure_becomes_a_safe_error(self):
        class Boom(FakeLLM):
            def invoke(self, messages):
                raise RuntimeError("secret internals")

        with self.assertRaises(JDGenerationError) as ctx:
            generate_job_description(self.job_request, llm=Boom())
        self.assertNotIn("secret", str(ctx.exception))


    def test_restricted_groq_account_is_reported_clearly(self):
        class Restricted(FakeLLM):
            def invoke(self, messages):
                raise RuntimeError("Error code: 400 - organization_restricted: Organization has been restricted.")

        with self.assertRaises(JDGenerationError) as ctx:
            generate_job_description(self.job_request, llm=Restricted())
        self.assertIn("restricted", str(ctx.exception))


class JobDescriptionApiTests(Fixture):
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
        self._login("ta@acme.test")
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
        self._login("ta@acme.test")
        self.assertIsNone(self.client.get(self.url).data["job_description"])
        self.client.put(self.jd_url, self.payload, format="json")
        self.assertEqual(self.client.get(self.url).data["job_description"]["title"], "Backend Engineer")
        self.assertEqual(self.client.get(self.jd_url).status_code, 200)

    def test_get_is_404_before_creation(self):
        self._login("ta@acme.test")
        self.assertEqual(self.client.get(self.jd_url).status_code, 404)

    def test_validation(self):
        self._login("ta@acme.test")
        res = self.client.put(self.jd_url, {**self.payload, "responsibilities": [" "], "title": " "}, format="json")
        self.assertEqual(res.status_code, 400)
        self.assertIn("responsibilities", res.data["errors"])
        self.assertIn("title", res.data["errors"])

    def test_only_ta_can_write_or_generate_but_admin_can_read(self):
        for email in ["admin@acme.test", "int@acme.test", "emp@acme.test"]:
            self._login(email)
            self.assertEqual(self.client.put(self.jd_url, self.payload, format="json").status_code, 403, email)
            self.assertEqual(self.client.post(f"{self.jd_url}generate/").status_code, 403, email)
        self._login("ta@acme.test")
        self.client.put(self.jd_url, self.payload, format="json")
        self._login("admin@acme.test")
        self.assertEqual(self.client.get(self.jd_url).status_code, 200)
        self._login("emp@acme.test")
        self.assertEqual(self.client.get(self.jd_url).status_code, 403)

    def test_other_organization_cannot_touch_it(self):
        self._login("admin@beta.test")
        self.assertEqual(self.client.get(self.jd_url).status_code, 404)

    def test_generate_returns_a_draft_and_saves_nothing(self):
        self._login("ta@acme.test")
        draft = {**good_draft().model_dump(), "warnings": [], "attempts": 1}
        with mock.patch("apps.hiring.views.generate_job_description", return_value=draft) as gen:
            res = self.client.post(f"{self.jd_url}generate/")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data["title"], "Backend Engineer")
        self.assertEqual(gen.call_args.args[0].id, self.job_request.id)
        self.assertEqual(JobDescription.objects.count(), 0)

    def test_generate_surfaces_agent_errors_as_503(self):
        self._login("ta@acme.test")
        with mock.patch("apps.hiring.views.generate_job_description", side_effect=JDGenerationError("AI is down")):
            res = self.client.post(f"{self.jd_url}generate/")
        self.assertEqual(res.status_code, 503)
        self.assertEqual(res.data["detail"], "AI is down")
