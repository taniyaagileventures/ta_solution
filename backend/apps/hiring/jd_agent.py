"""Job-description agent: a small LangGraph workflow that drafts a JD from a job request using Groq.

    draft -> review -> (issues found and attempts left?) -> yes -> draft (revise using the review feedback)
                                                         -> no  -> END

`draft` asks the LLM for a structured JD. `review` is deterministic: it checks the draft is faithful to the
request (every required skill and the experience range appear, no salary or benefits are invented).
Any problems are fed back to the LLM for another pass, up to MAX_ATTEMPTS.
"""

from __future__ import annotations

import logging
from typing import Any, TypedDict

from django.conf import settings
from langgraph.graph import END, START, StateGraph
from pydantic import BaseModel, Field

MAX_ATTEMPTS = 3
logger = logging.getLogger(__name__)


class JDGenerationError(Exception):
    """Raised with a message that is safe to show to the user."""


class JDDraft(BaseModel):
    """Structured job description produced by the LLM."""

    title: str = Field(description="Job title, as it would appear in a job posting.")
    overview: str = Field(description="2-4 sentence engaging summary of the role and its impact.")
    responsibilities: list[str] = Field(description="5-8 concrete responsibilities, each one sentence.")
    required_qualifications: list[str] = Field(
        description="Must-have qualifications: experience range, education and core technical skills."
    )
    preferred_qualifications: list[str] = Field(default_factory=list, description="Nice-to-have qualifications.")
    skills: list[str] = Field(description="Flat list of technical and soft skills.")
    compensation: str = Field(default="", description="Salary text ONLY if a salary range was provided, else ''.")
    benefits: list[str] = Field(default_factory=list, description="ONLY benefits that were provided, else [].")
    additional_info: str = Field(
        default="", description="Short closing note: work mode, location, and an equal-opportunity statement."
    )


class AgentState(TypedDict):
    request: dict[str, Any]
    draft: dict[str, Any] | None
    issues: list[str]
    attempts: int


LABELS = {
    "full_time": "Full-time",
    "part_time": "Part-time",
    "contract": "Contract",
    "internship": "Internship",
    "onsite": "Onsite",
    "hybrid": "Hybrid",
    "remote": "Remote",
    "fresher": "Fresher",
    "junior": "Junior",
    "mid": "Mid-level",
    "senior": "Senior",
    "lead": "Lead",
    "12th": "12th pass",
    "diploma": "Diploma",
    "graduate": "Graduate",
    "post_graduate": "Post-graduate",
    "phd": "PhD",
    "per_month": "per month",
    "per_year": "per year",
    "health_insurance": "Health insurance",
    "pf": "Provident Fund (PF)",
    "bonus": "Bonus",
    "paid_leave": "Paid leave",
    "gratuity": "Gratuity",
    "learning_budget": "Learning budget",
}


def _label(value: str) -> str:
    return LABELS.get(value, value)


def request_to_dict(jr) -> dict[str, Any]:
    """Plain-data snapshot of every input on the job request, for the prompt and the review checks."""
    salary = None
    if jr.salary_min is not None and jr.salary_max is not None:
        salary = f"{jr.currency} {int(jr.salary_min):,} - {int(jr.salary_max):,} {_label(jr.salary_period)}"
    return {
        "organization": jr.organization.name,
        "job_title": jr.job_title,
        "department": jr.department,
        "job_type": _label(jr.job_type),
        "work_mode": _label(jr.work_mode),
        "location": jr.location,
        "openings": jr.openings,
        "experience_level": _label(jr.experience_level),
        "experience_min": jr.experience_min,
        "experience_max": jr.experience_max,
        "minimum_education": _label(jr.minimum_education),
        "skills_technical": list(jr.skills_technical),
        "skills_soft": list(jr.skills_soft),
        "job_summary": jr.job_summary,
        "key_responsibilities": [ln.strip() for ln in jr.key_responsibilities.splitlines() if ln.strip()],
        "salary": salary,
        "benefits": [_label(b) for b in jr.benefits] + ([jr.benefits_other] if jr.benefits_other else []),
    }


SYSTEM_PROMPT = """You are an expert technical recruiter and HR copywriter. You write clear, inclusive, \
accurate job descriptions from a hiring request.

Rules:
- Use ONLY the facts in the request. Never invent salary, benefits, tools, certifications or perks.
- Every technical and soft skill in the request must appear in `skills` and be reflected in the qualifications.
- State the experience range (min-max years) and the minimum education in `required_qualifications`.
- Expand the request's key responsibilities into polished bullet points; you may add closely related ones.
- `compensation` must be an empty string unless a salary range is provided.
- `benefits` must be empty unless benefits are provided.
- Put the work mode, location and job type in `additional_info`, followed by a one-line equal-opportunity statement.
- Use gender-neutral, inclusive language. No cliches ("rockstar", "ninja"). Keep bullets under 25 words."""


def _request_text(req: dict[str, Any]) -> str:
    lines = [
        f"Organization: {req['organization']}",
        f"Job title: {req['job_title']}",
        f"Department: {req['department']}",
        f"Job type: {req['job_type']}",
        f"Work mode: {req['work_mode']}",
        f"Location: {req['location']}",
        f"Openings: {req['openings']}",
        f"Experience level: {req['experience_level']}",
        f"Experience required: {req['experience_min']} to {req['experience_max']} years",
        f"Minimum education: {req['minimum_education']}",
        f"Technical skills: {', '.join(req['skills_technical'])}",
        f"Soft skills: {', '.join(req['skills_soft'])}",
        f"Job summary from the hiring manager: {req['job_summary']}",
        "Key responsibilities from the hiring manager:",
        *[f"  - {r}" for r in req["key_responsibilities"]],
        f"Salary range: {req['salary'] or 'NOT PROVIDED'}",
        f"Benefits: {', '.join(req['benefits']) if req['benefits'] else 'NOT PROVIDED'}",
    ]
    return "\n".join(lines)


def _messages(state: AgentState) -> list[tuple[str, str]]:
    msgs = [
        ("system", SYSTEM_PROMPT),
        ("human", "Write the job description for this request.\n\n" + _request_text(state["request"])),
    ]
    if state["issues"] and state["draft"]:
        feedback = "\n".join(f"- {i}" for i in state["issues"])
        msgs += [
            ("ai", str(state["draft"])),
            (
                "human",
                "Your draft has problems. Fix ALL of them and return the complete corrected job description:\n"
                + feedback,
            ),
        ]
    return msgs


def review_draft(req: dict[str, Any], draft: dict[str, Any]) -> list[str]:
    """Deterministic faithfulness checks; returns a list of problems (empty when the draft is good)."""
    issues: list[str] = []
    searchable = " ".join(
        [
            draft.get("overview", ""),
            *draft.get("responsibilities", []),
            *draft.get("required_qualifications", []),
            *draft.get("preferred_qualifications", []),
            *draft.get("skills", []),
        ]
    ).lower()

    if not draft.get("title", "").strip():
        issues.append("The title is empty.")
    if len(draft.get("responsibilities", [])) < 3:
        issues.append("Provide at least 3 responsibilities.")
    if not draft.get("required_qualifications"):
        issues.append("Provide required qualifications.")

    missing = [s for s in [*req["skills_technical"], *req["skills_soft"]] if s.lower() not in searchable]
    if missing:
        issues.append(f"These skills from the request are missing: {', '.join(missing)}. Add them to `skills`.")

    quals = " ".join(draft.get("required_qualifications", []))
    if str(req["experience_min"]) not in quals:
        years = f"{req['experience_min']}-{req['experience_max']} years"
        issues.append(f"Required qualifications must mention the experience range ({years}).")

    if req["salary"] is None and draft.get("compensation", "").strip():
        issues.append("No salary was provided, so `compensation` must be an empty string.")
    if not req["benefits"] and draft.get("benefits"):
        issues.append("No benefits were provided, so `benefits` must be an empty list.")
    if req["benefits"] and not draft.get("benefits"):
        issues.append(f"Include the provided benefits: {', '.join(req['benefits'])}.")
    return issues


def build_graph(llm):
    """Compile the draft/review loop around the given chat model."""
    structured = llm.with_structured_output(JDDraft)

    def draft_node(state: AgentState) -> dict[str, Any]:
        result = structured.invoke(_messages(state))
        draft = result.model_dump() if isinstance(result, BaseModel) else dict(result)
        return {"draft": draft, "attempts": state["attempts"] + 1}

    def review_node(state: AgentState) -> dict[str, Any]:
        return {"issues": review_draft(state["request"], state["draft"] or {})}

    def route(state: AgentState) -> str:
        return "draft" if state["issues"] and state["attempts"] < MAX_ATTEMPTS else END

    graph = StateGraph(AgentState)
    graph.add_node("draft", draft_node)
    graph.add_node("review", review_node)
    graph.add_edge(START, "draft")
    graph.add_edge("draft", "review")
    graph.add_conditional_edges("review", route, {"draft": "draft", END: END})
    return graph.compile()


def get_llm():
    if not settings.GROQ_API_KEY:
        raise JDGenerationError("AI generation is not configured. Set GROQ_API_KEY on the server.")
    from langchain_groq import ChatGroq

    return ChatGroq(
        model=settings.GROQ_MODEL, api_key=settings.GROQ_API_KEY, temperature=0.3, timeout=60, max_retries=1
    )


def generate_job_description(job_request, llm=None) -> dict[str, Any]:
    """Run the agent for a job request. Returns the draft plus `warnings` (unresolved review issues)."""
    llm = llm or get_llm()
    state: AgentState = {"request": request_to_dict(job_request), "draft": None, "issues": [], "attempts": 0}
    try:
        final = build_graph(llm).invoke(state)
    except JDGenerationError:
        raise
    except Exception as exc:  # network, auth, rate-limit, malformed output...
        logger.exception("Job description generation failed")
        name = type(exc).__name__
        detail = str(exc)
        if "organization_restricted" in detail or "restricted" in detail.lower():
            raise JDGenerationError(
                "Your Groq account is restricted by Groq. "
                "Contact Groq support, or use an API key from another Groq account."
            ) from exc
        if "model_decommissioned" in detail or "model_not_found" in detail:
            raise JDGenerationError(
                f"The Groq model '{settings.GROQ_MODEL}' is unavailable. Set GROQ_MODEL to a supported model."
            ) from exc
        if "Authentication" in name or "PermissionDenied" in name:
            raise JDGenerationError("The Groq API key was rejected. Check GROQ_API_KEY.") from exc
        if "RateLimit" in name:
            raise JDGenerationError("The AI service is rate-limited right now. Try again in a minute.") from exc
        if "Connection" in name or "Timeout" in name:
            raise JDGenerationError("Could not reach the AI service. Try again shortly.") from exc
        raise JDGenerationError(
            "The AI could not produce a valid job description. Try again or write it manually."
        ) from exc
    draft = final["draft"]
    if not draft:
        raise JDGenerationError("The AI returned no job description.")
    return {**draft, "warnings": final["issues"], "attempts": final["attempts"]}
