"use client";

import Link from "next/link";
import { useState } from "react";
import { Bento, BarList, DistributionBar, ICONS, StatTile, Tile, TileTitle, timeAgo } from "@/components/bento";
import { Avatar, Spinner } from "@/components/ui";
import type { JobRequest, SessionUser } from "@/lib/types";

const LABEL: Record<string, string> = {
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
};
const label = (v: string) => LABEL[v] ?? v;

const count = <K extends string>(items: JobRequest[], pick: (r: JobRequest) => K) => {
  const map = new Map<K, number>();
  items.forEach((r) => map.set(pick(r), (map.get(pick(r)) ?? 0) + 1));
  return map;
};

const tally = (map: Map<string, number>) =>
  [...map.entries()].map(([label, value]) => ({ label, value })).sort((a, b) => b.value - a.value);

/** Job requests are raised by the organization admin; this view shows what has come in and from whom. */
export function TADashboard({ user, requests }: { user: SessionUser; requests: JobRequest[] | null }) {
  const [now] = useState(() => Date.now());
  if (!requests) return <Spinner />;

  const latest = requests[0];
  const openings = requests.reduce((n, r) => n + r.openings, 0);
  const weekAgo = now - 7 * 24 * 3600 * 1000;
  const thisWeek = requests.filter((r) => new Date(r.created_at).getTime() >= weekAgo).length;
  const departments = tally(count(requests, (r) => r.department));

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
        <div className="pointer-events-none absolute -bottom-24 right-10 size-56 rounded-full bg-white/10" aria-hidden />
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
            <Link
              href="/job-requests"
              className="block rounded-xl bg-white/15 p-4 backdrop-blur transition hover:bg-white/25"
            >
              <p className="text-xs font-medium uppercase tracking-wide opacity-80">Latest request</p>
              <p className="mt-1 text-lg font-semibold">{latest.job_title}</p>
              <p className="mt-1 text-sm opacity-90">
                From {latest.raised_by_name} · {latest.department} · {timeAgo(latest.created_at)}
              </p>
            </Link>
          )}
          <Link
            href="/job-requests"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-brand-contrast px-4 text-sm font-medium text-brand transition hover:opacity-90"
          >
            Review job requests {ICONS.arrow}
          </Link>
        </div>
      </Tile>

      <StatTile label="Job requests" value={requests.length} hint="Raised by your organization" icon={ICONS.briefcase} className="lg:col-span-3" />
      <StatTile label="Total openings" value={openings} hint="Positions to fill" icon={ICONS.seat} className="lg:col-span-3" />
      <StatTile label="New this week" value={thisWeek} hint="Last 7 days" icon={ICONS.spark} className="lg:col-span-3" />
      <StatTile label="Departments" value={departments.length} hint="With open requests" icon={ICONS.users} className="lg:col-span-3" />

      {/* Incoming requests feed */}
      <Tile className="col-span-2 lg:col-span-8 lg:row-span-2">
        <TileTitle
          action={
            <Link href="/job-requests" className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline">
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
                <Link href="/job-requests" className="flex items-center gap-4 rounded-xl px-2 py-3 transition hover:bg-surface-muted">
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
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Tile>

      <Tile className="col-span-2 lg:col-span-4">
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

      <Tile className="col-span-2 lg:col-span-4">
        <TileTitle>By department</TileTitle>
        <BarList items={departments.slice(0, 5)} />
      </Tile>

      <Tile className="col-span-2 lg:col-span-4">
        <TileTitle>Work mode</TileTitle>
        <DistributionBar
          segments={[
            { label: "Onsite", value: mode.get("onsite") ?? 0, className: "bg-brand" },
            { label: "Hybrid", value: mode.get("hybrid") ?? 0, className: "bg-[var(--brand-2)]" },
            { label: "Remote", value: mode.get("remote") ?? 0, className: "bg-success" },
          ]}
        />
      </Tile>

      <Tile className="col-span-2 lg:col-span-4">
        <TileTitle>Job type</TileTitle>
        <BarList items={tally(type).map((i) => ({ ...i, label: label(i.label) }))} />
      </Tile>

      <Tile className="col-span-2 lg:col-span-4">
        <TileTitle>Experience level</TileTitle>
        <BarList items={tally(level).map((i) => ({ ...i, label: label(i.label) }))} />
      </Tile>
    </Bento>
  );
}
