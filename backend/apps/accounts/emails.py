"""Transactional emails. Delivery goes through Django's email backend (SMTP in production, see settings)."""

import logging
from smtplib import SMTPException

from django.conf import settings
from django.core.mail import send_mail
from rest_framework import status
from rest_framework.exceptions import APIException

logger = logging.getLogger(__name__)

PRODUCT = "TA Solution"


class EmailDeliveryError(APIException):
    status_code = status.HTTP_503_SERVICE_UNAVAILABLE
    default_detail = "We could not send the email right now. Please try again shortly."


def _send(to: str, subject: str, body: str) -> None:
    send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to], fail_silently=False)


def deliver(to: str, subject: str, body: str) -> bool:
    """Best-effort email for notifications: returns False (and logs) instead of raising."""
    try:
        _send(to, subject, body)
    except (SMTPException, OSError):
        logger.exception("Could not send email %r", subject)
        return False
    return True


def send_otp_email(to: str, code: str, *, purpose: str) -> None:
    """Email a one-time code. Raises EmailDeliveryError if the message cannot be sent."""
    minutes = max(1, settings.OTP_TTL_SECONDS // 60)
    if purpose == "signup":
        subject = f"{code} is your {PRODUCT} verification code"
        intro = f"Use this code to verify your email and finish setting up your organization on {PRODUCT}."
    else:
        subject = f"{code} is your {PRODUCT} sign-in code"
        intro = f"Use this code to finish signing in to {PRODUCT}."
    body = (
        f"{intro}\n\n"
        f"    {code}\n\n"
        f"The code expires in {minutes} minutes and can be used once. "
        "If you did not request it, you can ignore this email; your account is safe.\n"
    )
    try:
        _send(to, subject, body)
    except (SMTPException, OSError):
        logger.exception("Could not send OTP email")
        raise EmailDeliveryError() from None


def send_employee_credentials(*, to: str, full_name: str, organization: str, temporary_password: str) -> bool:
    """Email a new employee their sign-in details. Returns False (and logs) if delivery fails."""
    subject = f"Your {PRODUCT} account at {organization}"
    body = (
        f"Hi {full_name},\n\n"
        f"{organization} has added you to {PRODUCT}. Sign in with these details:\n\n"
        f"    Email:              {to}\n"
        f"    Temporary password: {temporary_password}\n\n"
        f"Sign in at {settings.FRONTEND_URL}/login. You will receive a verification code by email each time "
        "you sign in, and you will be asked to choose your own password the first time.\n"
    )
    try:
        _send(to, subject, body)
    except (SMTPException, OSError):
        logger.exception("Could not send employee credentials email")
        return False
    return True
