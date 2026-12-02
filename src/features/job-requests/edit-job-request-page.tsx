"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, PageHeader, Spinner } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/features/auth/auth-provider";
import type { JobRequest } from "@/lib/types";
import { JobRequestEditor } from "@/features/job-requests/components/job-request-form";

export default function EditJobRequestClient() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const isAdmin = user?.role === "org_admin";

  const [jobRequest, setJobRequest] = useState<JobRequest | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user || !isAdmin || !id) return;
    let active = true;
    api
      .get<JobRequest>(`/job-requests/${id}/`)
      .then((data) => {
        if (active) setJobRequest(data);
      })
      .catch((e) => {
        if (active) setError(e instanceof ApiError ? e.message : "Could not load job request.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [user, isAdmin, id]);

  if (!user) return null;
  if (!isAdmin) {
    return (
      <>
        <Link href="/job-requests" className="mb-3 inline-block text-sm text-muted hover:text-foreground">
          ← Job requests
        </Link>
        <PageHeader title="Edit job request" />
        <Alert>Only organization admins can edit job requests.</Alert>
      </>
    );
  }

  if (loading) {
    return (
      <>
        <Link href="/job-requests" className="mb-3 inline-block text-sm text-muted hover:text-foreground">
          ← Job requests
        </Link>
        <Spinner />
      </>
    );
  }

  if (error || !jobRequest) {
    return (
      <>
        <Link href="/job-requests" className="mb-3 inline-block text-sm text-muted hover:text-foreground">
          ← Job requests
        </Link>
        <PageHeader title="Edit job request" />
        <Alert>{error || "Job request not found."}</Alert>
      </>
    );
  }

  return (
    <>
      <Link href="/job-requests" className="mb-3 inline-block text-sm text-muted hover:text-foreground">
        ← Job requests
      </Link>
      <PageHeader
        title={`Edit ${jobRequest.reference}`}
        description="Update this hiring request. Talent Acquisition sees changes immediately."
      />
      <JobRequestEditor key={jobRequest.id} mode="edit" initialRequest={jobRequest} />
    </>
  );
}
