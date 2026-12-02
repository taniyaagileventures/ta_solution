"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Card, PageHeader, SelectField, TextAreaField, TextField } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Employee, JobRequestForm } from "@/lib/types";

const INITIAL = {
  job_title: "",
  department: "",
  hiring_manager: "",
  positions: "1",
  employment_type: "",
  work_mode: "",
  work_location: "",
  hiring_type: "",
  priority: "",
  target_joining_date: "",
  job_description: "",
  required_skills: "",
  minimum_experience: "",
  education_qualification: "",
  salary_min: "",
  salary_max: "",
  currency: "INR",
  business_justification: "",
};
type FormState = typeof INITIAL;

const SECTIONS = [
  "Position information",
  "Hiring details",
  "Candidate requirements",
  "Compensation",
  "Business justification",
];

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold">
        <span className="mr-2 inline-grid size-6 place-items-center rounded-full bg-brand-soft text-xs text-brand">
          {n}
        </span>
        {title}
      </h2>
      <div className="mt-5 grid gap-4 sm:grid-cols-2">{children}</div>
    </Card>
  );
}

const span2 = "sm:col-span-2";

export default function NewJobRequestPage() {
  const { user } = useAuth();
  const router = useRouter();
  const isAdmin = user?.role === "org_admin";

  const [opts, setOpts] = useState<JobRequestForm | null>(null);
  const [managers, setManagers] = useState<Employee[]>([]);
  const [form, setForm] = useState<FormState>(INITIAL);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn || !isAdmin) return;
    api.get<JobRequestForm>("/job-request-form/").then(setOpts).catch(() => setError("Could not load the form."));
    api.get<Employee[]>("/employees/?status=active").then(setManagers).catch(() => {});
  }, [signedIn, isAdmin]);

  if (!user) return null;
  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Raise job request" />
        <Alert>Only organization admins can raise job requests.</Alert>
      </>
    );
  }

  const set =
    (k: keyof FormState) =>
    (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));
  const err = (k: string) => errors[k]?.[0];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setErrors({});
    try {
      await api.post("/job-requests/", {
        ...form,
        positions: Number(form.positions),
        required_skills: form.required_skills.split(",").map((s) => s.trim()).filter(Boolean),
      });
      router.push("/job-requests");
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(e.errors);
        setError(
          Object.keys(e.errors).length
            ? "Please fix the highlighted fields."
            : e.message,
        );
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else setError("Could not submit the request.");
    } finally {
      setBusy(false);
    }
  }

  const options = (list?: { value: string; label: string }[]) => [
    <option key="" value="">
      Select…
    </option>,
    ...(list ?? []).map((o) => (
      <option key={o.value} value={o.value}>
        {o.label}
      </option>
    )),
  ];

  const skills = form.required_skills.split(",").map((s) => s.trim()).filter(Boolean);

  return (
    <>
      <Link href="/job-requests" className="mb-3 inline-block text-sm text-muted hover:text-foreground">
        ← Job requests
      </Link>
      <PageHeader
        title="Raise job request"
        description="Talent Acquisition will see this request as soon as you submit it."
      />

      <form onSubmit={submit} className="space-y-6" noValidate={false}>
        <div className="rounded-lg bg-brand-soft px-4 py-3 text-sm">
          <p className="font-medium text-brand">
            All fields marked <span className="text-danger">*</span> are required.
          </p>
          <p className="mt-1 text-muted">
            {SECTIONS.map((s, i) => `${i + 1}. ${s}`).join("  ·  ")}
          </p>
        </div>
        {error && <Alert>{error}</Alert>}

        <Section n={1} title="Position information">
          <TextField label="Job title" required value={form.job_title} onChange={set("job_title")} error={err("job_title")} />
          <TextField label="Department" required value={form.department} onChange={set("department")} error={err("department")} />
          <SelectField label="Hiring manager" required value={form.hiring_manager} onChange={set("hiring_manager")} error={err("hiring_manager")}>
            <option value="">Select employee…</option>
            {managers.map((m) => (
              <option key={m.id} value={m.id}>
                {m.full_name}
                {m.job_title ? ` — ${m.job_title}` : ""}
              </option>
            ))}
          </SelectField>
          <TextField label="Number of positions" type="number" min={1} required value={form.positions} onChange={set("positions")} error={err("positions")} />
          <SelectField label="Employment type" required value={form.employment_type} onChange={set("employment_type")} error={err("employment_type")}>
            {options(opts?.employment_types)}
          </SelectField>
          <SelectField label="Work mode" required value={form.work_mode} onChange={set("work_mode")} error={err("work_mode")}>
            {options(opts?.work_modes)}
          </SelectField>
          <div className={span2}>
            <TextField label="Work location" required value={form.work_location} onChange={set("work_location")} error={err("work_location")} />
          </div>
        </Section>

        <Section n={2} title="Hiring details">
          <SelectField label="Hiring type" required value={form.hiring_type} onChange={set("hiring_type")} error={err("hiring_type")}>
            {options(opts?.hiring_types)}
          </SelectField>
          <SelectField label="Hiring priority" required value={form.priority} onChange={set("priority")} error={err("priority")}>
            {options(opts?.priorities)}
          </SelectField>
          <TextField
            label="Target joining date"
            type="date"
            required
            min={new Date().toISOString().slice(0, 10)}
            value={form.target_joining_date}
            onChange={set("target_joining_date")}
            error={err("target_joining_date")}
          />
        </Section>

        <Section n={3} title="Candidate requirements">
          <div className={span2}>
            <TextAreaField label="Job description / role summary" required value={form.job_description} onChange={set("job_description")} error={err("job_description")} />
          </div>
          <div className={span2}>
            <TextField
              label="Required skills"
              required
              value={form.required_skills}
              onChange={set("required_skills")}
              error={err("required_skills")}
              hint="Separate skills with commas, e.g. Python, Django, PostgreSQL"
            />
            {skills.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {skills.map((s) => (
                  <span key={s} className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs text-brand">
                    {s}
                  </span>
                ))}
              </div>
            )}
          </div>
          <TextField
            label="Minimum experience (years)"
            type="number"
            min={0}
            step="0.5"
            required
            value={form.minimum_experience}
            onChange={set("minimum_experience")}
            error={err("minimum_experience")}
          />
          <TextField label="Education qualification" required value={form.education_qualification} onChange={set("education_qualification")} error={err("education_qualification")} />
        </Section>

        <Section n={4} title="Compensation">
          <TextField label="Currency" required maxLength={3} value={form.currency} onChange={set("currency")} error={err("currency")} />
          <div />
          <TextField label="Salary / budget — minimum (per year)" type="number" min={0} required value={form.salary_min} onChange={set("salary_min")} error={err("salary_min")} />
          <TextField label="Salary / budget — maximum (per year)" type="number" min={0} required value={form.salary_max} onChange={set("salary_max")} error={err("salary_max")} />
        </Section>

        <Section n={5} title="Business justification">
          <div className={span2}>
            <TextAreaField label="Reason for hiring" required value={form.business_justification} onChange={set("business_justification")} error={err("business_justification")} />
          </div>
        </Section>

        <div className="flex justify-end gap-2">
          <Link
            href="/job-requests"
            className="inline-flex h-10 items-center rounded-lg border border-border bg-surface px-4 text-sm font-medium hover:bg-surface-muted"
          >
            Cancel
          </Link>
          <Button type="submit" loading={busy}>
            Submit request
          </Button>
        </div>
      </form>
    </>
  );
}
