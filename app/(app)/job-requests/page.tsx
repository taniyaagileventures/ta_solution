"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Card, Modal, PageHeader, Spinner, cx } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { JobRequest } from "@/lib/types";

const LABELS: Record<string, string> = {
  full_time: "Full-Time",
  contract: "Contract",
  intern: "Intern",
  onsite: "Onsite",
  hybrid: "Hybrid",
  remote: "Remote",
  new: "New Hiring",
  backfill: "Backfill",
  replacement: "Replacement",
  high: "High",
  medium: "Medium",
  low: "Low",
};
const label = (v: string) => LABELS[v] ?? v;

const priorityTone: Record<string, string> = {
  high: "bg-danger-soft text-danger",
  medium: "bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300",
  low: "bg-surface-muted text-muted",
};

function PriorityBadge({ value }: { value: string }) {
  return (
    <span className={cx("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", priorityTone[value])}>
      {label(value)}
    </span>
  );
}

const fmtDate = (d: string) => new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" });
const money = (r: JobRequest) =>
  `${r.currency} ${Number(r.salary_min).toLocaleString()} – ${Number(r.salary_max).toLocaleString()}`;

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
            ? "Raise hiring requests for your organization. Talent Acquisition sees them here."
            : "Hiring requests raised by your organization admin."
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
                  <th className="px-4 py-3 font-medium">Positions</th>
                  <th className="px-4 py-3 font-medium">Priority</th>
                  <th className="hidden px-4 py-3 font-medium sm:table-cell">Target joining</th>
                  <th className="hidden px-4 py-3 font-medium lg:table-cell">Hiring manager</th>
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
                    <td className="px-4 py-3">{r.positions}</td>
                    <td className="px-4 py-3">
                      <PriorityBadge value={r.priority} />
                    </td>
                    <td className="hidden px-4 py-3 text-muted sm:table-cell">{fmtDate(r.target_joining_date)}</td>
                    <td className="hidden px-4 py-3 text-muted lg:table-cell">{r.hiring_manager_name}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={!!selected} title={selected ? `${selected.reference} · ${selected.job_title}` : ""} onClose={() => setSelected(null)}>
        {selected && <Details r={selected} />}
      </Modal>
    </>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[160px_1fr]">
      <dt className="text-xs uppercase tracking-wide text-muted sm:pt-0.5">{k}</dt>
      <dd className="text-sm">{v}</dd>
    </div>
  );
}

function Details({ r }: { r: JobRequest }) {
  return (
    <dl className="space-y-3">
      <Row k="Department" v={r.department} />
      <Row k="Hiring manager" v={r.hiring_manager_name} />
      <Row k="Positions" v={r.positions} />
      <Row k="Employment" v={`${label(r.employment_type)} · ${label(r.work_mode)} · ${r.work_location}`} />
      <Row k="Hiring type" v={label(r.hiring_type)} />
      <Row k="Priority" v={<PriorityBadge value={r.priority} />} />
      <Row k="Target joining" v={fmtDate(r.target_joining_date)} />
      <Row k="Description" v={<p className="whitespace-pre-wrap">{r.job_description}</p>} />
      <Row
        k="Required skills"
        v={
          <div className="flex flex-wrap gap-1.5">
            {r.required_skills.map((s) => (
              <span key={s} className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs text-brand">
                {s}
              </span>
            ))}
          </div>
        }
      />
      <Row k="Min. experience" v={`${Number(r.minimum_experience)} years`} />
      <Row k="Education" v={r.education_qualification} />
      <Row k="Salary / budget" v={`${money(r)} per year`} />
      <Row k="Reason for hiring" v={<p className="whitespace-pre-wrap">{r.business_justification}</p>} />
      <Row k="Raised by" v={`${r.raised_by_name} on ${fmtDate(r.created_at)}`} />
    </dl>
  );
}
