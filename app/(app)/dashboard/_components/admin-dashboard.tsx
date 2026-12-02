"use client";

import Link from "next/link";
import { Bento, DistributionBar, ICONS, StatTile, Tile, TileTitle } from "@/components/bento";
import { timeAgo } from "@/lib/format";
import { Avatar, RoleBadge, Spinner } from "@/components/ui";
import { useState } from "react";
import { JdAttention } from "./jd-attention";
import { EmployeesModal, RequestsModal, type EmployeeFilter } from "./modals";
import type { Employee, JobDescription, JobRequest, RoleInfo, SessionUser } from "@/lib/types";

const ROLE_COLOR: Record<string, string> = {
  org_admin: "bg-brand",
  ta: "bg-[var(--brand-2)]",
  interviewer: "bg-amber-400",
  employee: "bg-success",
};

type Modal =
  | { kind: "employees"; title: string; filter?: EmployeeFilter; sortNewest?: boolean; add?: boolean }
  | { kind: "requests"; title: string; subtitle?: string; sort?: "openings"; id?: string; tab?: "jd" };

const linkBtn =
  "group flex items-center justify-between gap-3 rounded-xl border border-border bg-surface-muted/50 px-4 py-3 text-sm font-medium transition hover:border-brand hover:bg-brand-soft";

export function AdminDashboard({
  user,
  roles,
  employees,
  requests,
  onChanged,
  onJdSaved,
}: {
  user: SessionUser;
  roles: RoleInfo[] | null;
  employees: Employee[] | null;
  requests: JobRequest[] | null;
  onChanged: () => void;
  onJdSaved: (requestId: string, jd: JobDescription) => void;
}) {
  const [modal, setModal] = useState<Modal | null>(null);
  const close = () => setModal(null);
  if (!roles || !employees || !requests) return <Spinner />;

  const active = employees.filter((e) => e.is_active);
  const inactive = employees.length - active.length;
  const openings = requests.reduce((n, r) => n + r.openings, 0);
  const newest = [...active].sort((a, b) => b.joined_at.localeCompare(a.joined_at)).slice(0, 5);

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
            {active.length} active {active.length === 1 ? "employee" : "employees"} and {requests.length} job{" "}
            {requests.length === 1 ? "request" : "requests"} in your organization.
          </p>
        </div>
        <div className="relative mt-8 flex flex-wrap gap-3">
          <button
            onClick={() => setModal({ kind: "employees", title: "Add employee", add: true })}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-indigo-900 transition hover:bg-white/90"
          >
            Add employee {ICONS.arrow}
          </button>
          <Link
            href="/job-requests/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-white/20 px-4 text-sm font-medium transition hover:bg-white/30"
          >
            Raise job request
          </Link>
        </div>
      </Tile>

      <StatTile
        label="Active employees"
        value={active.length}
        hint="Can sign in"
        icon={ICONS.users}
        className="lg:col-span-3"
        onClick={() => setModal({ kind: "employees", title: "Active employees", filter: { status: "active" } })}
      />
      <StatTile
        label="Inactive"
        value={inactive}
        hint="Deactivated accounts"
        icon={ICONS.users}
        className="lg:col-span-3"
        onClick={() => setModal({ kind: "employees", title: "Inactive employees", filter: { status: "inactive" } })}
      />
      <StatTile
        label="Job requests"
        value={requests.length}
        hint="Visible to TA"
        icon={ICONS.briefcase}
        className="lg:col-span-3"
        onClick={() => setModal({ kind: "requests", title: "All job requests" })}
      />
      <StatTile
        label="Total openings"
        value={openings}
        hint="Across all requests"
        icon={ICONS.seat}
        className="lg:col-span-3"
        onClick={() =>
          setModal({
            kind: "requests",
            title: "Openings by request",
            subtitle: `${openings} ${openings === 1 ? "position" : "positions"} to fill across ${requests.length} ${requests.length === 1 ? "request" : "requests"}.`,
            sort: "openings",
          })
        }
      />

      <JdAttention
        role="org_admin"
        requests={requests}
        onOpen={(id) => setModal({ kind: "requests", title: "Job request", id, tab: "jd" })}
      />

      {/* Role distribution */}
      <Tile
        className="col-span-2 lg:col-span-5 lg:row-span-2"
        onClick={() => setModal({ kind: "employees", title: "Employees by role" })}
        hint="Employees by role: open details"
      >
        <TileTitle
          action={
            <Link
              href="/roles"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              Roles {ICONS.arrow}
            </Link>
          }
        >
          Employees by role
        </TileTitle>
        <DistributionBar
          segments={roles.map((r) => ({ label: r.label, value: r.member_count ?? 0, className: ROLE_COLOR[r.key] }))}
        />
      </Tile>

      {/* Recent job requests */}
      <Tile
        className="col-span-2 lg:col-span-7 lg:row-span-2"
        onClick={() => setModal({ kind: "requests", title: "Job requests" })}
        hint="Job requests: open details"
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
          Recent job requests
        </TileTitle>
        {requests.length === 0 ? (
          <div className="py-8 text-center">
            <p className="text-sm text-muted">No job requests yet.</p>
            <Link href="/job-requests/new" className="mt-3 inline-block text-sm font-medium text-brand hover:underline">
              Raise the first one
            </Link>
          </div>
        ) : (
          <ul className="-mx-2 divide-y divide-border">
            {requests.slice(0, 4).map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setModal({ kind: "requests", title: "Job request", id: r.id })}
                  className="flex w-full items-center gap-4 rounded-xl px-2 py-3 text-left transition hover:bg-surface-muted"
                >
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-soft text-brand">
                    {ICONS.briefcase}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">
                      {r.job_title} <span className="ml-1 text-xs font-normal text-muted">{r.reference}</span>
                    </p>
                    <p className="truncate text-xs text-muted">
                      {r.department} · {r.location}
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

      {/* Newest team members */}
      <Tile
        className="col-span-2 lg:col-span-6"
        onClick={() => setModal({ kind: "employees", title: "Newest team members", sortNewest: true })}
        hint="Newest team members: open details"
      >
        <TileTitle
          action={
            <Link
              href="/employees"
              className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:underline"
            >
              All employees {ICONS.arrow}
            </Link>
          }
        >
          Newest team members
        </TileTitle>
        <ul className="space-y-3">
          {newest.map((e) => (
            <li key={e.id} className="flex items-center gap-3">
              <Avatar name={e.full_name} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{e.full_name}</p>
                <p className="truncate text-xs text-muted">
                  {[e.job_title, e.department].filter(Boolean).join(" · ") || e.email}
                </p>
              </div>
              <RoleBadge role={e.role} />
            </li>
          ))}
        </ul>
      </Tile>

      {/* Quick actions */}
      <Tile tone="soft" className="col-span-2 lg:col-span-6">
        <TileTitle>Quick actions</TileTitle>
        <div className="grid gap-3 sm:grid-cols-2">
          <button onClick={() => setModal({ kind: "employees", title: "Manage employees" })} className={linkBtn}>
            Add or manage employees{" "}
            <span className="text-brand transition group-hover:translate-x-0.5">{ICONS.arrow}</span>
          </button>
          <Link href="/job-requests/new" className={linkBtn}>
            Raise a job request <span className="text-brand transition group-hover:translate-x-0.5">{ICONS.arrow}</span>
          </Link>
          <Link href="/roles" className={linkBtn}>
            View roles <span className="text-brand transition group-hover:translate-x-0.5">{ICONS.arrow}</span>
          </Link>
          <Link href="/settings" className={linkBtn}>
            Organization settings{" "}
            <span className="text-brand transition group-hover:translate-x-0.5">{ICONS.arrow}</span>
          </Link>
        </div>
      </Tile>
      {modal?.kind === "employees" && (
        <EmployeesModal
          key={modal.title}
          title={modal.title}
          employees={employees}
          filter={modal.filter}
          sortNewest={modal.sortNewest}
          startAdding={modal.add}
          currentEmail={user.email}
          onChanged={onChanged}
          onClose={close}
        />
      )}
      {modal?.kind === "requests" && (
        <RequestsModal
          key={modal.title + (modal.id ?? "")}
          title={modal.title}
          subtitle={modal.subtitle}
          requests={
            modal.id
              ? requests.filter((r) => r.id === modal.id)
              : modal.sort
                ? [...requests].sort((a, b) => b.openings - a.openings)
                : requests
          }
          initialId={modal.id}
          initialTab={modal.tab}
          onJdSaved={onJdSaved}
          onClose={close}
        />
      )}
    </Bento>
  );
}
