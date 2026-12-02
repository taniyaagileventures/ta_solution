"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Card, PageHeader, RoleBadge, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { RoleInfo } from "@/lib/types";

export default function DashboardPage() {
  const { user } = useAuth();
  const [roles, setRoles] = useState<RoleInfo[] | null>(null);

  const signedIn = !!user;
  useEffect(() => {
    if (!signedIn) return;
    api.get<RoleInfo[]>("/roles/").then(setRoles).catch(() => setRoles([]));
  }, [signedIn]);

  if (!user) return null;
  const isAdmin = user.role === "org_admin";
  const total = roles?.reduce((n, r) => n + (r.member_count ?? 0), 0) ?? 0;
  const myRole = roles?.find((r) => r.key === user.role);

  return (
    <>
      <PageHeader
        title={`Hello, ${user.full_name.split(" ")[0]}`}
        description={`${user.organization.name} · your workspace`}
        action={
          isAdmin && (
            <Link
              href="/employees"
              className="inline-flex h-10 items-center rounded-lg bg-brand px-4 text-sm font-medium text-brand-contrast hover:bg-brand-hover"
            >
              Manage employees
            </Link>
          )
        }
      />

      {!roles ? (
        <Spinner />
      ) : (
        <div className="space-y-6">
          {/* Employee counts are visible to organization admins only. */}
          {isAdmin && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
              <Card className="p-5 lg:col-span-1">
                <p className="text-sm text-muted">Active employees</p>
                <p className="mt-2 text-3xl font-semibold">{total}</p>
              </Card>
              {roles.map((r) => (
                <Card key={r.key} className="p-5">
                  <p className="text-sm text-muted">{r.label}</p>
                  <p className="mt-2 text-3xl font-semibold">{r.member_count ?? 0}</p>
                </Card>
              ))}
            </div>
          )}

          <Card className="p-6">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-base font-semibold">Your role</h2>
              <RoleBadge role={user.role} />
            </div>
            {myRole && (
              <>
                <p className="mt-2 text-sm text-muted">{myRole.description}</p>
                <p className="mt-1 text-sm text-muted">
                  <span className="font-medium text-foreground">Scope:</span> {myRole.scope}
                </p>
                <ul className="mt-4 grid gap-2 sm:grid-cols-2">
                  {myRole.responsibilities.map((item) => (
                    <li key={item} className="flex gap-2 text-sm">
                      <span className="text-brand">✓</span>
                      {item}
                    </li>
                  ))}
                </ul>
              </>
            )}
          </Card>
        </div>
      )}
    </>
  );
}
