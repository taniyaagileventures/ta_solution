from rest_framework.permissions import BasePermission

from .models import Role


def get_membership(request):
    user = request.user
    if not user or not user.is_authenticated:
        return None
    return getattr(user, "membership", None)


class HasOrganization(BasePermission):
    """Authenticated user who belongs to an active organization."""

    message = "You do not belong to an active organization."

    def has_permission(self, request, view):
        m = get_membership(request)
        if not (m and m.organization.is_active):
            return False
        # Accounts created with a temporary password must choose their own before using anything else.
        if request.user.must_change_password and not getattr(view, "allow_password_change", False):
            self.message = "You must change your temporary password before continuing."
            return False
        return True


class IsOrgAdmin(HasOrganization):
    message = "Only organization admins can do this."

    def has_permission(self, request, view):
        return super().has_permission(request, view) and (get_membership(request).role == Role.ORG_ADMIN)
