"use client";

import Link from "next/link";
import { useState } from "react";
import { Bento, BarList, DistributionBar, ICONS, StatTile, Tile, TileTitle } from "@/components/bento";
import { timeAgo } from "@/lib/format";
import { Avatar, Spinner } from "@/components/ui";
import { label } from "@/lib/labels";
import type { JobDescription, JobRequest, SessionUser } from "@/lib/types";
import { JdAttention } from "./jd-attention";
import { RequestsModal } from "./modals";

type Modal = {
  title: string;
  subtitle?: string;
  list?: JobRequest[];
  group?: (r: JobRequest) => string;
  id?: string;
  tab?: "jd";
};

const count = <K extends string>(items: JobRequest[], pick: (r: JobRequest) => K) => {
  const map = new Map<K, number>();
  items.forEach((r) => map.set(pick(r), (map.get(pick(r)) ?? 0) + 1));
  return map;
};

const tally = (map: Map<string, number>) =>
  [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

/** Job requests are raised by the organization admin; this view shows what has come in and from whom. */
export function TADashboard({
  user,
  requests,
  onJdSaved,
}: {
  user: SessionUser;
  requests: JobRequest[] | null;
  onJdSaved: (requestId: string, jd: JobDescription) => void;
}) {
  const [now] = useState(() => Date.now());
  const [modal, setModal] = useState<Modal | null>(null);
  if (!requests) return <Spinner />;

  const latest = requests[0];
  const openings = requests.reduce((n, r) => n + r.openings, 0);
  const weekAgo = now - 7 * 24 * 3600 * 1000;
  const thisWeek = requests.filter((r) => new Date(r.created_at).getTime() >= weekAgo).length;
  const departments = tally(count(requests, (r) => r.department));
  const open = (m: Modal) => () => setModal(m);

  const bySource = new Map<string, { count: number; openings: number; last: string }>();
  requests.forEach((r) => {
    const s = bySource.get(r.raised_by_name) ?? { count: 0, openings: 0, last: r.created_at };
    s.count += 1;
    s.openings += r.openings;
    if (r.created_at > s.last) s.last = r.created_at;
    bySource.set(r.raised_by_name, s);
  });

  const mode = count(requests, (r) => r.work_mode);
  const type = count(requests, (r) => r.job_type);
  const level = count(requests, (r) => r.experience_level);

  return (
    <Bento>
      {/* Hero */}
      <Tile tone="brand" className="flex flex-col justify-between col-span-2 lg:col-span-6 lg:row-span-2">
        <div className="pointer-events-none absolute -right-16 -top-16 size-64 rounded-full bg-white/15" aria-hidden />
        <div
          className="pointer-events-none absolute -bottom-24 right-10 size-56 rounded-full bg-white/10"
          aria-hidden
        />
        <div className="relative">
          <p className="text-sm opacity-80">{user.organization.name}</p>
          <h2 className="mt-1 text-3xl font-semibold tracking-tight">Hello, {user.full_name.split(" ")[0]}</h2>
          <p className="mt-2 max-w-md text-sm opacity-90">
            {requests.length === 0
              ? "No job requests have come in yet. New ones will appear here."
              : `${requests.length} job ${requests.length === 1 ? "request" : "requests"} to work on, covering ${openings} ${openings === 1 ? "opening" : "openings"}.`}
          </p>
        </div>

        <div className="relative mt-8">
          {latest && (
            <button
              onClick={() => setModal({ title: "Job request", id: latest.id })}
              className="block w-full rounded-xl bg-white/15 p-4 text-left backdrop-blur transition hover:bg-white/25"
            >
              <p className="text-xs font-medium uppercase tracking-wide opacity-80">Latest request</p>
              <p className="mt-1 text-lg font-semibold">{latest.job_title}</p>
              <p className="mt-1 text-sm opacity-90">
                From {latest.raised_by_name} · {latest.department} · {timeAgo(latest.created_at)}
              </p>
            </button>
          )}
          <Link
            href="/job-requests"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-indigo-900 transition hover:bg-white/90"
          >
            Review job requests {ICONS.arrow}
          </Link>
        </div>
      </Tile>

      <StatTile
        label="Job requests"
        value={requests.length}
        hint="Raised by your organization"
        icon={ICONS.briefcase}
        className="lg:col-span-3"
        onClick={open({ title: "All job requests", subtitle: "Every request raised by your organization admin." })}
      />
      <StatTile
        label="Total openings"
        value={openings}
        hint="Positions to fill"
        icon={ICONS.seat}
        className="lg:col-span-3"
        onClick={open({
          title: "Openings by request",
          subtitle: `${openings} positions to fill, largest requests first.`,
          list: [...requests].sort((a, b) => b.openings - a.openings),
        })}
      />
      <StatTile
        label="New this week"
        value={thisWeek}
        hint="Last 7 days"
        icon={ICONS.spark}
        className="lg:col-span-3"
        onClick={open({
          title: "New this week",
          subtitle: "Requests raised in the last 7 days.",
          list: requests.filter((r) => new Date(r.created_at).getTime() >= weekAgo),
        })}
      />
      <StatTile
        label="Departments"
        value={departments.length}
        hint="With open requests"
        icon={ICONS.users}
        className="lg:col-span-3"
        onClick={open({ title: "Requests by department", group: (r) => r.department })}
      />

      <JdAttention role="ta" requests={requests} onOpen={(id) => setModal({ title: "Job request", id, tab: "jd" })} />

      {/* Incoming requests feed */}
      <Tile
        className="col-span-2 lg:col-span-8 lg:row-span-2"
        onClick={open({ title: "Current job requests" })}
        hint="Current job requests: open details"
      >
        <TileTitle
          action={
            <Link
              href="/job-requests"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              View all {ICONS.arrow}
            </Link>
          }
        >
          Current job requests
        </TileTitle>
        {requests.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">Nothing here yet.</p>
        ) : (
          <ul className="-mx-2 divide-y divide-border">
            {requests.slice(0, 5).map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setModal({ title: "Job request", id: r.id })}
                  className="flex w-full items-center gap-4 rounded-xl px-2 py-3 text-left transition hover:bg-surface-muted"
                >
                  <Avatar name={r.raised_by_name} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {r.job_title} <span className="ml-1 text-xs font-normal text-muted">{r.reference}</span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      From <span className="font-medium text-foreground">{r.raised_by_name}</span> · Organization Admin
                    </p>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {r.department} · {label(r.job_type)} · {label(r.work_mode)} · {r.location}
                    </p>
                  </div>
                  <div className="shrink-0 text-right">
                    <span className="inline-flex rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand">
                      {r.openings} {r.openings === 1 ? "opening" : "openings"}
                    </span>
                    <p className="mt-1 text-xs text-muted">{timeAgo(r.created_at)}</p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Tile>

      <Tile
        className="col-span-2 lg:col-span-4"
        onClick={open({ title: "Requests by requester", group: (r) => r.raised_by_name })}
        hint="Requests come from: open details"
      >
        <TileTitle>Requests come from</TileTitle>
        {bySource.size === 0 ? (
          <p className="text-sm text-muted">No requests yet.</p>
        ) : (
          <ul className="space-y-3">
            {[...bySource.entries()].map(([name, s]) => (
              <li key={name} className="flex items-center gap-3">
                <Avatar name={name} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{name}</p>
                  <p className="text-xs text-muted">Organization Admin · last {timeAgo(s.last)}</p>
                </div>
                <div className="text-right">
                  <p className="text-sm font-semibold tabular-nums">{s.count}</p>
                  <p className="text-xs text-muted">{s.count === 1 ? "request" : "requests"}</p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Tile>

      <Tile
        className="col-span-2 lg:col-span-4"
        onClick={open({ title: "Requests by department", group: (r) => r.department })}
        hint="By department: open details"
      >
        <TileTitle>By department</TileTitle>
        <BarList items={departments.slice(0, 5)} />
      </Tile>

      <Tile
        className="col-span-2 lg:col-span-4"
        onClick={open({ title: "Requests by work mode", group: (r) => r.work_mode })}
        hint="Work mode: open details"
      >
        <TileTitle>Work mode</TileTitle>
        <DistributionBar
          segments={[
            { label: "Onsite", value: mode.get("onsite") ?? 0, className: "bg-brand" },
            { label: "Hybrid", value: mode.get("hybrid") ?? 0, className: "bg-[var(--brand-2)]" },
            { label: "Remote", value: mode.get("remote") ?? 0, className: "bg-success" },
          ]}
        />
      </Tile>

      <Tile
        className="col-span-2 lg:col-span-4"
        onClick={open({ title: "Requests by job type", group: (r) => r.job_type })}
        hint="Job type: open details"
      >
        <TileTitle>Job type</TileTitle>
        <BarList items={tally(type).map((i) => ({ ...i, label: label(i.label) }))} />
      </Tile>

      <Tile
        className="col-span-2 lg:col-span-4"
        onClick={open({ title: "Requests by experience level", group: (r) => r.experience_level })}
        hint="Experience level: open details"
      >
        <TileTitle>Experience level</TileTitle>
        <BarList items={tally(level).map((i) => ({ ...i, label: label(i.label) }))} />
      </Tile>
      {modal && (
        <RequestsModal
          key={modal.title + (modal.id ?? "")}
          title={modal.title}
          subtitle={modal.subtitle}
          requests={modal.id ? requests.filter((r) => r.id === modal.id) : (modal.list ?? requests)}
          groupBy={modal.group}
          initialId={modal.id}
          initialTab={modal.tab}
          onJdSaved={onJdSaved}
          onClose={() => setModal(null)}
        />
      )}
    </Bento>
  );
}
