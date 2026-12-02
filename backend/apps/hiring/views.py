from rest_framework import mixins, viewsets
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.organizations.models import Role
from apps.organizations.permissions import HasOrganization, IsOrgAdmin, get_membership

from .models import JobRequest
from .serializers import CHOICES, OPTIONAL_FIELDS, REQUIRED_FIELDS, JobRequestSerializer


class IsAdminOrTA(HasOrganization):
    message = "Only organization admins and talent acquisition can view job requests."

    def has_permission(self, request, view):
        return super().has_permission(request, view) and get_membership(request).role in (
            Role.ORG_ADMIN,
            Role.TA,
        )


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
        return [IsAdminOrTA()]

    def get_queryset(self):
        org = get_membership(self.request).organization
        return JobRequest.objects.filter(organization=org).select_related("raised_by")

    def get_serializer_context(self):
        ctx = super().get_serializer_context()
        ctx["organization"] = get_membership(self.request).organization
        return ctx


class JobRequestFormView(APIView):
    """Describes the raise-request form: which fields are required and the allowed options."""

    permission_classes = [IsAdminOrTA]

    def get(self, request):
        return Response(
            {
                "required_fields": REQUIRED_FIELDS,
                "optional_fields": OPTIONAL_FIELDS,
                **{k: [{"value": v, "label": l} for v, l in opts] for k, opts in CHOICES.items()},
            }
        )
