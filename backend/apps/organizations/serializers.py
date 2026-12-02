import secrets

from django.contrib.auth import get_user_model
from django.db import transaction
from rest_framework import serializers

from .models import Membership, Organization, Role

User = get_user_model()


def me_payload(user) -> dict:
    m = user.membership
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "role": m.role,
        "job_title": m.job_title,
        "department": m.department,
        "must_change_password": user.must_change_password,
        "organization": {
            "id": str(m.organization_id),
            "name": m.organization.name,
            "slug": m.organization.slug,
        },
    }


class OrganizationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Organization
        fields = ["id", "name", "slug", "industry", "created_at"]
        read_only_fields = ["id", "slug", "created_at"]

    def validate_name(self, value):
        value = value.strip()
        if len(value) < 2:
            raise serializers.ValidationError("Organization name is too short.")
        return value


class EmployeeSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="user.full_name", read_only=True)
    email = serializers.EmailField(source="user.email", read_only=True)
    is_active = serializers.BooleanField(source="user.is_active", read_only=True)
    joined_at = serializers.DateTimeField(source="created_at", read_only=True)

    class Meta:
        model = Membership
        fields = [
            "id",
            "full_name",
            "email",
            "role",
            "job_title",
            "department",
            "is_active",
            "joined_at",
        ]


class EmployeeCreateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    role = serializers.ChoiceField(choices=Role.choices, default=Role.EMPLOYEE)
    job_title = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")
    department = serializers.CharField(max_length=120, required=False, allow_blank=True, default="")

    def validate_email(self, value):
        value = value.strip().lower()
        if User.objects.filter(email__iexact=value).exists():
            raise serializers.ValidationError("A user with this email already exists.")
        return value

    @transaction.atomic
    def create(self, validated_data):
        organization = self.context["organization"]
        temporary_password = secrets.token_urlsafe(9)
        user = User.objects.create_user(
            email=validated_data["email"],
            password=temporary_password,
            full_name=validated_data["full_name"].strip(),
            must_change_password=True,
        )
        membership = Membership.objects.create(
            user=user,
            organization=organization,
            role=validated_data["role"],
            job_title=validated_data["job_title"].strip(),
            department=validated_data["department"].strip(),
        )
        membership.temporary_password = temporary_password
        return membership


class EmployeeUpdateSerializer(serializers.Serializer):
    full_name = serializers.CharField(max_length=150, required=False)
    role = serializers.ChoiceField(choices=Role.choices, required=False)
    job_title = serializers.CharField(max_length=120, required=False, allow_blank=True)
    department = serializers.CharField(max_length=120, required=False, allow_blank=True)
    is_active = serializers.BooleanField(required=False)

    def validate(self, attrs):
        actor = self.context["request"].user
        target = self.instance
        if target.user_id == actor.id:
            if "role" in attrs and attrs["role"] != target.role:
                raise serializers.ValidationError("You cannot change your own role.")
            if attrs.get("is_active") is False:
                raise serializers.ValidationError("You cannot deactivate your own account.")
        return attrs

    @transaction.atomic
    def update(self, membership, data):
        user = membership.user
        if "full_name" in data:
            user.full_name = data["full_name"].strip()
        if "is_active" in data:
            user.is_active = data["is_active"]
        user.save()
        for field in ("role", "job_title", "department"):
            if field in data:
                setattr(membership, field, data[field])
        membership.save()
        return membership
