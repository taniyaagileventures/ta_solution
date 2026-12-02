"""Job description approval workflow: TA submits, the admin approves or asks for changes, TA publishes."""

from unittest import mock

from django.core import mail

from ..models import JDStatus, JobDescription
from .base import HiringTestCase


class JdApprovalTests(HiringTestCase):
    def setUp(self):
        super().setUp()
        self.jd_url = f"{self.url}job-description/"
        self.jd = JobDescription.objects.create(
            job_request=self.job_request,
            title="Backend Engineer",
            overview="Build APIs.",
            responsibilities=["Design services"],
            required_qualifications=["3+ years"],
            created_by=self.ta,
        )
        self.second_admin = self._make_member("admin2@acme.test", "Second Admin", self.org, "org_admin")

    @staticmethod
    def body(overview):
        return {
            "title": "Backend Engineer",
            "overview": overview,
            "responsibilities": ["a"],
            "required_qualifications": ["b"],
        }

    def act(self, who, action, **data):
        self.login(who)
        return self.client.post(f"{self.jd_url}{action}/", data, format="json")

    def status(self):
        self.jd.refresh_from_db()
        return self.jd.status

    def submit(self):
        res = self.act("ta@acme.test", "submit")
        self.assertEqual(res.status_code, 200, res.content)
        return res

    def test_new_job_descriptions_start_as_drafts(self):
        self.assertEqual(self.status(), JDStatus.DRAFT)

    def test_submit_moves_to_pending_and_emails_every_admin(self):
        res = self.submit()
        self.assertEqual(res.data["status"], JDStatus.PENDING_APPROVAL)
        self.assertEqual(res.data["submitted_by_name"], "TA User")
        recipients = sorted(m.to[0] for m in mail.outbox)
        self.assertEqual(recipients, ["admin2@acme.test", "admin@acme.test"])
        self.assertIn("REQ-0001", mail.outbox[0].body)
        self.assertNotIn("admin@beta.test", recipients)  # other organizations are never notified

    def test_inactive_admins_are_not_emailed(self):
        self.second_admin.is_active = False
        self.second_admin.save()
        self.submit()
        self.assertEqual([m.to[0] for m in mail.outbox], ["admin@acme.test"])

    def test_submit_still_succeeds_if_email_delivery_fails(self):
        with mock.patch("apps.accounts.emails._send", side_effect=OSError("down")):
            res = self.act("ta@acme.test", "submit")
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.status(), JDStatus.PENDING_APPROVAL)

    def test_cannot_submit_twice_or_edit_while_pending(self):
        self.submit()
        self.assertEqual(self.act("ta@acme.test", "submit").status_code, 400)
        res = self.client.put(
            self.jd_url,
            {"title": "X", "overview": "Y", "responsibilities": ["a"], "required_qualifications": ["b"]},
            format="json",
        )
        self.assertEqual(res.status_code, 400)
        self.assertIn("awaiting approval", res.data["detail"])

    def test_approve_notifies_the_submitting_ta(self):
        self.submit()
        mail.outbox.clear()
        res = self.act("admin@acme.test", "approve", feedback="Looks great.")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data["status"], JDStatus.APPROVED)
        self.assertEqual(res.data["reviewed_by_name"], "Admin User")
        self.assertEqual([m.to[0] for m in mail.outbox], ["ta@acme.test"])
        self.assertIn("Looks great.", mail.outbox[0].body)
        self.assertIn("Approved", mail.outbox[0].subject)

    def test_request_changes_requires_feedback_and_emails_it_to_the_ta(self):
        self.submit()
        mail.outbox.clear()
        self.assertEqual(self.act("admin@acme.test", "request-changes").status_code, 400)
        self.assertEqual(self.act("admin@acme.test", "request-changes", feedback="  ").status_code, 400)
        self.assertEqual(self.status(), JDStatus.PENDING_APPROVAL)

        res = self.act("admin@acme.test", "request-changes", feedback="Add salary range.")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data["status"], JDStatus.CHANGES_REQUESTED)
        self.assertEqual(res.data["review_feedback"], "Add salary range.")
        self.assertEqual([m.to[0] for m in mail.outbox], ["ta@acme.test"])
        self.assertIn("Add salary range.", mail.outbox[0].body)

    def test_ta_can_revise_and_resubmit_after_feedback(self):
        self.submit()
        self.act("admin@acme.test", "request-changes", feedback="Add salary range.")
        self.login("ta@acme.test")
        res = self.client.put(
            self.jd_url,
            {
                "title": "Backend Engineer",
                "overview": "v2",
                "responsibilities": ["a"],
                "required_qualifications": ["b"],
            },
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["status"], JDStatus.CHANGES_REQUESTED)  # still open until resubmitted
        resubmitted = self.act("ta@acme.test", "submit")
        self.assertEqual(resubmitted.data["status"], JDStatus.PENDING_APPROVAL)
        self.assertEqual(resubmitted.data["review_feedback"], "")  # old feedback is cleared

    def test_publish_only_after_approval(self):
        self.assertEqual(self.act("ta@acme.test", "publish").status_code, 400)  # draft
        self.submit()
        self.assertEqual(self.act("ta@acme.test", "publish").status_code, 400)  # pending
        self.act("admin@acme.test", "request-changes", feedback="Fix.")
        self.assertEqual(self.act("ta@acme.test", "publish").status_code, 400)  # changes requested
        self.act("ta@acme.test", "submit")
        self.act("admin@acme.test", "approve")

        res = self.act("ta@acme.test", "publish")
        self.assertEqual(res.status_code, 200, res.content)
        self.assertEqual(res.data["status"], JDStatus.PUBLISHED)
        self.assertIsNotNone(res.data["published_at"])
        self.assertEqual(self.act("ta@acme.test", "publish").status_code, 400)  # already published

    def test_editing_an_approved_or_published_description_requires_approval_again(self):
        self.submit()
        self.act("admin@acme.test", "approve")
        self.act("ta@acme.test", "publish")
        self.login("ta@acme.test")
        res = self.client.put(
            self.jd_url,
            {
                "title": "Backend Engineer",
                "overview": "edited",
                "responsibilities": ["a"],
                "required_qualifications": ["b"],
            },
            format="json",
        )
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.data["status"], JDStatus.DRAFT)
        self.assertIsNone(res.data["published_at"])

    def test_roles_are_enforced(self):
        self.assertEqual(self.act("admin@acme.test", "submit").status_code, 403)  # only TA submits
        self.assertEqual(self.act("int@acme.test", "submit").status_code, 403)
        self.submit()
        self.assertEqual(self.act("ta@acme.test", "approve").status_code, 403)  # only the admin reviews
        self.assertEqual(self.act("ta@acme.test", "request-changes", feedback="x").status_code, 403)
        self.assertEqual(self.act("emp@acme.test", "approve").status_code, 403)
        self.assertEqual(self.status(), JDStatus.PENDING_APPROVAL)
        self.act("admin@acme.test", "approve")
        self.assertEqual(self.act("admin@acme.test", "publish").status_code, 403)  # only the TA publishes

    def test_other_organizations_cannot_review(self):
        self.submit()
        res = self.act("admin@beta.test", "approve")
        self.assertEqual(res.status_code, 404)
        self.assertEqual(self.status(), JDStatus.PENDING_APPROVAL)

    def test_workflow_without_a_job_description_is_rejected(self):
        self.jd.delete()
        self.assertEqual(self.act("ta@acme.test", "submit").status_code, 400)

    def test_status_is_visible_on_the_job_request(self):
        self.submit()
        self.login("admin@acme.test")
        data = self.client.get(self.url).data["job_description"]
        self.assertEqual(data["status"], JDStatus.PENDING_APPROVAL)
        self.assertEqual(data["status_label"], "Awaiting approval")
