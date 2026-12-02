"""Business rules for the job-description approval workflow. Views stay thin and call these functions.

draft -> pending_approval (TA submits) -> approved | changes_requested (admin reviews) -> published (TA, approved only).
"""

from django.db import transaction
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from .emails import notify_admins_of_submission, notify_ta_of_decision
from .models import JDStatus, JobDescription, JobRequest

FEEDBACK_MAX_LENGTH = 2000


def _transition(job_request: JobRequest, *, allowed_from, to, error, apply) -> JobDescription:
    """Move the job description to a new status if it is currently in one of ``allowed_from``."""
    with transaction.atomic():
        jd = JobDescription.objects.select_for_update().filter(job_request=job_request).first()
        if jd is None:
            raise ValidationError("There is no job description for this request yet.")
        if jd.status not in allowed_from:
            raise ValidationError(error)
        jd.status = to
        apply(jd)
        jd.save()
    return jd


def save_status_reset(existing: JobDescription | None) -> dict:
    """Extra fields to save when a job description is edited: approved or published ones need approval again."""
    if existing and existing.status in (JDStatus.APPROVED, JDStatus.PUBLISHED):
        return {"status": JDStatus.DRAFT, "published_at": None, "published_by": None}
    return {}


def ensure_editable(existing: JobDescription | None) -> None:
    if existing and existing.status == JDStatus.PENDING_APPROVAL:
        raise ValidationError("This job description is awaiting approval and cannot be edited now.")


def submit_for_approval(job_request: JobRequest, user) -> JobDescription:
    """TA sends the job description to the organization admins (who are emailed)."""

    def apply(jd):
        jd.submitted_by, jd.submitted_at = user, timezone.now()
        jd.reviewed_by, jd.reviewed_at, jd.review_feedback = None, None, ""

    jd = _transition(
        job_request,
        allowed_from=(JDStatus.DRAFT, JDStatus.CHANGES_REQUESTED),
        to=JDStatus.PENDING_APPROVAL,
        error="Only a draft, or a description that needs changes, can be sent for approval.",
        apply=apply,
    )
    notify_admins_of_submission(jd, submitted_by=user)
    return jd


def review(job_request: JobRequest, reviewer, *, approved: bool, feedback: str = "") -> JobDescription:
    """Admin approves, or sends the job description back (feedback required). The TA is emailed either way."""
    feedback = feedback.strip()[:FEEDBACK_MAX_LENGTH]
    if not approved and not feedback:
        raise ValidationError({"feedback": ["Tell the TA what should change."]})

    def apply(jd):
        jd.reviewed_by, jd.reviewed_at, jd.review_feedback = reviewer, timezone.now(), feedback

    jd = _transition(
        job_request,
        allowed_from=(JDStatus.PENDING_APPROVAL,),
        to=JDStatus.APPROVED if approved else JDStatus.CHANGES_REQUESTED,
        error="This job description is not awaiting approval.",
        apply=apply,
    )
    notify_ta_of_decision(jd, reviewer=reviewer, approved=approved)
    return jd


def publish(job_request: JobRequest, user) -> JobDescription:
    """TA publishes an approved job description (the career portal will read published ones)."""

    def apply(jd):
        jd.published_by, jd.published_at = user, timezone.now()

    return _transition(
        job_request,
        allowed_from=(JDStatus.APPROVED,),
        to=JDStatus.PUBLISHED,
        error="Only an approved job description can be published.",
        apply=apply,
    )
