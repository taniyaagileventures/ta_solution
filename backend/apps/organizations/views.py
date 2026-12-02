from django.db.models import Count, Q
from rest_framework import status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Membership, Role
from .permissions import HasOrganization, IsOrgAdmin, get_membership
from .roles import ROLE_CATALOG
from .serializers import (
    EmployeeCreateSerializer,
    EmployeeSerializer,
    EmployeeUpdateSerializer,
    OrganizationSerializer,
)


class OrganizationView(APIView):
    """The caller's own organization settings. Organization admins only."""

    permission_classes = [IsOrgAdmin]

    def get(self, request):
        org = get_membership(request).organization
        return Response(OrganizationSerializer(org).data)

    def patch(self, request):
        org = get_membership(request).organization
        serializer = OrganizationSerializer(org, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


class RoleListView(APIView):
    """Role catalog. Member counts per role are included for organization admins only."""

    permission_classes = [HasOrganization]

    def get(self, request):
        caller = get_membership(request)
        roles = [{**role, "key": role["key"].value} for role in ROLE_CATALOG]
        if caller.role == Role.ORG_ADMIN:
            counts = dict(
                Membership.objects.filter(organization=caller.organization, user__is_active=True)
                .values_list("role")
                .annotate(n=Count("id"))
            )
            for role in roles:
                role["member_count"] = counts.get(role["key"], 0)
        return Response(roles)


class EmployeeViewSet(viewsets.ModelViewSet):
    """Employees of the caller's organization. All reads/writes are tenant-scoped."""

    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_permissions(self):
        if self.action in ("list", "retrieve"):
            return [HasOrganization()]
        return [IsOrgAdmin()]

    def get_serializer_class(self):
        return EmployeeSerializer

    def get_queryset(self):
        caller = get_membership(self.request)
        qs = Membership.objects.filter(organization=caller.organization).select_related("user")
        is_admin = caller.role == Role.ORG_ADMIN
        if not is_admin:
            qs = qs.filter(user__is_active=True)

        params = self.request.query_params
        if q := params.get("q", "").strip():
            qs = qs.filter(
                Q(user__full_name__icontains=q)
                | Q(user__email__icontains=q)
                | Q(job_title__icontains=q)
                | Q(department__icontains=q)
            )
        if role := params.get("role"):
            qs = qs.filter(role=role)
        if is_admin and (state := params.get("status")) in ("active", "inactive"):
            qs = qs.filter(user__is_active=(state == "active"))
        return qs

    def create(self, request, *args, **kwargs):
        serializer = EmployeeCreateSerializer(
            data=request.data,
            context={"organization": get_membership(request).organization},
        )
        serializer.is_valid(raise_exception=True)
        membership = serializer.save()
        data = EmployeeSerializer(membership).data
        # Shown once to the admin so they can hand it to the new employee.
        data["temporary_password"] = membership.temporary_password
        return Response(data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        membership = self.get_object()
        serializer = EmployeeUpdateSerializer(
            membership, data=request.data, partial=True, context={"request": request}
        )
        serializer.is_valid(raise_exception=True)
        membership = serializer.save()
        return Response(EmployeeSerializer(membership).data)

    def destroy(self, request, *args, **kwargs):
        """Deactivate rather than delete, so history is preserved."""
        membership = self.get_object()
        if membership.user_id == request.user.id:
            raise ValidationError("You cannot deactivate your own account.")
        membership.user.is_active = False
        membership.user.save(update_fields=["is_active"])
        return Response(EmployeeSerializer(membership).data)
