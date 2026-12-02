import { cx } from "@/lib/cx";
import { ROLE_LABELS } from "@/lib/types";
import type { RoleKey } from "@/lib/types";

const roleTone: Record<RoleKey, string> = {
  org_admin: "bg-brand-soft text-brand",
  ta: "bg-success-soft text-success",
  interviewer: "bg-amber-100 text-amber-800",
  employee: "bg-surface-muted text-muted",
};

export function RoleBadge({ role }: { role: RoleKey }) {
  return (
    <span className={cx("inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium", roleTone[role])}>
      {ROLE_LABELS[role]}
    </span>
  );
}

export function StatusBadge({ active }: { active: boolean }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-muted">
      <span className={cx("size-1.5 rounded-full", active ? "bg-success" : "bg-muted/50")} />
      {active ? "Active" : "Inactive"}
    </span>
  );
}

export function Avatar({ name }: { name: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
  return (
    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-[image:var(--hero)] text-xs font-semibold text-white">
      {initials || "?"}
    </span>
  );
}
