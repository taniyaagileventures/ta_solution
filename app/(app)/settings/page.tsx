"use client";

import { useEffect, useState } from "react";
import { Alert, Button, Card, PageHeader, Spinner, TextField } from "@/components/ui";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { Organization } from "@/lib/types";

export default function SettingsPage() {
  const { user, reload } = useAuth();
  const isAdmin = user?.role === "org_admin";

  return (
    <>
      <PageHeader title="Settings" description="Organization details and your account." />
      <div className="space-y-6">
        <OrganizationCard canEdit={isAdmin} onSaved={reload} />
        <PasswordCard />
      </div>
    </>
  );
}

function OrganizationCard({ canEdit, onSaved }: { canEdit: boolean; onSaved: () => Promise<void> }) {
  const [org, setOrg] = useState<Organization | null>(null);
  const [name, setName] = useState("");
  const [industry, setIndustry] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  const { user } = useAuth();
  const signedIn = !!user;

  useEffect(() => {
    if (!signedIn) return;
    api.get<Organization>("/organization/").then((o) => {
      setOrg(o);
      setName(o.name);
      setIndustry(o.industry);
    });
  }, [signedIn]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    try {
      const o = await api.patch<Organization>("/organization/", { name, industry });
      setOrg(o);
      await onSaved();
      setMsg({ kind: "success", text: "Organization updated." });
    } catch (err) {
      setMsg({ kind: "error", text: err instanceof ApiError ? err.message : "Could not save." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold">Organization</h2>
      {!org ? (
        <Spinner />
      ) : (
        <form onSubmit={save} className="mt-4 max-w-md space-y-4">
          {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
          <TextField label="Name" value={name} onChange={(e) => setName(e.target.value)} disabled={!canEdit} required />
          <TextField label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)} disabled={!canEdit} />
          <TextField label="Organization ID" value={org.slug} disabled readOnly />
          {canEdit ? (
            <Button type="submit" loading={busy}>
              Save changes
            </Button>
          ) : (
            <p className="text-xs text-muted">Only organization admins can edit these details.</p>
          )}
        </form>
      )}
    </Card>
  );
}

function PasswordCard() {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string[]>>({});
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMsg(null);
    setErrors({});
    try {
      await api.post("/auth/change-password/", { current_password: current, new_password: next });
      setCurrent("");
      setNext("");
      setMsg({ kind: "success", text: "Password updated." });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrors(err.errors);
        if (!Object.keys(err.errors).length) setMsg({ kind: "error", text: err.message });
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-6">
      <h2 className="text-base font-semibold">Change password</h2>
      <form onSubmit={submit} className="mt-4 max-w-md space-y-4">
        {msg && <Alert kind={msg.kind}>{msg.text}</Alert>}
        <TextField
          label="Current password"
          type="password"
          autoComplete="current-password"
          required
          value={current}
          onChange={(e) => setCurrent(e.target.value)}
          error={errors.current_password?.[0]}
        />
        <TextField
          label="New password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={next}
          onChange={(e) => setNext(e.target.value)}
          error={errors.new_password?.[0]}
        />
        <Button type="submit" loading={busy}>
          Update password
        </Button>
      </form>
    </Card>
  );
}
