"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "./logo";
import { Spinner } from "@/components/ui";
import { useAuth } from "@/features/auth/auth-provider";

export function AuthShell({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user) router.replace("/dashboard");
  }, [user, router]);

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[image:var(--hero)] p-12 text-white lg:flex">
        <Logo inverted />
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight tracking-tight">
            One workspace for your organization and its people.
          </h2>
          <p className="mt-4 text-base text-slate-300">
            Set up your organization, add employees and give each of them the right role.
          </p>
          <ul className="mt-8 space-y-3 text-sm text-slate-200">
            {["Organization Admin", "Talent Acquisition", "Interviewer", "Employee"].map((r) => (
              <li key={r} className="flex items-center gap-3">
                <span className="grid size-5 place-items-center rounded-full bg-white/10 text-xs text-white ring-1 ring-white/20">
                  ✓
                </span>
                {r}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-slate-400">TA Solution</p>
      </aside>
      <main className="flex items-center justify-center bg-surface p-6 sm:p-12">
        <div className="w-full max-w-md">
          <div className="mb-8 lg:hidden">
            <Logo />
          </div>
          {(loading || user) && <Spinner />}
          <div hidden={loading || !!user}>{children}</div>
        </div>
      </main>
    </div>
  );
}
