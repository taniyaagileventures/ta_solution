"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ForcePasswordChange } from "@/features/auth/components/force-password-change";
import { Logo } from "./logo";
import { Avatar, Spinner, cx } from "@/components/ui";
import { useAuth } from "@/features/auth/auth-provider";
import { ROLE_LABELS } from "@/lib/types";
import type { RoleKey } from "@/lib/types";

const NAV: { href: string; label: string; icon: string; roles?: RoleKey[] }[] = [
  { href: "/dashboard", label: "Dashboard", icon: "M3 12l9-9 9 9M5 10v10h14V10" },
  {
    href: "/job-requests",
    label: "Job requests",
    roles: ["org_admin", "ta"],
    icon: "M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2M9 12h6M9 16h4",
  },
  {
    href: "/employees",
    label: "Employees",
    roles: ["org_admin"],
    icon: "M17 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 10a4 4 0 100-8 4 4 0 000 8M21 20v-2a4 4 0 00-3-3.9M16 2.1a4 4 0 010 7.8",
  },
  {
    href: "/roles",
    label: "Roles",
    roles: ["org_admin"],
    icon: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z",
  },
  {
    href: "/settings",
    label: "Settings",
    icon: "M12 15a3 3 0 100-6 3 3 0 000 6M19.4 15a1.7 1.7 0 00.3 1.8l.1.1a2 2 0 11-2.8 2.8l-.1-.1a1.7 1.7 0 00-1.8-.3 1.7 1.7 0 00-1 1.5V21a2 2 0 11-4 0v-.1a1.7 1.7 0 00-1.1-1.5 1.7 1.7 0 00-1.8.3l-.1.1a2 2 0 11-2.8-2.8l.1-.1a1.7 1.7 0 00.3-1.8 1.7 1.7 0 00-1.5-1H3a2 2 0 110-4h.1a1.7 1.7 0 001.5-1.1 1.7 1.7 0 00-.3-1.8l-.1-.1a2 2 0 112.8-2.8l.1.1a1.7 1.7 0 001.8.3H9a1.7 1.7 0 001-1.5V3a2 2 0 114 0v.1a1.7 1.7 0 001 1.5 1.7 1.7 0 001.8-.3l.1-.1a2 2 0 112.8 2.8l-.1.1a1.7 1.7 0 00-.3 1.8V9a1.7 1.7 0 001.5 1H21a2 2 0 110 4h-.1a1.7 1.7 0 00-1.5 1z",
  },
];

function NavItems({ role, pathname, onNavigate }: { role: RoleKey; pathname: string | null; onNavigate: () => void }) {
  return (
    <>
      {NAV.filter((item) => !item.roles || item.roles.includes(role)).map((item) => {
        const active = pathname === item.href || (pathname?.startsWith(`${item.href}/`) ?? false);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            onClick={onNavigate}
            className={cx(
              "flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium transition",
              active ? "bg-white/10 text-white" : "text-slate-400 hover:bg-white/5 hover:text-white",
            )}
          >
            <svg
              width="18"
              height="18"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d={item.icon} />
            </svg>
            {item.label}
          </Link>
        );
      })}
    </>
  );
}

/** Reads the current path, so it must sit inside a Suspense boundary (dynamic routes). */
function ActiveNavItems({ role, onNavigate }: { role: RoleKey; onNavigate: () => void }) {
  return <NavItems role={role} pathname={usePathname()} onNavigate={onNavigate} />;
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!loading && !user) router.replace("/login");
  }, [loading, user, router]);

  if (!user) {
    // Keep the page rendered (hidden) so the static shell includes it; pages wait for `user` before fetching.
    return (
      <>
        <Spinner />
        <div hidden>{children}</div>
      </>
    );
  }

  if (user.must_change_password) return <ForcePasswordChange />;

  const sidebar = (
    <div className="flex h-full flex-col text-slate-200">
      <div className="px-5 py-5 text-white">
        <Logo inverted />
      </div>
      <div className="mx-3 mb-4 rounded-lg bg-white/5 px-3 py-2.5 ring-1 ring-white/10">
        <p className="text-[11px] font-medium uppercase tracking-wider text-slate-400">Organization</p>
        <p className="mt-0.5 truncate text-sm font-medium text-white">{user.organization.name}</p>
      </div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main">
        <Suspense fallback={<NavItems role={user.role} pathname={null} onNavigate={() => setMenuOpen(false)} />}>
          <ActiveNavItems role={user.role} onNavigate={() => setMenuOpen(false)} />
        </Suspense>
      </nav>
      <div className="border-t border-white/10 p-3">
        <div className="flex items-center gap-3 px-2 py-2">
          <Avatar name={user.full_name} />
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-white">{user.full_name}</p>
            <p className="truncate text-xs text-slate-400">{ROLE_LABELS[user.role]}</p>
          </div>
        </div>
        <button
          onClick={() => {
            logout();
            router.replace("/login");
          }}
          className="mt-1 w-full rounded-md px-3 py-2 text-left text-sm text-slate-400 transition hover:bg-white/5 hover:text-white"
        >
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="sticky top-0 hidden h-screen border-r border-white/5 bg-[var(--sidebar)] lg:block">
        {sidebar}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-white/5 bg-[var(--sidebar)] px-4 py-3 text-white lg:hidden">
        <Logo inverted />
        <button
          onClick={() => setMenuOpen(true)}
          aria-label="Open menu"
          className="rounded-md border border-white/15 p-2 text-white"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>
      </header>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/50" onClick={() => setMenuOpen(false)} aria-hidden />
          <aside className="absolute inset-y-0 left-0 w-72 bg-[var(--sidebar)] shadow-xl">{sidebar}</aside>
        </div>
      )}

      <main className="min-w-0 p-4 sm:p-8 lg:p-10">
        <div className="mx-auto max-w-6xl">{children}</div>
      </main>
    </div>
  );
}
