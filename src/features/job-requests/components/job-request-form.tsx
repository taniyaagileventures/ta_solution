"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Alert, Button, Card, SelectField, TagInput, TextAreaField, TextField } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import type { Employee, JobRequest, JobRequestForm, Option } from "@/lib/types";

interface FormState {
  job_title: string;
  department: string;
  job_type: string;
  work_mode: string;
  location: string;
  openings: string;
  experience_level: string;
  experience_min: string;
  experience_max: string;
  minimum_education: string;
  skills_technical: string[];
  skills_soft: string[];
  job_summary: string;
  key_responsibilities: string;
  salary_min: string;
  salary_max: string;
  salary_period: string;
  currency: string;
  benefits: string[];
  benefits_other: string;
}

const INITIAL: FormState = {
  job_title: "",
  department: "",
  job_type: "",
  work_mode: "",
  location: "",
  openings: "1",
  experience_level: "",
  experience_min: "",
  experience_max: "",
  minimum_education: "",
  skills_technical: [],
  skills_soft: [],
  job_summary: "",
  key_responsibilities: "",
  salary_min: "",
  salary_max: "",
  salary_period: "per_year",
  currency: "INR",
  benefits: [],
  benefits_other: "",
};

const SECTIONS = ["Position", "Experience & education", "Skills", "Role details", "Salary & benefits (optional)"];

function toFormState(r?: JobRequest): FormState {
  if (!r) return INITIAL;
  return {
    job_title: r.job_title,
    department: r.department,
    job_type: r.job_type,
    work_mode: r.work_mode,
    location: r.location,
    openings: String(r.openings),
    experience_level: r.experience_level,
    experience_min: String(r.experience_min),
    experience_max: String(r.experience_max),
    minimum_education: r.minimum_education,
    skills_technical: r.skills_technical,
    skills_soft: r.skills_soft,
    job_summary: r.job_summary,
    key_responsibilities: r.key_responsibilities,
    salary_min: r.salary_min === null ? "" : String(Number(r.salary_min)),
    salary_max: r.salary_max === null ? "" : String(Number(r.salary_max)),
    salary_period: r.salary_period,
    currency: r.currency,
    benefits: r.benefits,
    benefits_other: r.benefits_other,
  };
}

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

const selectOptions = (list?: Option[]) => [
  <option key="" value="">
    Select…
  </option>,
  ...(list ?? []).map((o) => (
    <option key={o.value} value={o.value}>
      {o.label}
    </option>
  )),
];

export function JobRequestEditor({ mode, initialRequest }: { mode: "create" | "edit"; initialRequest?: JobRequest }) {
  const router = useRouter();
  const [opts, setOpts] = useState<JobRequestForm | null>(null);
  const [departments, setDepartments] = useState<string[]>([]);
  const [form, setForm] = useState<FormState>(() => toFormState(initialRequest));
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get<JobRequestForm>("/job-request-form/")
      .then(setOpts)
      .catch(() => setError("Could not load the form."));
    // Suggest the organization's existing departments.
    api
      .get<Employee[]>("/employees/")
      .then((list) => setDepartments([...new Set(list.map((e) => e.department).filter(Boolean))].sort()))
      .catch(() => {});
  }, []);

  const set =
    (k: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
      setForm((f) => ({ ...f, [k]: e.target.value }));
  const err = (k: string) => errors[k]?.[0];

  const toggleBenefit = (value: string) =>
    setForm((f) => ({
      ...f,
      benefits: f.benefits.includes(value) ? f.benefits.filter((b) => b !== value) : [...f.benefits, value],
    }));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setErrors({});

    const hasSalary = form.salary_min !== "" || form.salary_max !== "";
    const payload = {
      ...form,
      openings: Number(form.openings),
      experience_min: Number(form.experience_min),
      experience_max: Number(form.experience_max),
      salary_min: hasSalary ? form.salary_min || null : null,
      salary_max: hasSalary ? form.salary_max || null : null,
    };

    try {
      if (mode === "edit" && initialRequest) {
        await api.patch(`/job-requests/${initialRequest.id}/`, payload);
      } else {
        await api.post("/job-requests/", payload);
      }
      router.push("/job-requests");
    } catch (e) {
      if (e instanceof ApiError) {
        setErrors(e.errors);
        setError(Object.keys(e.errors).length ? "Please fix the highlighted fields." : e.message);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        setError(mode === "edit" ? "Could not save changes." : "Could not submit the request.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="rounded-lg bg-brand-soft px-4 py-3 text-sm">
        <p className="font-medium text-brand">
          Fields marked <span className="text-danger">*</span> are required. Salary and benefits are optional.
        </p>
        <p className="mt-1 text-muted">{SECTIONS.map((s, i) => `${i + 1}. ${s}`).join("  ·  ")}</p>
      </div>
      {error && <Alert>{error}</Alert>}

      <Section n={1} title="Position">
        <TextField
          label="Job title"
          required
          value={form.job_title}
          onChange={set("job_title")}
          error={err("job_title")}
        />
        <TextField
          label="Department"
          required
          list="department-options"
          value={form.department}
          onChange={set("department")}
          error={err("department")}
          hint={departments.length ? "Pick an existing department or type a new one" : undefined}
        />
        <datalist id="department-options">
          {departments.map((d) => (
            <option key={d} value={d} />
          ))}
        </datalist>
        <SelectField label="Job type" required value={form.job_type} onChange={set("job_type")} error={err("job_type")}>
          {selectOptions(opts?.job_types)}
        </SelectField>
        <SelectField
          label="Work mode"
          required
          value={form.work_mode}
          onChange={set("work_mode")}
          error={err("work_mode")}
        >
          {selectOptions(opts?.work_modes)}
        </SelectField>
        <TextField label="Location" required value={form.location} onChange={set("location")} error={err("location")} />
        <TextField
          label="Number of openings"
          type="number"
          min={1}
          required
          value={form.openings}
          onChange={set("openings")}
          error={err("openings")}
        />
      </Section>

      <Section n={2} title="Experience & education">
        <SelectField
          label="Experience level"
          required
          value={form.experience_level}
          onChange={set("experience_level")}
          error={err("experience_level")}
        >
          {selectOptions(opts?.experience_levels)}
        </SelectField>
        <SelectField
          label="Minimum education"
          required
          value={form.minimum_education}
          onChange={set("minimum_education")}
          error={err("minimum_education")}
        >
          {selectOptions(opts?.education_levels)}
        </SelectField>
        <TextField
          label="Experience — min years"
          type="number"
          min={0}
          required
          value={form.experience_min}
          onChange={set("experience_min")}
          error={err("experience_min")}
        />
        <TextField
          label="Experience — max years"
          type="number"
          min={0}
          required
          value={form.experience_max}
          onChange={set("experience_max")}
          error={err("experience_max")}
        />
      </Section>

      <Section n={3} title="Skills">
        <div className={span2}>
          <TagInput
            label="Required skills: technical"
            required
            value={form.skills_technical}
            onChange={(skills_technical) => setForm((f) => ({ ...f, skills_technical }))}
            error={err("skills_technical")}
            placeholder="e.g. Python"
          />
        </div>
        <div className={span2}>
          <TagInput
            label="Required skills: soft"
            required
            value={form.skills_soft}
            onChange={(skills_soft) => setForm((f) => ({ ...f, skills_soft }))}
            error={err("skills_soft")}
            placeholder="e.g. Communication"
          />
        </div>
      </Section>

      <Section n={4} title="Role details">
        <div className={span2}>
          <TextAreaField
            label="Job summary"
            required
            rows={4}
            value={form.job_summary}
            onChange={set("job_summary")}
            error={err("job_summary")}
            hint="3 to 5 lines"
          />
        </div>
        <div className={span2}>
          <TextAreaField
            label="Key responsibilities"
            required
            rows={5}
            value={form.key_responsibilities}
            onChange={set("key_responsibilities")}
            error={err("key_responsibilities")}
            hint="One point per line"
          />
        </div>
      </Section>

      <Section n={5} title="Salary & benefits (optional)">
        <TextField
          label="Salary — minimum"
          type="number"
          min={0}
          value={form.salary_min}
          onChange={set("salary_min")}
          error={err("salary_min")}
        />
        <TextField
          label="Salary — maximum"
          type="number"
          min={0}
          value={form.salary_max}
          onChange={set("salary_max")}
          error={err("salary_max")}
        />
        <SelectField
          label="Paid"
          value={form.salary_period}
          onChange={set("salary_period")}
          error={err("salary_period")}
        >
          {(opts?.salary_periods ?? []).map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </SelectField>
        <TextField
          label="Currency"
          maxLength={3}
          value={form.currency}
          onChange={set("currency")}
          error={err("currency")}
        />

        <fieldset className={span2}>
          <legend className="text-sm font-medium">Benefits</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {(opts?.benefits ?? []).map((b) => (
              <label key={b.value} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={form.benefits.includes(b.value)}
                  onChange={() => toggleBenefit(b.value)}
                  className="size-4 accent-[var(--brand)]"
                />
                {b.label}
              </label>
            ))}
          </div>
          {err("benefits") && <p className="mt-1 text-xs text-danger">{err("benefits")}</p>}
        </fieldset>
        <div className={span2}>
          <TextField
            label="Other benefits"
            value={form.benefits_other}
            onChange={set("benefits_other")}
            error={err("benefits_other")}
          />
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
          {mode === "edit" ? "Save changes" : "Submit request"}
        </Button>
      </div>
    </form>
  );
}
