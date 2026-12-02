"""Organization registration, login, profile and password change."""

from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.organizations.models import Membership, Organization, Role

User = get_user_model()

PASSWORD = "Str0ng-Passw0rd!"


class RegistrationTests(APITestCase):
    payload = {
        "organization_name": "Globex Corp",
        "industry": "Software",
        "full_name": "Grace Admin",
        "email": "Grace@Globex.test",
        "password": PASSWORD,
    }

    def test_registration_creates_organization_and_admin(self):
        res = self.client.post("/api/auth/register-organization/", self.payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        self.assertEqual(res.data["user"]["email"], "grace@globex.test")
        self.assertEqual(res.data["user"]["role"], Role.ORG_ADMIN)
        self.assertEqual(res.data["user"]["organization"]["name"], "Globex Corp")
        self.assertTrue(res.data["access"] and res.data["refresh"])
        self.assertEqual(Organization.objects.get().slug, "globex-corp")

    def test_duplicate_email_is_rejected(self):
        self.client.post("/api/auth/register-organization/", self.payload, format="json")
        res = self.client.post("/api/auth/register-organization/", self.payload, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", res.data["errors"])

    def test_weak_password_is_rejected(self):
        res = self.client.post(
            "/api/auth/register-organization/", {**self.payload, "password": "12345678"}, format="json"
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", res.data["errors"])
        self.assertFalse(Organization.objects.exists())

    def test_organization_slugs_stay_unique(self):
        self.client.post("/api/auth/register-organization/", self.payload, format="json")
        second = {**self.payload, "email": "other@globex.test"}
        self.client.post("/api/auth/register-organization/", second, format="json")
        self.assertEqual(Organization.objects.values("slug").distinct().count(), 2)


class SessionTests(APITestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Acme", slug="acme")
        self.user = User.objects.create_user(email="ta@acme.test", password=PASSWORD, full_name="Tara TA")
        Membership.objects.create(user=self.user, organization=self.org, role=Role.TA)

    def _login(self, password=PASSWORD):
        return self.client.post("/api/auth/login/", {"email": "ta@acme.test", "password": password}, format="json")

    def test_login_returns_tokens_and_profile(self):
        res = self._login()
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertEqual(res.data["user"]["role"], Role.TA)

        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertEqual(me.data["email"], "ta@acme.test")

    def test_wrong_password_is_unauthorized(self):
        self.assertEqual(self._login("nope").status_code, status.HTTP_401_UNAUTHORIZED)

    def test_inactive_user_cannot_log_in(self):
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self._login().status_code, status.HTTP_401_UNAUTHORIZED)

    def test_user_without_active_organization_cannot_log_in(self):
        self.org.is_active = False
        self.org.save()
        self.assertEqual(self._login().status_code, status.HTTP_400_BAD_REQUEST)

    def test_refresh_issues_a_new_access_token(self):
        refresh = self._login().data["refresh"]
        res = self.client.post("/api/auth/refresh/", {"refresh": refresh}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("access", res.data)

    def test_me_requires_authentication(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, status.HTTP_401_UNAUTHORIZED)

    def test_change_password(self):
        self.client.force_authenticate(self.user)
        bad = self.client.post(
            "/api/auth/change-password/",
            {"current_password": "wrong", "new_password": "An0ther-Passw0rd!"},
            format="json",
        )
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("current_password", bad.data["errors"])

        weak = self.client.post(
            "/api/auth/change-password/", {"current_password": PASSWORD, "new_password": "123"}, format="json"
        )
        self.assertEqual(weak.status_code, status.HTTP_400_BAD_REQUEST)

        ok = self.client.post(
            "/api/auth/change-password/",
            {"current_password": PASSWORD, "new_password": "An0ther-Passw0rd!"},
            format="json",
        )
        self.assertEqual(ok.status_code, status.HTTP_200_OK)
        self.client.force_authenticate(None)
        self.assertEqual(self._login("An0ther-Passw0rd!").status_code, status.HTTP_200_OK)
