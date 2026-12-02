import type { ReactNode } from "react";
import type { JobRequest } from "@/lib/types";

export const LABELS: Record<string, string> = {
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
export const label = (v: string) => LABELS[v] ?? v;

export const fmtDate = (d: string) => new Date(d).toLocaleDateString(undefined, { dateStyle: "medium" });
const salary = (r: JobRequest) =>
  r.salary_min === null || r.salary_max === null
    ? "Not specified"
    : `${r.currency} ${Number(r.salary_min).toLocaleString()} – ${Number(r.salary_max).toLocaleString()} ${label(r.salary_period)}`;


function Row({ k, v }: { k: string; v: ReactNode }) {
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

export function RequestDetails({ r }: { r: JobRequest }) {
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
