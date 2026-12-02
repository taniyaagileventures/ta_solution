"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Alert,
  Avatar,
  Button,
  Card,
  PageHeader,
  RoleBadge,
  Spinner,
  StatusBadge,
  controlClass,
} from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/features/auth/auth-provider";
import { AddEmployeeModal, CredentialsModal, EditEmployeeModal } from "@/features/employees/components/employee-modals";
import { ROLE_KEYS, ROLE_LABELS } from "@/lib/types";
import type { Employee } from "@/lib/types";

export default function EmployeesPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === "org_admin";

  const [employees, setEmployees] = useState<Employee[] | null>(null);
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [status, setStatus] = useState("");
  const [loadError, setLoadError] = useState("");

  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Employee | null>(null);
  const [credentials, setCredentials] = useState<{ email: string; password: string | null } | null>(null);

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (role) params.set("role", role);
    if (status) params.set("status", status);
    try {
      setEmployees(await api.get<Employee[]>(`/employees/?${params}`));
      setLoadError("");
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : "Could not load employees.");
      setEmployees([]);
    }
  }, [q, role, status]);

  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn || !isAdmin) return;
    const t = setTimeout(load, 250);
    return () => clearTimeout(t);
  }, [load, signedIn, isAdmin]);

  async function setActive(emp: Employee, active: boolean) {
    try {
      if (active) await api.patch(`/employees/${emp.id}/`, { is_active: true });
      else await api.delete(`/employees/${emp.id}/`);
      await load();
    } catch (e) {
      setLoadError(e instanceof ApiError ? e.message : "Update failed.");
    }
  }

  if (!user) return null;
  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Employees" />
        <Alert>Only organization admins can view employees.</Alert>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Employees"
        description={
          isAdmin ? "Add employees to your organization and manage their roles." : "People in your organization."
        }
        action={isAdmin && <Button onClick={() => setAdding(true)}>Add employee</Button>}
      />

      <Card>
        <div className="flex flex-wrap gap-3 border-b border-border p-4">
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, email, title…"
            aria-label="Search employees"
            className={`${controlClass} sm:max-w-xs`}
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value)}
            aria-label="Filter by role"
            className={`${controlClass} sm:w-48`}
          >
            <option value="">All roles</option>
            {ROLE_KEYS.map((r) => (
              <option key={r} value={r}>
                {ROLE_LABELS[r]}
              </option>
            ))}
          </select>
          {isAdmin && (
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value)}
              aria-label="Filter by status"
              className={`${controlClass} sm:w-40`}
            >
              <option value="">Any status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </select>
          )}
        </div>

        {loadError && (
          <div className="p-4">
            <Alert>{loadError}</Alert>
          </div>
        )}

        {!employees ? (
          <Spinner />
        ) : employees.length === 0 ? (
          <p className="p-10 text-center text-sm text-muted">No employees found.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th className="px-4 py-3 font-medium">Employee</th>
                  <th className="px-4 py-3 font-medium">Role</th>
                  <th className="hidden px-4 py-3 font-medium md:table-cell">Title / Department</th>
                  {isAdmin && <th className="px-4 py-3 font-medium">Status</th>}
                  {isAdmin && <th className="px-4 py-3" />}
                </tr>
              </thead>
              <tbody className="divide-y divide-border border-t border-border">
                {employees.map((emp) => {
                  const self = emp.email === user?.email;
                  return (
                    <tr key={emp.id} className={emp.is_active ? "" : "opacity-60"}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={emp.full_name} />
                          <div className="min-w-0">
                            <p className="truncate font-medium">
                              {emp.full_name}
                              {self && <span className="ml-2 text-xs text-muted">(you)</span>}
                            </p>
                            <p className="truncate text-xs text-muted">{emp.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <RoleBadge role={emp.role} />
                      </td>
                      <td className="hidden px-4 py-3 text-muted md:table-cell">
                        {[emp.job_title, emp.department].filter(Boolean).join(" · ") || "—"}
                      </td>
                      {isAdmin && (
                        <td className="px-4 py-3">
                          <StatusBadge active={emp.is_active} />
                        </td>
                      )}
                      {isAdmin && (
                        <td className="px-4 py-3">
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" className="h-8 px-3" onClick={() => setEditing(emp)}>
                              Edit
                            </Button>
                            {!self && (
                              <Button
                                variant="ghost"
                                className="h-8 px-3"
                                onClick={() => setActive(emp, !emp.is_active)}
                              >
                                {emp.is_active ? "Deactivate" : "Reactivate"}
                              </Button>
                            )}
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {adding && (
        <AddEmployeeModal
          onClose={() => setAdding(false)}
          onCreated={(email, password) => {
            setAdding(false);
            setCredentials({ email, password });
            load();
          }}
        />
      )}
      {editing && (
        <EditEmployeeModal
          key={editing.id}
          employee={editing}
          isSelf={editing.email === user?.email}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      <CredentialsModal credentials={credentials} onClose={() => setCredentials(null)} />
    </>
  );
}
