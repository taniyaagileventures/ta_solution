"""One-time passcodes sent by email (sign-up verification and login MFA).

Codes are random, short-lived, single-use and attempt-limited. Only a keyed hash is stored, so a database
leak does not reveal live codes. Limits are configurable via ``OTP_*`` settings.
"""

import hashlib
import hmac
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.utils import timezone
from rest_framework import status
from rest_framework.exceptions import APIException, ValidationError

from .models import EmailChallenge


class ResendTooSoon(APIException):
    status_code = status.HTTP_429_TOO_MANY_REQUESTS
    default_detail = "Please wait before requesting another code."


def _setting(name: str, default: int) -> int:
    return getattr(settings, name, default)


def _hash(challenge_id, code: str) -> str:
    key = settings.SECRET_KEY.encode()
    return hmac.new(key, f"{challenge_id}:{code}".encode(), hashlib.sha256).hexdigest()


def _new_code() -> str:
    length = _setting("OTP_LENGTH", 6)
    return f"{secrets.randbelow(10**length):0{length}d}"


def _expiry():
    return timezone.now() + timedelta(seconds=_setting("OTP_TTL_SECONDS", 600))


def mask_email(email: str) -> str:
    """g***@globex.test"""
    local, _, domain = email.partition("@")
    return f"{local[:1]}***@{domain}"


def issue(purpose: str, email: str, *, user=None, payload: dict | None = None) -> tuple[EmailChallenge, str]:
    """Create a fresh challenge and return it with the plain code (to be emailed, never stored)."""
    code = _new_code()
    with transaction.atomic():
        # Only the latest challenge for an address and purpose stays valid.
        EmailChallenge.objects.filter(purpose=purpose, email__iexact=email, consumed_at__isnull=True).delete()
        challenge = EmailChallenge(
            purpose=purpose, email=email, user=user, payload=payload or {}, expires_at=_expiry(), code_hash=""
        )
        challenge.code_hash = _hash(challenge.id, code)
        challenge.save()
    return challenge, code


def _get_open(challenge_id, purpose: str) -> EmailChallenge:
    try:
        challenge = EmailChallenge.objects.select_for_update().get(
            pk=challenge_id, purpose=purpose, consumed_at__isnull=True
        )
    except (EmailChallenge.DoesNotExist, ValueError, ValidationError):
        raise ValidationError(
            {"challenge_id": ["This verification request is no longer valid. Please start again."]}
        ) from None
    return challenge


def verify(challenge_id, code: str, purpose: str) -> EmailChallenge:
    """Check a submitted code. On success the challenge is consumed; failures raise ValidationError."""
    with transaction.atomic():
        challenge = _get_open(challenge_id, purpose)
        if challenge.expires_at <= timezone.now():
            error = "This code has expired. Request a new one."
        elif challenge.attempts >= _setting("OTP_MAX_ATTEMPTS", 5):
            error = "Too many incorrect attempts. Request a new code."
        elif not hmac.compare_digest(challenge.code_hash, _hash(challenge.id, code.strip())):
            challenge.attempts += 1
            challenge.save(update_fields=["attempts"])
            error = "That code is incorrect."
        else:
            challenge.consumed_at = timezone.now()
            challenge.save(update_fields=["consumed_at"])
            return challenge
    # Raised outside the transaction so the attempt counter above is kept.
    raise ValidationError({"otp": [error]})


def resend(challenge_id, purpose: str) -> tuple[EmailChallenge, str]:
    """Issue a new code for an open challenge, respecting the cooldown and the send limit."""
    with transaction.atomic():
        challenge = _get_open(challenge_id, purpose)
        wait = _setting("OTP_RESEND_COOLDOWN_SECONDS", 30) - (timezone.now() - challenge.last_sent_at).total_seconds()
        if wait > 0:
            raise ResendTooSoon(f"Please wait {int(wait) + 1} seconds before requesting another code.")
        if challenge.sends >= _setting("OTP_MAX_SENDS", 5):
            raise ValidationError({"otp": ["Too many codes requested. Please start again later."]})

        code = _new_code()
        challenge.code_hash = _hash(challenge.id, code)
        challenge.expires_at = _expiry()
        challenge.attempts = 0
        challenge.sends += 1
        challenge.last_sent_at = timezone.now()
        challenge.save()
        return challenge, code
