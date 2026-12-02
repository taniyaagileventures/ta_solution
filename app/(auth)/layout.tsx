"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Logo } from "@/components/logo";
import { Spinner } from "@/components/ui";
import { useAuth } from "@/lib/auth";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (user) router.replace("/dashboard");
  }, [user, router]);

  return (
    <div className="grid min-h-screen lg:grid-cols-[1fr_1.1fr]">
      <aside className="relative hidden flex-col justify-between overflow-hidden bg-[image:var(--hero)] p-12 text-white lg:flex">
        <div className="absolute -right-24 -top-24 size-96 rounded-full bg-white/10" aria-hidden />
        <div className="absolute -bottom-32 -left-16 size-80 rounded-full bg-white/10" aria-hidden />
        <Logo inverted />
        <div className="relative max-w-md">
          <h2 className="text-3xl font-semibold leading-tight">
            One workspace for your organization and its people.
          </h2>
          <p className="mt-4 text-base opacity-85">
            Set up your organization, add employees and give each of them the right role.
          </p>
          <ul className="mt-8 space-y-3 text-sm opacity-90">
            {["Organization Admin", "Talent Acquisition", "Interviewer", "Employee"].map((r) => (
              <li key={r} className="flex items-center gap-3">
                <span className="grid size-5 place-items-center rounded-full bg-white/20 text-xs">✓</span>
                {r}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs opacity-70">TA Solution</p>
      </aside>
      <main className="flex items-center justify-center p-6 sm:p-12">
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
