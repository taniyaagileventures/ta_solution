"""Notifications for the job-description approval workflow. Delivery is best-effort and never blocks the action."""

from django.conf import settings

from apps.accounts.emails import PRODUCT, deliver
from apps.organizations.models import Membership, Role

from .models import JobDescription


def _link() -> str:
    return f"{settings.FRONTEND_URL}/job-requests"


def _summary(jd: JobDescription) -> str:
    request = jd.job_request
    return f"{request.reference} · {request.job_title} ({request.department})"


def notify_admins_of_submission(jd: JobDescription, *, submitted_by) -> int:
    """Ask every organization admin to review a job description. Returns how many emails went out."""
    admins = Membership.objects.filter(
        organization=jd.job_request.organization, role=Role.ORG_ADMIN, user__is_active=True
    ).select_related("user")
    subject = f"Approval needed: job description for {jd.job_request.job_title}"
    sent = 0
    for membership in admins:
        body = (
            f"Hi {membership.user.full_name},\n\n"
            f"{submitted_by.full_name} has submitted a job description for your approval.\n\n"
            f"    {_summary(jd)}\n\n"
            f"Review it, then approve it or send feedback: {_link()}\n\n"
            f"{PRODUCT}\n"
        )
        sent += deliver(membership.user.email, subject, body)
    return sent


def notify_ta_of_decision(jd: JobDescription, *, reviewer, approved: bool) -> bool:
    """Tell the TA who submitted the job description what the admin decided (with their feedback)."""
    recipient = jd.submitted_by
    if recipient is None or not recipient.is_active:
        return False
    feedback = f"\nFeedback from {reviewer.full_name}:\n\n{jd.review_feedback}\n" if jd.review_feedback else ""
    if approved:
        subject = f"Approved: job description for {jd.job_request.job_title}"
        lead = f"{reviewer.full_name} approved the job description. You can now publish it to the career portal."
    else:
        subject = f"Changes requested: job description for {jd.job_request.job_title}"
        lead = f"{reviewer.full_name} asked for changes to the job description. Update it and submit it again."
    body = f"Hi {recipient.full_name},\n\n{lead}\n\n    {_summary(jd)}\n{feedback}\nOpen it: {_link()}\n\n{PRODUCT}\n"
    return deliver(recipient.email, subject, body)
