from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.organizations.models import Membership, Organization, Role

User = get_user_model()


@transaction.atomic
def create_organization_account(payload: dict):
    """Create the organization and its first admin from a verified sign-up payload."""
    if User.objects.filter(email__iexact=payload["email"]).exists():
        raise ValidationError({"email": ["A user with this email already exists."]})

    org = Organization.objects.create(
        name=payload["organization_name"],
        slug=Organization.unique_slug(payload["organization_name"]),
        industry=payload["industry"],
    )
    user = User.objects.create_user(email=payload["email"], password=None, full_name=payload["full_name"])
    user.password = payload["password_hash"]  # already hashed when the sign-up was requested
    user.save(update_fields=["password"])
    Membership.objects.create(user=user, organization=org, role=Role.ORG_ADMIN)
    return user
