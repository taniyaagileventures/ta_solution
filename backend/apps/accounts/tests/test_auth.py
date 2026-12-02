"""Sign-up with email verification, login with MFA, forced password change, and password change."""

from smtplib import SMTPException
from unittest import mock

from django.contrib.auth import get_user_model
from django.core import mail
from rest_framework import status
from rest_framework.test import APITestCase

from apps.accounts.models import EmailChallenge
from apps.organizations.models import Membership, Organization, Role

from .helpers import expire, last_code, skip_cooldown

User = get_user_model()

PASSWORD = "Str0ng-Passw0rd!"
NEW_PASSWORD = "An0ther-Passw0rd!"

REGISTER = "/api/auth/register-organization/"
LOGIN = "/api/auth/login/"


class RegistrationTests(APITestCase):
    payload = {
        "organization_name": "Globex Corp",
        "industry": "Software",
        "full_name": "Grace Admin",
        "email": "Grace@Globex.test",
        "password": PASSWORD,
    }

    def start(self, **overrides):
        return self.client.post(REGISTER, {**self.payload, **overrides}, format="json")

    def verify(self, challenge_id, code):
        return self.client.post(f"{REGISTER}verify/", {"challenge_id": challenge_id, "otp": code}, format="json")

    def test_starting_sign_up_emails_a_code_and_creates_nothing(self):
        res = self.start()
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertEqual(res.data["email"], "grace@globex.test")
        self.assertNotIn("access", res.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["grace@globex.test"])
        self.assertFalse(Organization.objects.exists())
        self.assertFalse(User.objects.exists())

    def test_the_pending_password_is_stored_hashed(self):
        res = self.start()
        stored = EmailChallenge.objects.get(pk=res.data["challenge_id"]).payload
        self.assertNotIn("password", stored)
        self.assertNotEqual(stored["password_hash"], PASSWORD)
        self.assertNotIn(PASSWORD, str(stored))

    def test_correct_code_creates_the_organization_and_admin(self):
        challenge_id = self.start().data["challenge_id"]
        res = self.verify(challenge_id, last_code())
        self.assertEqual(res.status_code, status.HTTP_201_CREATED, res.content)
        self.assertEqual(res.data["user"]["email"], "grace@globex.test")
        self.assertEqual(res.data["user"]["role"], Role.ORG_ADMIN)
        self.assertFalse(res.data["user"]["must_change_password"])
        self.assertTrue(res.data["access"] and res.data["refresh"])
        self.assertEqual(Organization.objects.get().slug, "globex-corp")
        self.assertTrue(User.objects.get().check_password(PASSWORD))

    def test_wrong_code_is_rejected_and_creates_nothing(self):
        challenge_id = self.start().data["challenge_id"]
        res = self.verify(challenge_id, "000000" if last_code() != "000000" else "111111")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("otp", res.data["errors"])
        self.assertFalse(Organization.objects.exists())

    def test_too_many_wrong_attempts_lock_the_code(self):
        challenge_id = self.start().data["challenge_id"]
        good = last_code()
        bad = "000000" if good != "000000" else "111111"
        for _ in range(5):
            self.verify(challenge_id, bad)
        res = self.verify(challenge_id, good)  # even the right code no longer works
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Too many", res.data["detail"])

    def test_expired_code_is_rejected(self):
        challenge_id = self.start().data["challenge_id"]
        expire(challenge_id)
        res = self.verify(challenge_id, last_code())
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("expired", res.data["detail"])

    def test_a_code_can_only_be_used_once(self):
        challenge_id = self.start().data["challenge_id"]
        code = last_code()
        self.assertEqual(self.verify(challenge_id, code).status_code, status.HTTP_201_CREATED)
        self.assertEqual(self.verify(challenge_id, code).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(Organization.objects.count(), 1)

    def test_unknown_challenge_is_rejected(self):
        res = self.verify("0b1e5f4e-6f47-4a53-a6a5-0d2f6f6f6f6f", "123456")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("challenge_id", res.data["errors"])

    def test_resend_has_a_cooldown_then_replaces_the_code(self):
        challenge_id = self.start().data["challenge_id"]
        first = last_code()

        too_soon = self.client.post(f"{REGISTER}resend/", {"challenge_id": challenge_id}, format="json")
        self.assertEqual(too_soon.status_code, status.HTTP_429_TOO_MANY_REQUESTS)

        skip_cooldown(challenge_id)
        res = self.client.post(f"{REGISTER}resend/", {"challenge_id": challenge_id}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertEqual(len(mail.outbox), 2)
        second = last_code()
        if second != first:  # a 1-in-a-million collision would make this check meaningless
            self.assertEqual(self.verify(challenge_id, first).status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.verify(challenge_id, second).status_code, status.HTTP_201_CREATED)

    def test_resend_is_limited(self):
        challenge_id = self.start().data["challenge_id"]
        for _ in range(4):  # 1 initial + 4 resends = 5 sends
            skip_cooldown(challenge_id)
            self.assertEqual(
                self.client.post(f"{REGISTER}resend/", {"challenge_id": challenge_id}, format="json").status_code, 200
            )
        skip_cooldown(challenge_id)
        res = self.client.post(f"{REGISTER}resend/", {"challenge_id": challenge_id}, format="json")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_starting_again_invalidates_the_earlier_code(self):
        first_challenge = self.start().data["challenge_id"]
        first_code = last_code()
        self.start()
        res = self.verify(first_challenge, first_code)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_duplicate_email_and_weak_password_are_rejected_up_front(self):
        User.objects.create_user(email="grace@globex.test", password=PASSWORD, full_name="Existing")
        res = self.start()
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("email", res.data["errors"])

        res = self.start(email="new@globex.test", password="12345678")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", res.data["errors"])
        self.assertEqual(len(mail.outbox), 0)

    def test_email_taken_between_request_and_verification(self):
        challenge_id = self.start().data["challenge_id"]
        code = last_code()
        User.objects.create_user(email="grace@globex.test", password=PASSWORD, full_name="Someone")
        res = self.verify(challenge_id, code)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(Organization.objects.exists())

    def test_email_delivery_failure_is_reported_and_leaves_nothing_behind(self):
        with mock.patch("apps.accounts.emails._send", side_effect=SMTPException("down")):
            res = self.start()
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertFalse(EmailChallenge.objects.exists())

    def test_organization_slugs_stay_unique(self):
        for email in ("a@globex.test", "b@globex.test"):
            challenge_id = self.start(email=email).data["challenge_id"]
            self.verify(challenge_id, last_code())
        self.assertEqual(Organization.objects.values("slug").distinct().count(), 2)


class LoginMfaTests(APITestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Acme", slug="acme")
        self.user = User.objects.create_user(email="ta@acme.test", password=PASSWORD, full_name="Tara TA")
        Membership.objects.create(user=self.user, organization=self.org, role=Role.TA)

    def credentials(self, password=PASSWORD):
        return self.client.post(LOGIN, {"email": "ta@acme.test", "password": password}, format="json")

    def verify(self, challenge_id, code):
        return self.client.post(f"{LOGIN}verify/", {"challenge_id": challenge_id, "otp": code}, format="json")

    def sign_in(self):
        challenge_id = self.credentials().data["challenge_id"]
        return self.verify(challenge_id, last_code())

    def test_correct_credentials_email_a_code_but_issue_no_tokens(self):
        res = self.credentials()
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertNotIn("access", res.data)
        self.assertNotIn("refresh", res.data)
        self.assertEqual(res.data["email"], "t***@acme.test")
        self.assertEqual(len(mail.outbox), 1)
        self.assertEqual(mail.outbox[0].to, ["ta@acme.test"])

    def test_correct_code_signs_the_user_in(self):
        res = self.sign_in()
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertEqual(res.data["user"]["role"], Role.TA)
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {res.data['access']}")
        self.assertEqual(self.client.get("/api/auth/me/").data["email"], "ta@acme.test")

    def test_wrong_password_is_unauthorized_and_sends_no_email(self):
        self.assertEqual(self.credentials("nope").status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(len(mail.outbox), 0)

    def test_wrong_code_does_not_sign_in(self):
        challenge_id = self.credentials().data["challenge_id"]
        good = last_code()
        res = self.verify(challenge_id, "000000" if good != "000000" else "111111")
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertNotIn("access", res.data)

    def test_a_signup_code_cannot_be_used_to_log_in(self):
        self.client.post(
            REGISTER,
            {
                "organization_name": "Other",
                "full_name": "Other Admin",
                "email": "o@other.test",
                "password": PASSWORD,
            },
            format="json",
        )
        signup_challenge = EmailChallenge.objects.get(purpose=EmailChallenge.Purpose.SIGNUP)
        res = self.verify(signup_challenge.id, last_code())
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_expired_code_is_rejected_and_resend_recovers(self):
        challenge_id = self.credentials().data["challenge_id"]
        expire(challenge_id)
        self.assertEqual(self.verify(challenge_id, last_code()).status_code, status.HTTP_400_BAD_REQUEST)

        skip_cooldown(challenge_id)
        res = self.client.post(f"{LOGIN}resend/", {"challenge_id": challenge_id}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK, res.content)
        self.assertEqual(self.verify(challenge_id, last_code()).status_code, status.HTTP_200_OK)

    def test_inactive_user_cannot_log_in(self):
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.credentials().status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertEqual(len(mail.outbox), 0)

    def test_deactivation_between_steps_blocks_login(self):
        challenge_id = self.credentials().data["challenge_id"]
        code = last_code()
        self.user.is_active = False
        self.user.save()
        self.assertEqual(self.verify(challenge_id, code).status_code, status.HTTP_400_BAD_REQUEST)

    def test_user_without_active_organization_cannot_log_in(self):
        self.org.is_active = False
        self.org.save()
        self.assertEqual(self.credentials().status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(len(mail.outbox), 0)

    def test_email_delivery_failure_is_reported(self):
        with mock.patch("apps.accounts.emails._send", side_effect=OSError("no route")):
            res = self.credentials()
        self.assertEqual(res.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertFalse(EmailChallenge.objects.exists())

    def test_refresh_issues_a_new_access_token(self):
        refresh = self.sign_in().data["refresh"]
        res = self.client.post("/api/auth/refresh/", {"refresh": refresh}, format="json")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("access", res.data)

    def test_me_requires_authentication(self):
        self.assertEqual(self.client.get("/api/auth/me/").status_code, status.HTTP_401_UNAUTHORIZED)


class PasswordTests(APITestCase):
    def setUp(self):
        self.org = Organization.objects.create(name="Acme", slug="acme")
        self.user = User.objects.create_user(email="ta@acme.test", password=PASSWORD, full_name="Tara TA")
        Membership.objects.create(user=self.user, organization=self.org, role=Role.TA)
        self.admin = User.objects.create_user(email="admin@acme.test", password=PASSWORD, full_name="Admin")
        Membership.objects.create(user=self.admin, organization=self.org, role=Role.ORG_ADMIN)
        self.client.force_authenticate(self.user)

    def change(self, current=PASSWORD, new=NEW_PASSWORD):
        return self.client.post(
            "/api/auth/change-password/", {"current_password": current, "new_password": new}, format="json"
        )

    def test_change_password(self):
        bad = self.change(current="wrong")
        self.assertEqual(bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("current_password", bad.data["errors"])

        self.assertEqual(self.change(new="123").status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(self.change(new=PASSWORD).status_code, status.HTTP_400_BAD_REQUEST)  # must differ

        self.assertEqual(self.change().status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password(NEW_PASSWORD))

    def test_temporary_password_must_be_changed_before_anything_else(self):
        self.user.must_change_password = True
        self.user.save()

        me = self.client.get("/api/auth/me/")
        self.assertEqual(me.status_code, status.HTTP_200_OK)
        self.assertTrue(me.data["must_change_password"])

        blocked = self.client.get("/api/job-requests/")
        self.assertEqual(blocked.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("temporary password", blocked.data["detail"])

        self.assertEqual(self.change().status_code, status.HTTP_200_OK)
        self.assertFalse(self.client.get("/api/auth/me/").data["must_change_password"])
        self.assertEqual(self.client.get("/api/job-requests/").status_code, status.HTTP_200_OK)

    def test_admin_endpoints_are_also_blocked_until_the_password_is_changed(self):
        self.admin.must_change_password = True
        self.admin.save()
        self.client.force_authenticate(self.admin)
        self.assertEqual(self.client.get("/api/employees/").status_code, status.HTTP_403_FORBIDDEN)
