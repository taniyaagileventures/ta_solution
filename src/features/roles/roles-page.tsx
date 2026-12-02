"use client";

import { useEffect, useState } from "react";
import { Alert, Card, PageHeader, RoleBadge, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/features/auth/auth-provider";
import type { RoleInfo } from "@/lib/types";

export default function RolesPage() {
  const [roles, setRoles] = useState<RoleInfo[] | null>(null);

  const { user } = useAuth();
  const signedIn = !!user;
  const isAdmin = user?.role === "org_admin";

  useEffect(() => {
    if (!signedIn || !isAdmin) return;
    api
      .get<RoleInfo[]>("/roles/")
      .then(setRoles)
      .catch(() => setRoles([]));
  }, [signedIn, isAdmin]);

  if (!user) return null;
  if (!isAdmin) {
    return (
      <>
        <PageHeader title="Roles" />
        <Alert>Only organization admins can view roles.</Alert>
      </>
    );
  }

  return (
    <>
      <PageHeader title="Roles" description="What each role is responsible for, and how many people hold it." />
      {!roles ? (
        <Spinner />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {roles.map((r) => (
            <Card key={r.key} className="flex flex-col p-6">
              <div className="flex items-start justify-between gap-3">
                <RoleBadge role={r.key} />
                {r.member_count !== undefined && (
                  <span className="text-sm text-muted">
                    <span className="font-semibold text-foreground">{r.member_count}</span>{" "}
                    {r.member_count === 1 ? "member" : "members"}
                  </span>
                )}
              </div>
              <p className="mt-4 text-sm">{r.description}</p>
              <p className="mt-2 text-xs uppercase tracking-wide text-muted">Access scope</p>
              <p className="text-sm">{r.scope}</p>
              <p className="mt-4 text-xs uppercase tracking-wide text-muted">Responsibilities</p>
              <ul className="mt-1.5 space-y-1.5">
                {r.responsibilities.map((item) => (
                  <li key={item} className="flex gap-2 text-sm">
                    <span className="text-brand">•</span>
                    {item}
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
