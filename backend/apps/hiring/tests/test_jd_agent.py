"""The LangGraph job-description agent, exercised with a fake LLM (no network)."""

from decimal import Decimal

from django.test import override_settings

from .. import jd_agent
from ..jd_agent import JDGenerationError, generate_job_description
from .base import HiringTestCase
from .fakes import FakeLLM, good_draft


class JDAgentTests(HiringTestCase):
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
            "Acme Corp",
            "Backend Engineer",
            "Engineering",
            "Full-time",
            "Hybrid",
            "Bengaluru",
            "Openings: 2",
            "3 to 6 years",
            "Graduate",
            "Python, Django",
            "Communication",
            "Build APIs.",
            "Design services",
            "Review code",
            "Salary range: NOT PROVIDED",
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
