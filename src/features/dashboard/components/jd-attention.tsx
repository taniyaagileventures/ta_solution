"use client";

import { Tile, TileTitle } from "@/components/bento";
import { JdStatusBadge } from "@/features/job-requests/components/jd-workflow";
import { timeAgo } from "@/lib/format";
import type { JobRequest, RoleKey } from "@/lib/types";

interface Item {
  request: JobRequest;
  note: string;
  when: string | null;
}

/** Job descriptions that are waiting on this person: reviews for the admin, feedback and publishing for TA. */
function itemsFor(role: RoleKey, requests: JobRequest[]): Item[] {
  const items: Item[] = [];
  for (const request of requests) {
    const jd = request.job_description;
    if (!jd) continue;
    if (role === "org_admin" && jd.status === "pending_approval") {
      items.push({
        request,
        note: `${jd.submitted_by_name || "Talent Acquisition"} is waiting for your approval`,
        when: jd.submitted_at,
      });
    } else if (role === "ta" && jd.status === "changes_requested") {
      items.push({
        request,
        note: jd.review_feedback ? `“${jd.review_feedback}”` : "The admin asked for changes",
        when: jd.reviewed_at,
      });
    } else if (role === "ta" && jd.status === "approved") {
      items.push({ request, note: "Approved and ready to publish", when: jd.reviewed_at });
    }
  }
  return items.sort((a, b) => (b.when ?? "").localeCompare(a.when ?? ""));
}

export function JdAttention({
  role,
  requests,
  onOpen,
}: {
  role: "ta" | "org_admin";
  requests: JobRequest[];
  onOpen: (requestId: string) => void;
}) {
  const items = itemsFor(role, requests);
  if (items.length === 0) return null;

  return (
    <Tile tone="soft" className="col-span-2 lg:col-span-12">
      <TileTitle>{role === "org_admin" ? "Job descriptions awaiting your approval" : "Needs your attention"}</TileTitle>
      <ul className="-mx-2 divide-y divide-border/70">
        {items.map(({ request, note, when }) => (
          <li key={request.id}>
            <button
              onClick={() => onOpen(request.id)}
              className="flex w-full items-center gap-4 rounded-xl px-2 py-3 text-left transition hover:bg-white/60"
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {request.job_title} <span className="ml-1 text-xs font-normal text-muted">{request.reference}</span>
                </p>
                <p className="truncate text-xs text-muted">{note}</p>
              </div>
              <div className="shrink-0 text-right">
                {request.job_description && (
                  <JdStatusBadge status={request.job_description.status} label={request.job_description.status_label} />
                )}
                {when && <p className="mt-1 text-xs text-muted">{timeAgo(when)}</p>}
              </div>
            </button>
          </li>
        ))}
      </ul>
    </Tile>
  );
}
