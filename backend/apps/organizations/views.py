from django.db.models import Count, Q
from rest_framework import status, viewsets
from rest_framework.exceptions import ValidationError
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.emails import send_employee_credentials

from .models import Membership
from .permissions import IsOrgAdmin, get_membership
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
    """Role catalog with active member counts per role. Organization admins only."""

    permission_classes = [IsOrgAdmin]

    def get(self, request):
        caller = get_membership(request)
        counts = dict(
            Membership.objects.filter(organization=caller.organization, user__is_active=True)
            .values_list("role")
            .annotate(n=Count("id"))
        )
        roles = [
            {**role, "key": role["key"].value, "member_count": counts.get(role["key"].value, 0)}
            for role in ROLE_CATALOG
        ]
        return Response(roles)


class EmployeeViewSet(viewsets.ModelViewSet):
    """Employees of the caller's organization. Organization admins only; tenant-scoped."""

    permission_classes = [IsOrgAdmin]
    http_method_names = ["get", "post", "patch", "delete", "head", "options"]

    def get_serializer_class(self):
        return EmployeeSerializer

    def get_queryset(self):
        caller = get_membership(self.request)
        qs = Membership.objects.filter(organization=caller.organization).select_related("user")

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
        if (state := params.get("status")) in ("active", "inactive"):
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
        data["email_sent"] = send_employee_credentials(
            to=data["email"],
            full_name=data["full_name"],
            organization=membership.organization.name,
            temporary_password=membership.temporary_password,
        )
        if not data["email_sent"]:
            # Delivery failed: show the password once so the admin can share it another way.
            data["temporary_password"] = membership.temporary_password
        return Response(data, status=status.HTTP_201_CREATED)

    def partial_update(self, request, *args, **kwargs):
        membership = self.get_object()
        serializer = EmployeeUpdateSerializer(membership, data=request.data, partial=True, context={"request": request})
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
