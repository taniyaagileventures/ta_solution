from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainPairSerializer

from apps.organizations.models import Membership, Organization, Role
from apps.organizations.serializers import me_payload

User = get_user_model()


class LoginSerializer(TokenObtainPairSerializer):
    """Email + password login. Also returns the user's organization and role."""

    def validate(self, attrs):
        data = super().validate(attrs)
        membership = getattr(self.user, "membership", None)
        if membership is None or not membership.organization.is_active:
            raise serializers.ValidationError("Your account is not linked to an active organization.")
        data["user"] = me_payload(self.user)
        return data


class RegisterOrganizationSerializer(serializers.Serializer):
    organization_name = serializers.CharField(max_length=150)
    industry = serializers.CharField(max_length=100, required=False, allow_blank=True, default="")
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value

    def validate(self, attrs):
        probe = User(email=attrs["email"], full_name=attrs["full_name"])
        try:
            validate_password(attrs["password"], probe)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)}) from None
        return attrs

    @transaction.atomic
    def create(self, data):
        name = data["organization_name"].strip()
        org = Organization.objects.create(
            name=name, slug=Organization.unique_slug(name), industry=data["industry"].strip()
        )
        user = User.objects.create_user(
            email=data["email"], password=data["password"], full_name=data["full_name"].strip()
        )
        Membership.objects.create(user=user, organization=org, role=Role.ORG_ADMIN)
        return user


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value):
        try:
            validate_password(value, self.context["request"].user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from None
        return value
