"use client";

import { useEffect, useState } from "react";
import { Alert, Button, TextField } from "@/components/ui";
import { ApiError } from "@/lib/api";
import { useAuth } from "@/features/auth/auth-provider";
import type { Challenge, ChallengeKind } from "@/features/auth/auth-provider";

/** "Enter the code we emailed you" step shared by sign-in and sign-up. */
export function OtpStep({ kind, initial, onBack }: { kind: ChallengeKind; initial: Challenge; onBack: () => void }) {
  const { verifyCode, resendCode } = useAuth();
  const [challenge, setChallenge] = useState(initial);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(initial.resend_in);

  useEffect(() => {
    if (wait <= 0) return;
    const timer = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(timer);
  }, [wait]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setNotice("");
    setBusy(true);
    try {
      await verifyCode(kind, challenge.challenge_id, code.trim());
    } catch (err) {
      const fieldError = err instanceof ApiError ? err.errors.otp?.[0] || err.errors.challenge_id?.[0] : undefined;
      setError(fieldError ?? (err instanceof ApiError ? err.message : "Unable to verify the code."));
      setBusy(false);
    }
  }

  async function onResend() {
    setError("");
    setNotice("");
    try {
      const next = await resendCode(kind, challenge.challenge_id);
      setChallenge(next);
      setWait(next.resend_in);
      setCode("");
      setNotice("A new code is on its way.");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.errors.otp?.[0] ?? err.message);
        // The server reports the real cooldown in its message; keep the button from being spammed.
        if (err.status === 429) setWait(5);
      } else {
        setError("Unable to send a new code.");
      }
    }
  }

  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Check your email</h1>
      <p className="mt-1 text-sm text-muted">
        We sent a 6-digit code to <span className="font-medium text-foreground">{challenge.email}</span>. It expires in{" "}
        {Math.round(challenge.expires_in / 60)} minutes.
      </p>

      <form onSubmit={onSubmit} className="mt-8 space-y-4">
        {error && <Alert>{error}</Alert>}
        {notice && !error && <p className="text-sm text-success">{notice}</p>}
        <TextField
          label="Verification code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          pattern="[0-9]{6}"
          required
          autoFocus
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
          className="tracking-[0.5em]"
        />
        <Button type="submit" loading={busy} disabled={code.length !== 6} className="w-full">
          {kind === "register" ? "Verify and create organization" : "Verify and sign in"}
        </Button>
      </form>

      <div className="mt-6 flex items-center justify-between text-sm">
        <button type="button" onClick={onBack} className="text-muted hover:text-foreground">
          ← Back
        </button>
        <button
          type="button"
          onClick={onResend}
          disabled={wait > 0}
          className="font-medium text-brand hover:underline disabled:cursor-not-allowed disabled:text-muted disabled:no-underline"
        >
          {wait > 0 ? `Resend code in ${wait}s` : "Resend code"}
        </button>
      </div>
    </>
  );
}
