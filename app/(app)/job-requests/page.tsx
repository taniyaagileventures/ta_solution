"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, Card, Modal, PageHeader, Spinner } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { JobRequest } from "@/lib/types";

const LABELS: Record<string, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
  onsite: "Onsite",
  hybrid: "Hybrid",
  remote: "Remote",
  fresher: "Fresher",
  junior: "Junior",
  mid: "Mid",
  senior: "Senior",
  lead: "Lead",
  "12th": "12th",
  diploma: "Diploma",
  graduate: "Graduate",
  post_graduate: "Post-graduate",
  phd: "PhD",
  per_month: "per month",
  per_year: "per year",
  health_insurance: "Health insurance",
  pf: "PF",
  bonus: "Bonus",
  paid_leave: "Paid leave",
  gratuity: "Gratuity",
  learning_budget: "Learning budget",
};
const label = (v: string) => LABELS[v] ?? v;

const fmtDate = (d: string) => new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" });
const salary = (r: JobRequest) =>
  r.salary_min === null || r.salary_max === null
    ? "Not specified"
    : `${r.currency} ${Number(r.salary_min).toLocaleString()} – ${Number(r.salary_max).toLocaleString()} ${label(r.salary_period)}`;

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
            <Details r={selected} />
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

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="grid gap-1 sm:grid-cols-[160px_1fr]">
      <dt className="text-xs uppercase tracking-wide text-muted sm:pt-0.5">{k}</dt>
      <dd className="text-sm">{v}</dd>
    </div>
  );
}

function Tags({ items }: { items: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((s) => (
        <span key={s} className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs text-brand">
          {s}
        </span>
      ))}
    </div>
  );
}

function Details({ r }: { r: JobRequest }) {
  const benefits = [...r.benefits.map(label), ...(r.benefits_other ? [r.benefits_other] : [])];
  return (
    <dl className="space-y-3">
      <Row k="Department" v={r.department} />
      <Row k="Job type" v={label(r.job_type)} />
      <Row k="Work mode" v={label(r.work_mode)} />
      <Row k="Location" v={r.location} />
      <Row k="Openings" v={r.openings} />
      <Row k="Experience level" v={label(r.experience_level)} />
      <Row k="Experience" v={`${r.experience_min} – ${r.experience_max} years`} />
      <Row k="Minimum education" v={label(r.minimum_education)} />
      <Row k="Technical skills" v={<Tags items={r.skills_technical} />} />
      <Row k="Soft skills" v={<Tags items={r.skills_soft} />} />
      <Row k="Job summary" v={<p className="whitespace-pre-wrap">{r.job_summary}</p>} />
      <Row
        k="Responsibilities"
        v={
          <ul className="list-disc space-y-1 pl-4">
            {r.key_responsibilities
              .split("\n")
              .map((l) => l.trim())
              .filter(Boolean)
              .map((l, i) => (
                <li key={i}>{l}</li>
              ))}
          </ul>
        }
      />
      <Row k="Salary range" v={salary(r)} />
      <Row k="Benefits" v={benefits.length ? <Tags items={benefits} /> : "Not specified"} />
      <Row k="Raised by" v={`${r.raised_by_name} on ${fmtDate(r.created_at)}`} />
    </dl>
  );
}
