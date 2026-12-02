"use client";

import { useState } from "react";
import { Logo } from "@/components/layout/logo";
import { Alert, Button, TextField } from "@/components/ui";
import { api, ApiError } from "@/lib/api";
import { useAuth } from "@/features/auth/auth-provider";

/** Shown instead of the app until an employee replaces the temporary password they were emailed. */
export function ForcePasswordChange() {
  const { user, reload, logout } = useAuth();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    if (next !== confirm) {
      setFieldErrors({ confirm: ["The passwords do not match."] });
      return;
    }
    setBusy(true);
    try {
      await api.post("/auth/change-password/", { current_password: current, new_password: next });
      await reload();
    } catch (err) {
      if (err instanceof ApiError) {
        setFieldErrors(err.errors);
        setError(Object.keys(err.errors).length ? "" : err.message);
      } else {
        setError("Unable to update the password.");
      }
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center p-6">
      <div className="w-full max-w-md">
        <Logo />
        <h1 className="mt-8 text-2xl font-semibold tracking-tight">Choose your own password</h1>
        <p className="mt-1 text-sm text-muted">
          Hi {user?.full_name}, you signed in with a temporary password. Set a new one to continue.
        </p>

        <form onSubmit={onSubmit} className="mt-8 space-y-4">
          {error && <Alert>{error}</Alert>}
          <TextField
            label="Temporary password"
            type="password"
            autoComplete="current-password"
            required
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
            error={fieldErrors.current_password?.[0]}
          />
          <TextField
            label="New password"
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={next}
            onChange={(e) => setNext(e.target.value)}
            error={fieldErrors.new_password?.[0]}
            hint="At least 8 characters, and different from the temporary password."
          />
          <TextField
            label="Confirm new password"
            type="password"
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            error={fieldErrors.confirm?.[0]}
          />
          <Button type="submit" loading={busy} className="w-full">
            Save and continue
          </Button>
        </form>

        <button type="button" onClick={logout} className="mt-6 text-sm text-muted hover:text-foreground">
          Sign out
        </button>
      </div>
    </main>
  );
}
