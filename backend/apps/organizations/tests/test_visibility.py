"""Organization settings, roles, and employees are admin-only."""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.organizations.models import Membership, Organization, Role

User = get_user_model()


class OrganizationVisibilityTests(APITestCase):
    """Organization settings, roles, and employees are admin-only."""

    def setUp(self):
        org = Organization.objects.create(name="Acme", slug="acme")
        self.users = {}
        for role in Role.values:
            u = User.objects.create_user(email=f"{role}@acme.test", password="Password123!", full_name=role)
            Membership.objects.create(user=u, organization=org, role=role)
            self.users[role] = u

    def test_organization_endpoint_is_admin_only(self):
        for role, user in self.users.items():
            self.client.force_authenticate(user=user)
            expected = status.HTTP_200_OK if role == Role.ORG_ADMIN else status.HTTP_403_FORBIDDEN
            self.assertEqual(self.client.get("/api/organization/").status_code, expected, role)

    def test_roles_endpoint_is_admin_only(self):
        self.client.force_authenticate(user=self.users[Role.ORG_ADMIN])
        res = self.client.get("/api/roles/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data), 4)
        self.assertTrue(all(r["member_count"] == 1 for r in res.data))

        for role in (Role.TA, Role.INTERVIEWER, Role.EMPLOYEE):
            self.client.force_authenticate(user=self.users[role])
            self.assertEqual(self.client.get("/api/roles/").status_code, status.HTTP_403_FORBIDDEN, role)

    def test_employees_endpoint_is_admin_only(self):
        self.client.force_authenticate(user=self.users[Role.ORG_ADMIN])
        list_res = self.client.get("/api/employees/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(list_res.data), 4)
        detail_url = f"/api/employees/{self.users[Role.EMPLOYEE].membership.id}/"
        self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_200_OK)

        for role in (Role.TA, Role.INTERVIEWER, Role.EMPLOYEE):
            self.client.force_authenticate(user=self.users[role])
            self.assertEqual(self.client.get("/api/employees/").status_code, status.HTTP_403_FORBIDDEN, role)
            self.assertEqual(self.client.get(detail_url).status_code, status.HTTP_403_FORBIDDEN, role)
