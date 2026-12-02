from django.db import transaction
from django.db.models import Max
from rest_framework import serializers

from .models import (
    Benefit,
    Education,
    ExperienceLevel,
    JobDescription,
    JobRequest,
    JobType,
    SalaryPeriod,
    WorkMode,
)

# Fields 1-13 of the Job Requisition Form are required.
REQUIRED_FIELDS = [
    "job_title",
    "department",
    "job_type",
    "work_mode",
    "location",
    "openings",
    "experience_level",
    "experience_min",
    "experience_max",
    "minimum_education",
    "skills_technical",
    "skills_soft",
    "job_summary",
    "key_responsibilities",
]
# Fields 14-15 (salary and benefits) are optional.
OPTIONAL_FIELDS = ["salary_min", "salary_max", "salary_period", "currency", "benefits", "benefits_other"]


def _clean_list(values):
    return list(dict.fromkeys(v.strip() for v in values if v.strip()))


class JobRequestSerializer(serializers.ModelSerializer):
    reference = serializers.CharField(read_only=True)
    raised_by_name = serializers.CharField(source="raised_by.full_name", read_only=True)

    openings = serializers.IntegerField(min_value=1, max_value=1000)
    experience_min = serializers.IntegerField(min_value=0, max_value=60)
    experience_max = serializers.IntegerField(min_value=0, max_value=60)
    skills_technical = serializers.ListField(
        child=serializers.CharField(max_length=60), allow_empty=False, max_length=40
    )
    skills_soft = serializers.ListField(child=serializers.CharField(max_length=60), allow_empty=False, max_length=40)
    salary_min = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False, allow_null=True)
    salary_max = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=0, required=False, allow_null=True)
    currency = serializers.RegexField(
        r"^[A-Za-z]{3}$", required=False, error_messages={"invalid": "Use a 3-letter currency code."}
    )
    benefits = serializers.ListField(
        child=serializers.ChoiceField(choices=Benefit.choices), required=False, max_length=len(Benefit.choices)
    )
    benefits_other = serializers.CharField(max_length=200, required=False, allow_blank=True)
    job_description = serializers.SerializerMethodField()

    class Meta:
        model = JobRequest
        fields = [
            "id",
            "reference",
            "raised_by_name",
            "created_at",
            *REQUIRED_FIELDS,
            *OPTIONAL_FIELDS,
            "job_description",
        ]
        extra_kwargs = {f: {"required": True} for f in REQUIRED_FIELDS}

    def get_job_description(self, obj):
        jd = getattr(obj, "job_description", None)
        return JobDescriptionSerializer(jd).data if jd else None

    def _text(self, value, label):
        value = value.strip()
        if not value:
            raise serializers.ValidationError(f"{label} is required.")
        return value

    def validate_job_title(self, v):
        return self._text(v, "Job title")

    def validate_department(self, v):
        return self._text(v, "Department")

    def validate_location(self, v):
        return self._text(v, "Location")

    def validate_job_summary(self, v):
        return self._text(v, "Job summary")

    def validate_key_responsibilities(self, v):
        return self._text(v, "Key responsibilities")

    def validate_currency(self, v):
        return v.upper()

    def validate_benefits_other(self, v):
        return v.strip()

    def validate_skills_technical(self, skills):
        cleaned = _clean_list(skills)
        if not cleaned:
            raise serializers.ValidationError("Add at least one technical skill.")
        return cleaned

    def validate_skills_soft(self, skills):
        cleaned = _clean_list(skills)
        if not cleaned:
            raise serializers.ValidationError("Add at least one soft skill.")
        return cleaned

    def validate_benefits(self, values):
        return list(dict.fromkeys(values))

    def validate(self, attrs):
        def current(name):
            return attrs[name] if name in attrs else getattr(self.instance, name, None)

        exp_min, exp_max = current("experience_min"), current("experience_max")
        if exp_min is not None and exp_max is not None and exp_max < exp_min:
            raise serializers.ValidationError(
                {"experience_max": "Maximum experience cannot be lower than the minimum."}
            )

        smin, smax = current("salary_min"), current("salary_max")
        if (smin is None) != (smax is None):
            missing = "salary_max" if smax is None else "salary_min"
            raise serializers.ValidationError({missing: "Enter both minimum and maximum salary, or neither."})
        if smin is not None and smax < smin:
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
    "job_types": JobType.choices,
    "work_modes": WorkMode.choices,
    "experience_levels": ExperienceLevel.choices,
    "education_levels": Education.choices,
    "salary_periods": SalaryPeriod.choices,
    "benefits": Benefit.choices,
}


JD_LIST_FIELDS = ["responsibilities", "required_qualifications", "preferred_qualifications", "skills", "benefits"]


class JobDescriptionSerializer(serializers.ModelSerializer):
    """Validates and shapes a job description (used for both manual input and AI drafts)."""

    created_by_name = serializers.CharField(source="created_by.full_name", read_only=True, default="")
    status_label = serializers.CharField(source="get_status_display", read_only=True)
    submitted_by_name = serializers.CharField(source="submitted_by.full_name", read_only=True, default="")
    reviewed_by_name = serializers.CharField(source="reviewed_by.full_name", read_only=True, default="")
    responsibilities = serializers.ListField(
        child=serializers.CharField(max_length=400), allow_empty=False, max_length=30
    )
    required_qualifications = serializers.ListField(
        child=serializers.CharField(max_length=400), allow_empty=False, max_length=30
    )
    preferred_qualifications = serializers.ListField(
        child=serializers.CharField(max_length=400), required=False, max_length=30
    )
    skills = serializers.ListField(child=serializers.CharField(max_length=60), required=False, max_length=50)
    benefits = serializers.ListField(child=serializers.CharField(max_length=200), required=False, max_length=30)

    class Meta:
        model = JobDescription
        fields = [
            "id",
            "title",
            "overview",
            *JD_LIST_FIELDS,
            "compensation",
            "additional_info",
            "source",
            "created_by_name",
            "status",
            "status_label",
            "submitted_by_name",
            "submitted_at",
            "reviewed_by_name",
            "reviewed_at",
            "review_feedback",
            "published_at",
            "created_at",
            "updated_at",
        ]
        read_only_fields = [
            "id",
            "status",
            "submitted_at",
            "reviewed_at",
            "review_feedback",
            "published_at",
            "created_at",
            "updated_at",
        ]

    def validate_title(self, v):
        v = v.strip()
        if not v:
            raise serializers.ValidationError("Title is required.")
        return v

    def validate_overview(self, v):
        v = v.strip()
        if not v:
            raise serializers.ValidationError("Overview is required.")
        return v

    def _clean(self, values, label, required):
        cleaned = _clean_list(values)
        if required and not cleaned:
            raise serializers.ValidationError(f"Add at least one {label}.")
        return cleaned

    def validate_responsibilities(self, v):
        return self._clean(v, "responsibility", True)

    def validate_required_qualifications(self, v):
        return self._clean(v, "required qualification", True)

    def validate_preferred_qualifications(self, v):
        return self._clean(v, "item", False)

    def validate_skills(self, v):
        return self._clean(v, "skill", False)

    def validate_benefits(self, v):
        return self._clean(v, "benefit", False)
