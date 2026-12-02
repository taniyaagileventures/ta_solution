"use client";

import Link from "next/link";
import { useState } from "react";
import { OtpStep } from "@/features/auth/components/otp-step";
import { Alert, Button, TextField } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "./auth-provider";
import type { Challenge } from "./auth-provider";

export default function RegisterPage() {
  const { registerOrganization } = useAuth();
  const [form, setForm] = useState({
    organization_name: "",
    industry: "",
    full_name: "",
    email: "",
    password: "",
  });
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [busy, setBusy] = useState(false);
  const [challenge, setChallenge] = useState<Challenge | null>(null);

  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));
  const err = (key: string) => fieldErrors[key]?.[0];

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setFieldErrors({});
    setBusy(true);
    try {
      setChallenge(await registerOrganization({ ...form, email: form.email.trim() }));
    } catch (e) {
      if (e instanceof ApiError) {
        setFieldErrors(e.errors);
        setError(Object.keys(e.errors).length ? "" : e.message);
      } else {
        setError("Unable to create the organization.");
      }
    } finally {
      setBusy(false);
    }
  }

  if (challenge) return <OtpStep kind="register" initial={challenge} onBack={() => setChallenge(null)} />;

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Set up your organization</h1>
      <p className="mt-1 text-sm text-muted">You will be the Organization Admin and can add your employees next.</p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {error && <Alert>{error}</Alert>}
        <TextField
          label="Organization name"
          required
          value={form.organization_name}
          onChange={set("organization_name")}
          error={err("organization_name")}
        />
        <TextField
          label="Industry (optional)"
          value={form.industry}
          onChange={set("industry")}
          error={err("industry")}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Your full name"
            autoComplete="name"
            required
            value={form.full_name}
            onChange={set("full_name")}
            error={err("full_name")}
          />
          <TextField
            label="Work email"
            type="email"
            autoComplete="email"
            required
            value={form.email}
            onChange={set("email")}
            error={err("email")}
          />
        </div>
        <TextField
          label="Password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          value={form.password}
          onChange={set("password")}
          error={err("password")}
          hint="At least 8 characters."
        />
        <Button type="submit" loading={busy} className="w-full">
          Create organization
        </Button>
      </form>

      <p className="mt-6 text-sm text-muted">
        Already have an account?{" "}
        <Link href="/login" className="font-medium text-brand hover:underline">
          Sign in
        </Link>
      </p>
    </>
  );
}
