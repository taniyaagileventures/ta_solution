"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Card, Modal, PageHeader, Spinner } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { RequestDetails, label } from "@/components/job-request-details";
import type { JobRequest } from "@/lib/types";

export default function JobRequestsPage() {
  const { user } = useAuth();
  const [requests, setRequests] = useState<JobRequest[] | null>(null);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<JobRequest | null>(null);

  const allowed = user?.role === "org_admin" || user?.role === "ta";
  const isAdmin = user?.role === "org_admin";

  useEffect(() => {
    if (!allowed) return;
    api
      .get<JobRequest[]>("/job-requests/")
      .then(setRequests)
      .catch((e) => {
        setError(e instanceof ApiError ? e.message : "Could not load job requests.");
        setRequests([]);
      });
  }, [allowed]);

  if (!user) return null;
  if (!allowed) {
    return (
      <>
        <PageHeader title="Job requests" />
        <Alert>Only organization admins and talent acquisition can view job requests.</Alert>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Job requests"
        description={
          isAdmin
            ? "Raise job requests for your organization. Talent Acquisition sees them here."
            : "Job requests raised by your organization admin."
        }
        action={
          isAdmin && (
            <Link
              href="/job-requests/new"
              className="inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-contrast hover:bg-brand-hover"
            >
              Raise job request
            </Link>
          )
        }
      />

      {error && <Alert>{error}</Alert>}

      {!requests ? (
        <Spinner />
      ) : requests.length === 0 ? (
        <Card className="p-10 text-center text-sm text-muted">
          No job requests yet.{isAdmin && " Raise the first one to get started."}
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Request</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">Department</th>
                  <th className="px-4 py-3 font-medium">Openings</th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">Type</th>
                  <th className="hidden px-4 py-3 font-medium lg:table-cell">Location</th>
                  <th className="hidden px-4 py-3 font-medium lg:table-cell">Level</th>
                  {isAdmin && <th className="px-4 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border border-t border-border">
                {requests.map((r) => (
                  <tr key={r.id} className="cursor-pointer hover:bg-surface-muted" onClick={() => setSelected(r)}>
                    <td className="px-4 py-3">
                      <button
                        className="text-left font-medium text-brand hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelected(r);
                        }}
                      >
                        {r.job_title}
                      </button>
                      <p className="text-xs text-muted">{r.reference}</p>
                    </td>
                    <td className="hidden px-4 py-3 text-muted md:table-cell">{r.department}</td>
                    <td className="px-4 py-3">{r.openings}</td>
                    <td className="hidden px-4 py-3 text-muted sm:table-cell">
                      {label(r.job_type)} · {label(r.work_mode)}
                    </td>
                    <td className="hidden px-4 py-3 text-muted lg:table-cell">{r.location}</td>
                    <td className="hidden px-4 py-3 text-muted lg:table-cell">{label(r.experience_level)}</td>
                    {isAdmin && (
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/job-requests/${r.id}/edit`}
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex h-8 items-center rounded-lg px-3 text-sm font-medium transition hover:bg-surface-muted"
                        >
                          Edit
                        </Link>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal
        open={!!selected}
        title={selected ? `${selected.reference} · ${selected.job_title}` : ""}
        onClose={() => setSelected(null)}
      >
        {selected && (
          <div className="space-y-6">
            <RequestDetails r={selected} />
            {isAdmin && (
              <div className="flex justify-end border-t border-border pt-4">
                <Link
                  href={`/job-requests/${selected.id}/edit`}
                  className="inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-contrast hover:bg-brand-hover"
                >
                  Edit request
                </Link>
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
