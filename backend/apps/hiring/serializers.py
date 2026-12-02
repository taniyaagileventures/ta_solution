from datetime import date

from django.db import transaction
from django.db.models import Max
from rest_framework import serializers

from apps.organizations.models import Membership

from .models import EmploymentType, HiringType, JobRequest, Priority, WorkMode

# Every field here is mandatory when raising a request.
REQUIRED_FIELDS = [
    "job_title", "department", "hiring_manager", "positions", "employment_type",
    "work_mode", "work_location", "hiring_type", "priority", "target_joining_date",
    "job_description", "required_skills", "minimum_experience", "education_qualification",
    "salary_min", "salary_max", "currency", "business_justification",
]


class JobRequestSerializer(serializers.ModelSerializer):
    reference = serializers.CharField(read_only=True)
    hiring_manager = serializers.PrimaryKeyRelatedField(queryset=Membership.objects.none())
    hiring_manager_name = serializers.CharField(source="hiring_manager.user.full_name", read_only=True)
    raised_by_name = serializers.CharField(source="raised_by.full_name", read_only=True)
    required_skills = serializers.ListField(
        child=serializers.CharField(max_length=60), allow_empty=False, max_length=30
    )
    positions = serializers.IntegerField(min_value=1, max_value=1000)
    minimum_experience = serializers.DecimalField(max_digits=4, decimal_places=1, min_value=0)
    salary_min = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    salary_max = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0)
    currency = serializers.RegexField(r"^[A-Za-z]{3}$", error_messages={"invalid": "Use a 3-letter currency code."})

    class Meta:
        model = JobRequest
        fields = [
            "id", "reference", "raised_by_name", "created_at",
            *REQUIRED_FIELDS, "hiring_manager_name",
        ]
        extra_kwargs = {f: {"required": True, "allow_null": False} for f in REQUIRED_FIELDS}

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        org = (self.context.get("organization"))
        if org is not None:
            self.fields["hiring_manager"].queryset = Membership.objects.filter(
                organization=org, user__is_active=True
            ).select_related("user")

    def _text(self, value, label):
        value = value.strip()
        if not value:
            raise serializers.ValidationError(f"{label} is required.")
        return value

    def validate_job_title(self, v): return self._text(v, "Job title")
    def validate_department(self, v): return self._text(v, "Department")
    def validate_work_location(self, v): return self._text(v, "Work location")
    def validate_job_description(self, v): return self._text(v, "Job description")
    def validate_education_qualification(self, v): return self._text(v, "Education qualification")
    def validate_business_justification(self, v): return self._text(v, "Reason for hiring")

    def validate_required_skills(self, skills):
        cleaned = list(dict.fromkeys(s.strip() for s in skills if s.strip()))
        if not cleaned:
            raise serializers.ValidationError("Add at least one required skill.")
        return cleaned

    def validate_target_joining_date(self, value):
        if value < date.today():
            raise serializers.ValidationError("Target joining date cannot be in the past.")
        return value

    def validate_currency(self, value):
        return value.upper()

    def validate(self, attrs):
        if attrs["salary_max"] < attrs["salary_min"]:
            raise serializers.ValidationError(
                {"salary_max": "Maximum salary must be greater than or equal to the minimum."}
            )
        return attrs

    @transaction.atomic
    def create(self, validated_data):
        org = self.context["organization"]
        last = JobRequest.objects.filter(organization=org).aggregate(m=Max("number"))["m"] or 0
        return JobRequest.objects.create(
            organization=org, raised_by=self.context["request"].user, number=last + 1, **validated_data
        )


# Option lists are exposed so the frontend form stays in sync with the backend.
CHOICES = {
    "employment_types": EmploymentType.choices,
    "work_modes": WorkMode.choices,
    "hiring_types": HiringType.choices,
    "priorities": Priority.choices,
}
