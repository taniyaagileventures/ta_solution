from django.db import transaction
from django.utils import timezone
from rest_framework import mixins, serializers, status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import Role
from apps.organizations.permissions import HasOrganization, IsOrgAdmin, get_membership

from .emails import notify_admins_of_submission, notify_ta_of_decision
from .jd_agent import JDGenerationError, generate_job_description
from .models import JDSource, JDStatus, JobDescription, JobRequest
from .serializers import (
    CHOICES,
    OPTIONAL_FIELDS,
    REQUIRED_FIELDS,
    JobDescriptionSerializer,
    JobRequestSerializer,
)


class IsAdminOrTA(HasOrganization):
    message = "Only organization admins and talent acquisition can view job requests."

    def has_permission(self, request, view):
        return super().has_permission(request, view) and get_membership(request).role in (
            Role.ORG_ADMIN,
            Role.TA,
        )


class IsTA(HasOrganization):
    message = "Only talent acquisition can create or change job descriptions."

    def has_permission(self, request, view):
        return super().has_permission(request, view) and get_membership(request).role == Role.TA


class JobRequestViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    mixins.UpdateModelMixin,
    viewsets.GenericViewSet,
):
    """Org admins raise and edit requests; org admins and TA can see them. Tenant-scoped."""

    serializer_class = JobRequestSerializer
    http_method_names = ["get", "post", "patch", "put", "head", "options"]

    def get_permissions(self):
        if self.action in ("create", "update", "partial_update"):
            return [IsOrgAdmin()]
        if self.action in ("generate_jd", "submit_jd", "publish_jd") or (
            self.action == "job_description" and self.request.method == "PUT"
        ):
            return [IsTA()]
        if self.action in ("approve_jd", "request_jd_changes"):
            return [IsOrgAdmin()]
        return [IsAdminOrTA()]

    def get_queryset(self):
        org = get_membership(self.request).organization
        return JobRequest.objects.filter(organization=org).select_related(
            "raised_by", "organization", "job_description"
        )

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["organization"] = get_membership(self.request).organization
        return ctx

    @action(detail=True, methods=["get", "put"], url_path="job-description")
    def job_description(self, request, pk=None):
        """GET: the saved job description (404 if none yet). PUT (TA only): create or replace it."""
        job_request = self.get_object()
        existing = JobDescription.objects.filter(job_request=job_request).first()
        if request.method == "GET":
            if not existing:
                return Response({"detail": "No job description yet."}, status=status.HTTP_404_NOT_FOUND)
            return Response(JobDescriptionSerializer(existing).data)

        if existing and existing.status == JDStatus.PENDING_APPROVAL:
            raise serializers.ValidationError("This job description is awaiting approval and cannot be edited now.")
        serializer = JobDescriptionSerializer(existing, data=request.data)
        serializer.is_valid(raise_exception=True)
        source = request.data.get("source")
        # Changing an approved or published description means it needs approval again.
        reset = (
            {"status": JDStatus.DRAFT, "published_at": None, "published_by": None}
            if (existing and existing.status in (JDStatus.APPROVED, JDStatus.PUBLISHED))
            else {}
        )
        serializer.save(
            job_request=job_request,
            created_by=existing.created_by if existing else request.user,
            source=source if source in JDSource.values else JDSource.MANUAL,
            **reset,
        )
        return Response(serializer.data, status=status.HTTP_200_OK if existing else status.HTTP_201_CREATED)

    @action(detail=True, methods=["post"], url_path="job-description/generate")
    def generate_jd(self, request, pk=None):
        """Run the AI agent on the job request and return a draft. Nothing is saved until TA saves it."""
        job_request = self.get_object()
        try:
            draft = generate_job_description(job_request)
        except JDGenerationError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        return Response(draft)

    # --- Approval workflow: TA submits -> admin approves / requests changes -> TA publishes -----------------------

    def _transition(self, *, allowed_from, to, error, apply):
        """Move the request's job description to a new status, if it is currently in one of `allowed_from`."""
        job_request = self.get_object()
        with transaction.atomic():
            jd = JobDescription.objects.select_for_update().filter(job_request=job_request).first()
            if jd is None:
                raise serializers.ValidationError("There is no job description for this request yet.")
            if jd.status not in allowed_from:
                raise serializers.ValidationError(error)
            jd.status = to
            apply(jd)
            jd.save()
        return jd

    @action(detail=True, methods=["post"], url_path="job-description/submit")
    def submit_jd(self, request, pk=None):
        """TA sends the job description to the organization admins for approval (they are emailed)."""

        def apply(jd):
            jd.submitted_by, jd.submitted_at = request.user, timezone.now()
            jd.reviewed_by, jd.reviewed_at, jd.review_feedback = None, None, ""

        jd = self._transition(
            allowed_from=(JDStatus.DRAFT, JDStatus.CHANGES_REQUESTED),
            to=JDStatus.PENDING_APPROVAL,
            error="Only a draft, or a description that needs changes, can be sent for approval.",
            apply=apply,
        )
        notify_admins_of_submission(jd, submitted_by=request.user)
        return Response(JobDescriptionSerializer(jd).data)

    def _review(self, request, *, approved):
        feedback = str(request.data.get("feedback", "")).strip()[:2000]
        if not approved and not feedback:
            raise serializers.ValidationError({"feedback": ["Tell the TA what should change."]})

        def apply(jd):
            jd.reviewed_by, jd.reviewed_at, jd.review_feedback = request.user, timezone.now(), feedback

        jd = self._transition(
            allowed_from=(JDStatus.PENDING_APPROVAL,),
            to=JDStatus.APPROVED if approved else JDStatus.CHANGES_REQUESTED,
            error="This job description is not awaiting approval.",
            apply=apply,
        )
        notify_ta_of_decision(jd, reviewer=request.user, approved=approved)
        return Response(JobDescriptionSerializer(jd).data)

    @action(detail=True, methods=["post"], url_path="job-description/approve")
    def approve_jd(self, request, pk=None):
        """Organization admin approves it (optional feedback). The TA is notified by email."""
        return self._review(request, approved=True)

    @action(detail=True, methods=["post"], url_path="job-description/request-changes")
    def request_jd_changes(self, request, pk=None):
        """Organization admin sends it back with required feedback. The TA is notified by email."""
        return self._review(request, approved=False)

    @action(detail=True, methods=["post"], url_path="job-description/publish")
    def publish_jd(self, request, pk=None):
        """TA publishes an approved job description (the career portal will read published ones)."""

        def apply(jd):
            jd.published_by, jd.published_at = request.user, timezone.now()

        jd = self._transition(
            allowed_from=(JDStatus.APPROVED,),
            to=JDStatus.PUBLISHED,
            error="Only an approved job description can be published.",
            apply=apply,
        )
        return Response(JobDescriptionSerializer(jd).data)


class JobRequestFormView(APIView):
    """Describes the raise-request form: which fields are required and the allowed options."""

    permission_classes = [IsAdminOrTA]

    def get(self, request):
        return Response(
            {
                "required_fields": REQUIRED_FIELDS,
                "optional_fields": OPTIONAL_FIELDS,
                **{k: [{"value": value, "label": text} for value, text in opts] for k, opts in CHOICES.items()},
            }
        )
