"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { AddEmployeeModal, CredentialsModal, EditEmployeeModal } from "@/components/employee-modals";
import { RequestDetails, label } from "@/components/job-request-details";
import { timeAgo } from "@/components/bento";
import { Alert, Avatar, Button, Modal, RoleBadge, StatusBadge, controlClass } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { ROLE_KEYS, ROLE_LABELS } from "@/lib/types";
import type { Employee, JobRequest } from "@/lib/types";

export interface EmployeeFilter {
  role?: string;
  status?: "active" | "inactive" | "";
}

/** Browse, search, add, edit and (de)activate employees without leaving the dashboard. */
export function EmployeesModal({
  title,
  employees,
  filter = {},
  sortNewest,
  startAdding,
  currentEmail,
  onChanged,
  onClose,
}: {
  title: string;
  employees: Employee[];
  filter?: EmployeeFilter;
  sortNewest?: boolean;
  startAdding?: boolean;
  currentEmail: string;
  onChanged: () => void;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [role, setRole] = useState(filter.role ?? "");
  const [status, setStatus] = useState<string>(filter.status ?? "");
  const [view, setView] = useState<"list" | "add">(startAdding ? "add" : "list");
  const [editing, setEditing] = useState<Employee | null>(null);
  const [credentials, setCredentials] = useState<{ email: string; password: string } | null>(null);
  const [error, setError] = useState("");

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = employees.filter(
      (e) =>
        (!role || e.role === role) &&
        (!status || e.is_active === (status === "active")) &&
        (!needle || [e.full_name, e.email, e.job_title, e.department].join(" ").toLowerCase().includes(needle)),
    );
    return sortNewest ? [...list].sort((a, b) => b.joined_at.localeCompare(a.joined_at)) : list;
  }, [employees, q, role, status, sortNewest]);

  async function toggle(emp: Employee) {
    setError("");
    try {
      if (emp.is_active) await api.delete(`/employees/${emp.id}/`);
      else await api.patch(`/employees/${emp.id}/`, { is_active: true });
      onChanged();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Update failed.");
    }
  }

  if (credentials) return <CredentialsModal credentials={credentials} onClose={onClose} />;
  if (view === "add")
    return (
      <AddEmployeeModal
        onClose={startAdding ? onClose : () => setView("list")}
        onCreated={(email, password) => {
          onChanged();
          setCredentials({ email, password });
        }}
      />
    );
  if (editing)
    return (
      <EditEmployeeModal
        key={editing.id}
        employee={editing}
        isSelf={editing.email === currentEmail}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          onChanged();
        }}
      />
    );

  return (
    <Modal open size="xl" title={title} onClose={onClose}>
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, title…"
            aria-label="Search employees"
            className={`${controlClass} sm:max-w-xs`}
          />
          <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Filter by role" className={`${controlClass} sm:w-44`}>
            <option value="">All roles</option>
            {ROLE_KEYS.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status" className={`${controlClass} sm:w-36`}>
            <option value="">Any status</option>
            <option value="active">Active</option>
            <option value="inactive">Inactive</option>
          </select>
          <Button className="ml-auto" onClick={() => setView("add")}>
            Add employee
          </Button>
        </div>
        {error && <Alert>{error}</Alert>}
        <p className="text-xs text-muted">
          {rows.length} {rows.length === 1 ? "employee" : "employees"}
        </p>
        {rows.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No employees match.</p>
        ) : (
          <ul className="divide-y divide-border">
            {rows.map((e) => {
              const self = e.email === currentEmail;
              return (
                <li key={e.id} className={`flex flex-wrap items-center gap-3 py-3 ${e.is_active ? "" : "opacity-60"}`}>
                  <Avatar name={e.full_name} />
                  <div className="min-w-0 flex-1 basis-48">
                    <p className="truncate text-sm font-medium">
                      {e.full_name}
                      {self && <span className="ml-2 text-xs text-muted">(you)</span>}
                    </p>
                    <p className="truncate text-xs text-muted">
                      {e.email}
                      {(e.job_title || e.department) && ` · ${[e.job_title, e.department].filter(Boolean).join(" · ")}`}
                    </p>
                  </div>
                  <RoleBadge role={e.role} />
                  <StatusBadge active={e.is_active} />
                  <div className="flex gap-1">
                    <Button variant="ghost" className="h-8 px-3" onClick={() => setEditing(e)}>
                      Edit
                    </Button>
                    {!self && (
                      <Button variant="ghost" className="h-8 px-3" onClick={() => toggle(e)}>
                        {e.is_active ? "Deactivate" : "Reactivate"}
                      </Button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}

/** Browse job requests (optionally grouped), search them, and open the full details of any one. */
export function RequestsModal({
  title,
  subtitle,
  requests,
  groupBy,
  initialId,
  isAdmin,
  onClose,
}: {
  title: string;
  subtitle?: string;
  requests: JobRequest[];
  groupBy?: (r: JobRequest) => string;
  initialId?: string;
  isAdmin: boolean;
  onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState(initialId ?? "");
  const selected = requests.find((r) => r.id === selectedId);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = requests.filter(
      (r) =>
        !needle ||
        [r.job_title, r.reference, r.department, r.location, r.raised_by_name].join(" ").toLowerCase().includes(needle),
    );
    const map = new Map<string, JobRequest[]>();
    list.forEach((r) => {
      const k = groupBy ? groupBy(r) : "";
      map.set(k, [...(map.get(k) ?? []), r]);
    });
    return [...map.entries()];
  }, [requests, q, groupBy]);

  if (selected) {
    return (
      <Modal open size="xl" title={`${selected.reference} · ${selected.job_title}`} onClose={onClose}>
        <div className="space-y-6">
          <RequestDetails r={selected} />
          <div className="flex justify-between gap-2 border-t border-border pt-4">
            {initialId ? (
              <span />
            ) : (
              <Button variant="secondary" onClick={() => setSelectedId("")}>
                ← Back to list
              </Button>
            )}
            {isAdmin && (
              <Link
                href={`/job-requests/${selected.id}/edit`}
                className="inline-flex h-10 items-center rounded-lg bg-[image:var(--hero)] px-4 text-sm font-medium text-white hover:brightness-110"
              >
                Edit request
              </Link>
            )}
          </div>
        </div>
      </Modal>
    );
  }

  return (
    <Modal open size="xl" title={title} onClose={onClose}>
      <div className="space-y-4">
        {subtitle && <p className="text-sm text-muted">{subtitle}</p>}
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search title, reference, department…"
          aria-label="Search job requests"
          className={`${controlClass} sm:max-w-sm`}
        />
        {groups.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">No job requests match.</p>
        ) : (
          groups.map(([group, items]) => (
            <div key={group}>
              {groupBy && (
                <h3 className="mb-1 mt-2 flex items-center justify-between text-xs font-semibold uppercase tracking-wide text-muted">
                  <span>{label(group)}</span>
                  <span>
                    {items.length} · {items.reduce((n, r) => n + r.openings, 0)} openings
                  </span>
                </h3>
              )}
              <ul className="divide-y divide-border">
                {items.map((r) => (
                  <li key={r.id}>
                    <button
                      onClick={() => setSelectedId(r.id)}
                      className="flex w-full items-center gap-4 rounded-xl px-2 py-3 text-left transition hover:bg-surface-muted"
                    >
                      <Avatar name={r.raised_by_name} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {r.job_title} <span className="ml-1 text-xs font-normal text-muted">{r.reference}</span>
                        </p>
                        <p className="truncate text-xs text-muted">
                          From {r.raised_by_name} · {r.department} · {label(r.job_type)} · {r.location}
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
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}
