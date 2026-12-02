"use client";

import { useCallback, useEffect, useState } from "react";
import { Bento, Tile } from "@/components/bento";
import { RoleBadge } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/features/auth/auth-provider";
import type { Employee, JobDescription, JobRequest, RoleInfo, RoleKey } from "@/lib/types";
import { AdminDashboard } from "@/features/dashboard/components/admin-dashboard";
import { TADashboard } from "@/features/dashboard/components/ta-dashboard";

const ROLE_BLURB: Record<RoleKey, string> = {
  org_admin: "Manage your organization, its employees and their roles.",
  ta: "Work on the job requests raised by your organization.",
  interviewer: "Conduct interviews and share feedback on candidates.",
  employee: "A member of your organization.",
};

export default function DashboardPage() {
  const { user } = useAuth();
  const role = user?.role;
  const isAdmin = role === "org_admin";
  const canSeeRequests = isAdmin || role === "ta";

  const [roles, setRoles] = useState<RoleInfo[] | null>(null);
  const [employees, setEmployees] = useState<Employee[] | null>(null);
  const [requests, setRequests] = useState<JobRequest[] | null>(null);

  useEffect(() => {
    if (!canSeeRequests) return;
    api
      .get<JobRequest[]>("/job-requests/")
      .then(setRequests)
      .catch(() => setRequests([]));
  }, [canSeeRequests]);

  const loadPeople = useCallback(() => {
    api
      .get<RoleInfo[]>("/roles/")
      .then(setRoles)
      .catch(() => setRoles([]));
    api
      .get<Employee[]>("/employees/")
      .then(setEmployees)
      .catch(() => setEmployees([]));
  }, []);

  useEffect(() => {
    if (isAdmin) loadPeople();
  }, [isAdmin, loadPeople]);

  const onJdSaved = useCallback((id: string, jd: JobDescription) => {
    setRequests((list) => list?.map((r) => (r.id === id ? { ...r, job_description: jd } : r)) ?? list);
  }, []);

  if (!user) return null;

  if (isAdmin)
    return (
      <AdminDashboard
        user={user}
        roles={roles}
        employees={employees}
        requests={requests}
        onChanged={loadPeople}
        onJdSaved={onJdSaved}
      />
    );
  if (role === "ta") return <TADashboard user={user} requests={requests} onJdSaved={onJdSaved} />;

  return (
    <Bento>
      <Tile tone="brand" className="col-span-2 lg:col-span-12">
        <p className="text-sm opacity-80">{user.organization.name}</p>
        <h2 className="mt-1 text-3xl font-semibold tracking-tight">Hello, {user.full_name.split(" ")[0]}</h2>
        <p className="mt-2 text-sm opacity-90">{ROLE_BLURB[user.role]}</p>
        <div className="mt-4">
          <RoleBadge role={user.role} />
        </div>
      </Tile>
    </Bento>
  );
}
