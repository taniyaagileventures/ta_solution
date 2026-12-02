"use client";

import { useState } from "react";
import { Alert, Button, TextAreaField, cx } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { fmtDate } from "@/lib/format";
import type { JdStatus, JobDescription, RoleKey } from "@/lib/types";

const STATUS_STYLE: Record<JdStatus, string> = {
  draft: "bg-surface-muted text-foreground",
  pending_approval: "bg-amber-100 text-amber-800",
  changes_requested: "bg-red-100 text-red-700",
  approved: "bg-emerald-100 text-emerald-800",
  published: "bg-brand-soft text-brand",
};

export function JdStatusBadge({ status, label }: { status: JdStatus; label: string }) {
  return (
    <span className={cx("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS_STYLE[status])}>
      {label}
    </span>
  );
}

/** What the person looking at the job description should know or do next. */
function guidance(jd: JobDescription, role?: RoleKey): string {
  switch (jd.status) {
    case "draft":
      return role === "ta"
        ? "Happy with it? Send it to your organization admin for approval."
        : "Talent Acquisition is still preparing this job description.";
    case "pending_approval":
      return role === "org_admin"
        ? `${jd.submitted_by_name || "Talent Acquisition"} is waiting for your approval.`
        : "Waiting for the organization admin to review it.";
    case "changes_requested":
      return role === "ta"
        ? "Update the job description to address the feedback, then send it again."
        : "Sent back to Talent Acquisition for changes.";
    case "approved":
      return role === "ta"
        ? "Approved. Publish it to the career portal when you are ready."
        : "Approved. Talent Acquisition can now publish it.";
    case "published":
      return `Published${jd.published_at ? ` on ${fmtDate(jd.published_at)}` : ""}.`;
  }
}

/** Status, admin feedback and the next action for the job description's approval workflow. */
export function JdWorkflow({
  requestId,
  jd,
  role,
  onChange,
}: {
  requestId: string;
  jd: JobDescription;
  role?: RoleKey;
  onChange: (jd: JobDescription) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [reviewing, setReviewing] = useState<"approve" | "changes" | null>(null);
  const [feedback, setFeedback] = useState("");

  async function run(action: string, body?: object) {
    setBusy(true);
    setError("");
    try {
      onChange(await api.post<JobDescription>(`/job-requests/${requestId}/job-description/${action}/`, body));
      setReviewing(null);
      setFeedback("");
    } catch (e) {
      setError(
        e instanceof ApiError ? (e.errors.feedback?.[0] ?? e.message) : "Something went wrong. Please try again.",
      );
    } finally {
      setBusy(false);
    }
  }

  const isTA = role === "ta";
  const isAdmin = role === "org_admin";
  const showFeedback = !!jd.review_feedback && (jd.status === "changes_requested" || jd.status === "approved");

  return (
    <div className="space-y-3 rounded-2xl border border-border bg-surface-muted/50 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <JdStatusBadge status={jd.status} label={jd.status_label} />
        <p className="min-w-0 flex-1 text-sm text-muted">{guidance(jd, role)}</p>
      </div>

      {showFeedback && (
        <div
          className={cx(
            "rounded-xl p-3 text-sm",
            jd.status === "changes_requested" ? "bg-red-50 text-red-900" : "bg-emerald-50 text-emerald-900",
          )}
        >
          <p className="text-xs font-semibold uppercase tracking-wide opacity-70">
            Feedback{jd.reviewed_by_name ? ` from ${jd.reviewed_by_name}` : ""}
            {jd.reviewed_at ? ` · ${fmtDate(jd.reviewed_at)}` : ""}
          </p>
          <p className="mt-1 whitespace-pre-wrap">{jd.review_feedback}</p>
        </div>
      )}

      {error && <Alert>{error}</Alert>}

      {isTA && (jd.status === "draft" || jd.status === "changes_requested") && (
        <div className="flex justify-end">
          <Button loading={busy} onClick={() => run("submit")}>
            {jd.status === "draft" ? "Send for approval" : "Send for approval again"}
          </Button>
        </div>
      )}

      {isTA && jd.status === "approved" && (
        <div className="flex justify-end">
          <Button loading={busy} onClick={() => run("publish")}>
            Publish to career portal
          </Button>
        </div>
      )}

      {isAdmin && jd.status === "pending_approval" && (
        <div className="space-y-3">
          {reviewing && (
            <TextAreaField
              label={reviewing === "changes" ? "What should change?" : "Note for Talent Acquisition (optional)"}
              rows={3}
              value={feedback}
              onChange={(e) => setFeedback(e.target.value)}
              maxLength={2000}
              autoFocus
            />
          )}
          <div className="flex flex-wrap justify-end gap-2">
            {reviewing ? (
              <>
                <Button variant="secondary" onClick={() => setReviewing(null)} disabled={busy}>
                  Cancel
                </Button>
                <Button
                  loading={busy}
                  onClick={() => run(reviewing === "changes" ? "request-changes" : "approve", { feedback })}
                >
                  {reviewing === "changes" ? "Send feedback" : "Confirm approval"}
                </Button>
              </>
            ) : (
              <>
                <Button variant="secondary" onClick={() => setReviewing("changes")}>
                  Request changes
                </Button>
                <Button onClick={() => setReviewing("approve")}>Approve</Button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
