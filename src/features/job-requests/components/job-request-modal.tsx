"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { fmtDate } from "@/lib/format";
import { label } from "@/lib/labels";
import { Alert, Button, Modal, TagInput, TextAreaField, TextField, cx } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/features/auth/auth-provider";
import type { JobDescription, JobRequest } from "@/lib/types";
import { JdWorkflow } from "./jd-workflow";

/* ---------- small building blocks ---------- */

const Chip = ({ children, tone = "brand" }: { children: ReactNode; tone?: "brand" | "muted" }) => (
  <span
    className={cx(
      "rounded-full px-2.5 py-1 text-xs font-medium",
      tone === "brand" ? "bg-brand-soft text-brand" : "bg-surface-muted text-foreground",
    )}
  >
    {children}
  </span>
);

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted">{title}</h3>
      {children}
    </section>
  );
}

function Fact({ k, v }: { k: string; v: ReactNode }) {
  return (
    <div className="rounded-xl border border-border bg-surface-muted/60 px-3 py-2.5">
      <dt className="text-[11px] uppercase tracking-wide text-muted">{k}</dt>
      <dd className="mt-0.5 text-sm font-medium">{v}</dd>
    </div>
  );
}

const Bullets = ({ items, ordered }: { items: string[]; ordered?: boolean }) => {
  const Tag = ordered ? "ol" : "ul";
  return (
    <Tag className={cx("space-y-1.5 pl-5 text-sm", ordered ? "list-decimal" : "list-disc")}>
      {items.map((i, n) => (
        <li key={n}>{i}</li>
      ))}
    </Tag>
  );
};

const lines = (s: string) =>
  s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

/* ---------- request details (structured) ---------- */

function RequestInfo({ r }: { r: JobRequest }) {
  const hasSalary = r.salary_min !== null && r.salary_max !== null;
  const benefits = [...r.benefits.map(label), ...(r.benefits_other ? [r.benefits_other] : [])];
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <Chip>{label(r.job_type)}</Chip>
        <Chip>{label(r.work_mode)}</Chip>
        <Chip>{label(r.experience_level)}</Chip>
        <span className="ml-auto text-xs text-muted">
          Raised by <span className="font-medium text-foreground">{r.raised_by_name}</span> · {fmtDate(r.created_at)}
        </span>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Fact k="Department" v={r.department} />
        <Fact k="Location" v={r.location} />
        <Fact k="Openings" v={r.openings} />
        <Fact k="Experience" v={`${r.experience_min} – ${r.experience_max} yrs`} />
        <Fact k="Education" v={label(r.minimum_education)} />
        <div className="col-span-2 sm:col-span-3">
          <Fact
            k="Salary range"
            v={
              hasSalary
                ? `${r.currency} ${Number(r.salary_min).toLocaleString()} – ${Number(r.salary_max).toLocaleString()} ${label(r.salary_period)}`
                : "Not specified"
            }
          />
        </div>
      </dl>

      <Section title="Required skills">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-16 text-xs text-muted">Technical</span>
            {r.skills_technical.map((s) => (
              <Chip key={s}>{s}</Chip>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 w-16 text-xs text-muted">Soft</span>
            {r.skills_soft.map((s) => (
              <Chip key={s} tone="muted">
                {s}
              </Chip>
            ))}
          </div>
        </div>
      </Section>

      <Section title="Job summary">
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{r.job_summary}</p>
      </Section>

      <Section title="Key responsibilities">
        <Bullets items={lines(r.key_responsibilities)} ordered />
      </Section>

      <Section title="Benefits">
        {benefits.length ? (
          <div className="flex flex-wrap gap-1.5">
            {benefits.map((b) => (
              <Chip key={b} tone="muted">
                {b}
              </Chip>
            ))}
          </div>
        ) : (
          <p className="text-sm text-muted">Not specified</p>
        )}
      </Section>
    </div>
  );
}

/* ---------- job description: view ---------- */

function JdView({ jd }: { jd: JobDescription }) {
  return (
    <div className="space-y-6">
      <div className="rounded-2xl bg-[image:var(--hero)] p-5 text-white">
        <p className="text-xs uppercase tracking-wide opacity-80">Job description</p>
        <h3 className="mt-1 text-xl font-semibold">{jd.title}</h3>
        <p className="mt-2 text-xs opacity-80">
          {jd.source === "ai" ? "Generated with AI" : "Written manually"} · {jd.created_by_name || "TA"} · updated{" "}
          {fmtDate(jd.updated_at)}
        </p>
      </div>
      <Section title="Overview">
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{jd.overview}</p>
      </Section>
      <Section title="Responsibilities">
        <Bullets items={jd.responsibilities} />
      </Section>
      <Section title="Required qualifications">
        <Bullets items={jd.required_qualifications} />
      </Section>
      {jd.preferred_qualifications.length > 0 && (
        <Section title="Preferred qualifications">
          <Bullets items={jd.preferred_qualifications} />
        </Section>
      )}
      {jd.skills.length > 0 && (
        <Section title="Skills">
          <div className="flex flex-wrap gap-1.5">
            {jd.skills.map((s) => (
              <Chip key={s}>{s}</Chip>
            ))}
          </div>
        </Section>
      )}
      {jd.compensation && (
        <Section title="Compensation">
          <p className="text-sm">{jd.compensation}</p>
        </Section>
      )}
      {jd.benefits.length > 0 && (
        <Section title="Benefits">
          <Bullets items={jd.benefits} />
        </Section>
      )}
      {jd.additional_info && (
        <Section title="Additional information">
          <p className="whitespace-pre-wrap text-sm">{jd.additional_info}</p>
        </Section>
      )}
    </div>
  );
}

/* ---------- job description: editor ---------- */

interface JdForm {
  title: string;
  overview: string;
  responsibilities: string;
  required_qualifications: string;
  preferred_qualifications: string;
  skills: string[];
  compensation: string;
  benefits: string;
  additional_info: string;
}

const toForm = (jd: Partial<JobDescription> & { title: string }): JdForm => ({
  title: jd.title,
  overview: jd.overview ?? "",
  responsibilities: (jd.responsibilities ?? []).join("\n"),
  required_qualifications: (jd.required_qualifications ?? []).join("\n"),
  preferred_qualifications: (jd.preferred_qualifications ?? []).join("\n"),
  skills: jd.skills ?? [],
  compensation: jd.compensation ?? "",
  benefits: (jd.benefits ?? []).join("\n"),
  additional_info: jd.additional_info ?? "",
});

function JdEditor({
  requestId,
  initial,
  source,
  warnings,
  onSaved,
  onCancel,
  onRegenerate,
}: {
  requestId: string;
  initial: JdForm;
  source: "ai" | "manual";
  warnings: string[];
  onSaved: (jd: JobDescription) => void;
  onCancel: () => void;
  onRegenerate: () => void;
}) {
  const [form, setForm] = useState(initial);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  const set = (k: keyof JdForm) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));
  const err = (k: string) => fieldErrors[k]?.[0];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setFieldErrors({});
    try {
      const jd = await api.put<JobDescription>(`/job-requests/${requestId}/job-description/`, {
        title: form.title,
        overview: form.overview,
        responsibilities: lines(form.responsibilities),
        required_qualifications: lines(form.required_qualifications),
        preferred_qualifications: lines(form.preferred_qualifications),
        skills: form.skills,
        compensation: form.compensation,
        benefits: lines(form.benefits),
        additional_info: form.additional_info,
        source,
      });
      onSaved(jd);
    } catch (e) {
      if (e instanceof ApiError) {
        setFieldErrors(e.errors);
        if (!Object.keys(e.errors).length) setError(e.message);
      } else setError("Could not save the job description.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={save} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Chip>{source === "ai" ? "AI draft — review and edit before saving" : "Writing manually"}</Chip>
        <Button type="button" variant="secondary" className="h-8 px-3" onClick={onRegenerate}>
          {source === "ai" ? "Regenerate with AI" : "Generate with AI instead"}
        </Button>
      </div>
      {warnings.length > 0 && (
        <Alert>
          The AI could not fully satisfy these checks, please review:
          <ul className="mt-1 list-disc pl-5">
            {warnings.map((w) => (
              <li key={w}>{w}</li>
            ))}
          </ul>
        </Alert>
      )}
      {error && <Alert>{error}</Alert>}
      <TextField label="Title" required value={form.title} onChange={set("title")} error={err("title")} />
      <TextAreaField
        label="Overview"
        required
        value={form.overview}
        onChange={set("overview")}
        error={err("overview")}
      />
      <TextAreaField
        label="Responsibilities"
        required
        rows={6}
        hint="One per line."
        value={form.responsibilities}
        onChange={set("responsibilities")}
        error={err("responsibilities")}
      />
      <TextAreaField
        label="Required qualifications"
        required
        rows={5}
        hint="One per line."
        value={form.required_qualifications}
        onChange={set("required_qualifications")}
        error={err("required_qualifications")}
      />
      <TextAreaField
        label="Preferred qualifications"
        rows={3}
        hint="One per line (optional)."
        value={form.preferred_qualifications}
        onChange={set("preferred_qualifications")}
        error={err("preferred_qualifications")}
      />
      <TagInput
        label="Skills"
        value={form.skills}
        onChange={(skills) => setForm((f) => ({ ...f, skills }))}
        error={err("skills")}
        placeholder="Type a skill and press Enter"
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Compensation"
          value={form.compensation}
          onChange={set("compensation")}
          error={err("compensation")}
        />
        <TextAreaField
          label="Benefits"
          rows={3}
          hint="One per line (optional)."
          value={form.benefits}
          onChange={set("benefits")}
          error={err("benefits")}
        />
      </div>
      <TextAreaField
        label="Additional information"
        rows={3}
        value={form.additional_info}
        onChange={set("additional_info")}
        error={err("additional_info")}
      />
      <div className="flex justify-end gap-2 border-t border-border pt-4">
        <Button type="button" variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          Save job description
        </Button>
      </div>
    </form>
  );
}

/* ---------- the modal ---------- */

type Mode = "view" | "generating" | "editor";

export function JobRequestModal({
  request,
  onClose,
  onBack,
  onJdSaved,
  initialTab = "request",
}: {
  request: JobRequest;
  initialTab?: "request" | "jd";
  onClose: () => void;
  /** Shown as "Back to list" when the modal was opened from a list. */
  onBack?: () => void;
  onJdSaved?: (requestId: string, jd: JobDescription) => void;
}) {
  const { user } = useAuth();
  const isTA = user?.role === "ta";
  const isAdmin = user?.role === "org_admin";

  const [tab, setTab] = useState<"request" | "jd">(initialTab);
  const [jd, setJd] = useState<JobDescription | null>(request.job_description);
  const [mode, setMode] = useState<Mode>("view");
  const [draft, setDraft] = useState<{ form: JdForm; source: "ai" | "manual"; warnings: string[] } | null>(null);
  const [genError, setGenError] = useState("");

  async function generate() {
    const previous = mode;
    setTab("jd");
    setMode("generating");
    setGenError("");
    try {
      const out = await api.post<Partial<JobDescription> & { title: string; warnings: string[] }>(
        `/job-requests/${request.id}/job-description/generate/`,
      );
      setDraft({ form: toForm(out), source: "ai", warnings: out.warnings ?? [] });
      setMode("editor");
    } catch (e) {
      setGenError(e instanceof ApiError ? e.message : "Could not generate the job description.");
      setMode(previous === "editor" ? "editor" : "view");
    }
  }

  function writeManually() {
    setTab("jd");
    setGenError("");
    setDraft({ form: toForm(jd ?? { title: request.job_title }), source: jd?.source ?? "manual", warnings: [] });
    setMode("editor");
  }

  const tabBtn = (id: "request" | "jd", text: string) => (
    <button
      role="tab"
      aria-selected={tab === id}
      onClick={() => setTab(id)}
      className={cx(
        "-mb-px border-b-2 px-4 py-2.5 text-sm font-medium transition",
        tab === id ? "border-brand text-brand" : "border-transparent text-muted hover:text-foreground",
      )}
    >
      {text}
      {id === "jd" && jd && <span className="ml-2 inline-block size-1.5 rounded-full bg-success align-middle" />}
    </button>
  );

  return (
    <Modal open size="xl" title={`${request.reference} · ${request.job_title}`} onClose={onClose}>
      <div role="tablist" className="mb-5 flex gap-1 border-b border-border">
        {tabBtn("request", "Request details")}
        {tabBtn("jd", "Job description")}
      </div>

      {tab === "request" && (
        <div className="space-y-6">
          <RequestInfo r={request} />
          {isTA && !jd && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-brand-soft p-4">
              <p className="text-sm font-medium">No job description yet for this request.</p>
              <Button onClick={generate}>Generate with AI</Button>
            </div>
          )}
        </div>
      )}

      {tab === "jd" && (
        <div>
          {genError && (
            <div className="mb-4">
              <Alert>{genError}</Alert>
            </div>
          )}

          {mode === "generating" && (
            <div className="grid place-items-center gap-3 py-16 text-center" role="status">
              <span className="size-8 animate-spin rounded-full border-2 border-brand border-t-transparent" />
              <p className="text-sm font-medium">Drafting the job description…</p>
              <p className="max-w-sm text-xs text-muted">
                The AI agent is using every detail from this request, then checking its own draft against it.
              </p>
            </div>
          )}

          {mode === "editor" && draft && (
            <JdEditor
              key={draft.form.title + draft.source + draft.warnings.length + draft.form.overview.length}
              requestId={request.id}
              initial={draft.form}
              source={draft.source}
              warnings={draft.warnings}
              onCancel={() => setMode("view")}
              onRegenerate={generate}
              onSaved={(saved) => {
                setJd(saved);
                setMode("view");
                onJdSaved?.(request.id, saved);
              }}
            />
          )}

          {mode === "view" && jd && (
            <div className="space-y-5">
              <JdWorkflow
                requestId={request.id}
                jd={jd}
                role={user?.role}
                onChange={(next) => {
                  setJd(next);
                  onJdSaved?.(request.id, next);
                }}
              />
              <JdView jd={jd} />
              {isTA && jd.status !== "pending_approval" && (
                <div className="flex flex-wrap justify-end gap-2 border-t border-border pt-4">
                  <Button variant="secondary" onClick={generate}>
                    Regenerate with AI
                  </Button>
                  <Button onClick={writeManually}>Edit job description</Button>
                </div>
              )}
            </div>
          )}

          {mode === "view" && !jd && (
            <div className="space-y-4 py-2">
              {isTA ? (
                <>
                  <p className="text-sm text-muted">
                    Create the job description for this request. Either option can be edited before you save.
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <button
                      onClick={generate}
                      className="group rounded-2xl bg-[image:var(--hero)] p-5 text-left text-white shadow-[var(--shadow)] transition hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)]"
                    >
                      <p className="text-base font-semibold">Generate with AI</p>
                      <p className="mt-1 text-sm opacity-85">
                        An AI agent drafts the JD from every input in this request and checks it for accuracy.
                      </p>
                    </button>
                    <button
                      onClick={writeManually}
                      className="rounded-2xl border border-border bg-surface p-5 text-left shadow-[var(--shadow)] transition hover:-translate-y-0.5 hover:border-brand"
                    >
                      <p className="text-base font-semibold">Write manually</p>
                      <p className="mt-1 text-sm text-muted">Start from a blank form and write the JD yourself.</p>
                    </button>
                  </div>
                </>
              ) : (
                <p className="py-10 text-center text-sm text-muted">
                  Talent Acquisition has not prepared a job description for this request yet.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {(onBack || isAdmin) && (
        <div className="mt-6 flex justify-between gap-2 border-t border-border pt-4">
          {onBack ? (
            <Button variant="secondary" onClick={onBack}>
              ← Back to list
            </Button>
          ) : (
            <span />
          )}
          {isAdmin && (
            <Link
              href={`/job-requests/${request.id}/edit`}
              className="inline-flex h-10 items-center rounded-lg bg-[image:var(--hero)] px-4 text-sm font-medium text-white hover:brightness-110"
            >
              Edit
            </Link>
          )}
        </div>
      )}
    </Modal>
  );
}
