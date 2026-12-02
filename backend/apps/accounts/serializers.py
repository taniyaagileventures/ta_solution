from django.contrib.auth import get_user_model
from django.contrib.auth.hashers import make_password
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from rest_framework import serializers
from rest_framework_simplejwt.serializers import TokenObtainSerializer

User = get_user_model()


class LoginSerializer(TokenObtainSerializer):
    """Step 1 of login: checks email + password only. A one-time code is sent next (see views)."""

    def validate(self, attrs):
        super().validate(attrs)
        membership = getattr(self.user, "membership", None)
        if membership is None or not membership.organization.is_active:
            raise serializers.ValidationError("Your account is not linked to an active organization.")
        return {}


class RegisterOrganizationSerializer(serializers.Serializer):
    """Validates a sign-up request. Nothing is created until the email address is verified."""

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

    def to_payload(self) -> dict:
        """The pending registration stored with the OTP challenge. The password is stored hashed."""
        data = self.validated_data
        return {
            "organization_name": data["organization_name"].strip(),
            "industry": data["industry"].strip(),
            "full_name": data["full_name"].strip(),
            "email": data["email"],
            "password_hash": make_password(data["password"]),
        }


class ChallengeSerializer(serializers.Serializer):
    challenge_id = serializers.UUIDField()


class OTPVerifySerializer(ChallengeSerializer):
    otp = serializers.CharField(max_length=12, trim_whitespace=True)


class ChangePasswordSerializer(serializers.Serializer):
    current_password = serializers.CharField(write_only=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, trim_whitespace=False)

    def validate_current_password(self, value):
        if not self.context["request"].user.check_password(value):
            raise serializers.ValidationError("Current password is incorrect.")
        return value

    def validate_new_password(self, value):
        user = self.context["request"].user
        if user.check_password(value):
            raise serializers.ValidationError("Choose a password different from your current one.")
        try:
            validate_password(value, user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError(list(exc.messages)) from None
        return value
