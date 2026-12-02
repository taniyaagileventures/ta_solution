"""Test doubles for the job-description agent."""

from ..jd_agent import JDDraft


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
