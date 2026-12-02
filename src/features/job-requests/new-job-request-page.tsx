"use client";

import Link from "next/link";
import { Alert, PageHeader } from "@/components/ui";
import { useAuth } from "@/features/auth/auth-provider";
import { JobRequestEditor } from "@/features/job-requests/components/job-request-form";

export default function NewJobRequestPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "org_admin";

  if (!user) return null;
  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Raise job request" />
        <Alert>Only organization admins can raise job requests.</Alert>
      </>
    );
  }

  return (
    <>
      <Link href="/job-requests" className="mb-3 inline-block text-sm text-muted hover:text-foreground">
        ← Job requests
      </Link>
      <PageHeader
        title="Raise job request"
        description="Talent Acquisition will see this request as soon as you submit it."
      />
      <JobRequestEditor mode="create" />
    </>
  );
}
