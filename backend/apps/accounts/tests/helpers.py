import re

from django.core import mail
from django.utils import timezone

from apps.accounts.models import EmailChallenge


def last_code() -> str:
    """The 6-digit code in the most recent email (Django's test runner collects mail in ``mail.outbox``)."""
    match = re.search(r"\b(\d{6})\b", mail.outbox[-1].body)
    assert match, mail.outbox[-1].body
    return match.group(1)


def expire(challenge_id) -> None:
    EmailChallenge.objects.filter(pk=challenge_id).update(expires_at=timezone.now() - timezone.timedelta(seconds=1))


def skip_cooldown(challenge_id) -> None:
    EmailChallenge.objects.filter(pk=challenge_id).update(last_sent_at=timezone.now() - timezone.timedelta(hours=1))
