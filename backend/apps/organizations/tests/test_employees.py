"""Employee management: creation, updates, deactivation and the self-protection rules."""

import re
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.tests.helpers import last_code
from apps.organizations.models import Membership, Organization, Role

User = get_user_model()


class EmployeeManagementTests(APITestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Acme", slug="acme")
        self.other_org = Organization.objects.create(name="Beta", slug="beta")
        self.admin = self._member("admin@acme.test", self.org, Role.ORG_ADMIN)
        self.employee = self._member("emp@acme.test", self.org, Role.EMPLOYEE)
        self.outsider = self._member("out@beta.test", self.other_org, Role.EMPLOYEE)
        self.client.force_authenticate(self.admin)

    @staticmethod
    def _member(email, org, role):
        user = User.objects.create_user(email=email, password="Password123!", full_name=email.split("@")[0])
        Membership.objects.create(user=user, organization=org, role=role)
        return user

    def test_create_emails_the_credentials_and_forces_a_password_change(self):
        res = self.client.post(
            "/api/employees/",
            {"full_name": "New Hire", "email": "New.Hire@Acme.test", "role": Role.TA},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        self.assertEqual(res.data["email"], "new.hire@acme.test")
        self.assertEqual(res.data["role"], Role.TA)
        self.assertTrue(res.data["email_sent"])
        self.assertNotIn("temporary_password", res.data)  # the password travels by email only

        self.assertEqual(len(mail.outbox), 1)
        message = mail.outbox[0]
        self.assertEqual(message.to, ["new.hire@acme.test"])
        self.assertIn("new.hire@acme.test", message.body)
        temp = re.search(r"Temporary password:\s*(\S+)", message.body).group(1)

        # The temporary password works for step one of login, and the account is flagged for a change.
        self.client.force_authenticate(None)
        login = self.client.post("/api/auth/login/", {"email": "new.hire@acme.test", "password": temp}, format="json")
        self.assertEqual(login.status_code, status.HTTP_200_OK, login.content)
        self.assertNotIn("access", login.data)
        signed_in = self.client.post(
            "/api/auth/login/verify/",
            {"challenge_id": login.data["challenge_id"], "otp": last_code()},
            format="json",
        )
        self.assertEqual(signed_in.status_code, status.HTTP_200_OK, signed_in.content)
        self.assertTrue(signed_in.data["user"]["must_change_password"])

    def test_if_the_email_cannot_be_sent_the_password_is_returned_once(self):
        with mock.patch("apps.accounts.emails._send", side_effect=OSError("down")):
            res = self.client.post("/api/employees/", {"full_name": "No Mail", "email": "nm@acme.test"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        self.assertFalse(res.data["email_sent"])
        self.assertTrue(res.data["temporary_password"])

    def test_duplicate_email_is_rejected(self):
        res = self.client.post("/api/employees/", {"full_name": "Dup", "email": "EMP@acme.test"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", res.data["errors"])

    def test_delete_deactivates_and_patch_reactivates(self):
        url = f"/api/employees/{self.employee.membership.id}/"
        res = self.client.delete(url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertFalse(res.data["is_active"])
        self.assertTrue(User.objects.filter(pk=self.employee.pk).exists())  # history is preserved

        res = self.client.patch(url, {"is_active": True}, format="json")
        self.assertTrue(res.data["is_active"])

    def test_admin_can_update_details_and_role(self):
        url = f"/api/employees/{self.employee.membership.id}/"
        res = self.client.patch(url, {"role": Role.INTERVIEWER, "job_title": "Staff Engineer"}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data["role"], Role.INTERVIEWER)
        self.assertEqual(res.data["job_title"], "Staff Engineer")

    def test_admin_cannot_demote_or_deactivate_themselves(self):
        url = f"/api/employees/{self.admin.membership.id}/"
        self.assertEqual(self.client.patch(url, {"role": Role.EMPLOYEE}, format="json").status_code, 400)
        self.assertEqual(self.client.patch(url, {"is_active": False}, format="json").status_code, 400)
        self.assertEqual(self.client.delete(url).status_code, 400)

    def test_other_organizations_employees_are_invisible(self):
        url = f"/api/employees/{self.outsider.membership.id}/"
        self.assertEqual(self.client.get(url).status_code, status.HTTP_404_NOT_FOUND)
        emails = {e["email"] for e in self.client.get("/api/employees/").data}
        self.assertNotIn("out@beta.test", emails)

    def test_list_filters(self):
        self.client.delete(f"/api/employees/{self.employee.membership.id}/")
        by_status = self.client.get("/api/employees/", {"status": "inactive"}).data
        self.assertEqual([e["email"] for e in by_status], ["emp@acme.test"])
        by_role = self.client.get("/api/employees/", {"role": Role.ORG_ADMIN}).data
        self.assertEqual([e["email"] for e in by_role], ["admin@acme.test"])
        by_query = self.client.get("/api/employees/", {"q": "emp"}).data
        self.assertEqual([e["email"] for e in by_query], ["emp@acme.test"])
