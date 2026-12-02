import type { KeyboardEvent, MouseEvent, ReactNode } from "react";
import { cx } from "@/components/ui";

/** 12-column bento grid: 2 columns below desktop (stat tiles sit side by side), 12 on desktop. */
export function Bento({ children }: { children: ReactNode }) {
  return <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">{children}</div>;
}

export function Tile({
  className,
  tone = "default",
  children,
  onClick,
  hint = "Open details",
}: {
  className?: string;
  tone?: "default" | "brand" | "soft";
  children: ReactNode;
  /** Makes the whole tile clickable (and keyboard-operable); inner links and buttons keep working. */
  onClick?: () => void;
  hint?: string;
}) {
  const interactive = onClick
    ? {
        role: "button" as const,
        tabIndex: 0,
        "aria-label": hint,
        onClick: (e: MouseEvent<HTMLElement>) => {
          if ((e.target as HTMLElement).closest("a,button,input,select")) return;
          onClick();
        },
        onKeyDown: (e: KeyboardEvent<HTMLElement>) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            onClick();
          }
        },
      }
    : {};
  return (
    <section
      {...interactive}
      className={cx(
        onClick &&
          "cursor-pointer transition duration-200 hover:-translate-y-0.5 hover:shadow-[var(--shadow-lift)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
        "relative overflow-hidden rounded-2xl p-5 shadow-[var(--shadow)] sm:p-6",
        tone === "default" && "border border-border bg-surface",
        tone === "soft" && "border border-transparent bg-brand-soft",
        tone === "brand" && "bg-[image:var(--hero)] text-white",
        className,
      )}
    >
      {children}
    </section>
  );
}

export function TileTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h2 className="text-sm font-semibold tracking-tight">{children}</h2>
      {action}
    </div>
  );
}

export function StatTile({
  label,
  value,
  hint,
  className,
  icon,
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  className?: string;
  icon?: ReactNode;
  onClick?: () => void;
}) {
  return (
    <Tile className={cx("flex flex-col justify-between", className)} onClick={onClick} hint={`${label}: open details`}>
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm text-muted">{label}</p>
        {icon && (
          <span className="grid size-9 place-items-center rounded-xl bg-[image:var(--hero)] text-white shadow-sm">
            {icon}
          </span>
        )}
      </div>
      <div className="mt-4">
        <p className="text-4xl font-semibold tracking-tight">{value}</p>
        {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
      </div>
    </Tile>
  );
}

export interface Segment {
  label: string;
  value: number;
  className: string;
}

/** One segmented bar plus a legend — a compact distribution view. */
export function DistributionBar({ segments }: { segments: Segment[] }) {
  const total = segments.reduce((n, s) => n + s.value, 0);
  return (
    <div>
      <div className="flex h-3 overflow-hidden rounded-full bg-surface-muted" role="img" aria-label="Distribution">
        {total > 0 &&
          segments
            .filter((s) => s.value > 0)
            .map((s) => (
              <div
                key={s.label}
                className={cx("h-full first:rounded-l-full last:rounded-r-full", s.className)}
                style={{ width: `${(s.value / total) * 100}%` }}
                title={`${s.label}: ${s.value}`}
              />
            ))}
      </div>
      <ul className="mt-4 grid gap-2 text-sm">
        {segments.map((s) => (
          <li key={s.label} className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2 text-muted">
              <span className={cx("size-2.5 rounded-full", s.className)} />
              {s.label}
            </span>
            <span className="font-medium tabular-nums">{s.value}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Horizontal bars, scaled to the largest value. */
export function BarList({ items }: { items: { label: string; value: number }[] }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  if (!items.length) return <p className="text-sm text-muted">No data yet.</p>;
  return (
    <ul className="space-y-3">
      {items.map((i) => (
        <li key={i.label}>
          <div className="mb-1 flex items-center justify-between gap-3 text-sm">
            <span className="truncate">{i.label}</span>
            <span className="font-medium tabular-nums">{i.value}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-surface-muted">
            <div
              className="h-full rounded-full bg-[image:var(--hero)]"
              style={{ width: `${(i.value / max) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ul>
  );
}

export function timeAgo(iso: string): string {
  const mins = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
}

export const ICONS = {
  briefcase: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5a2 2 0 012-2h2a2 2 0 012 2v2M3 13h18" />
    </svg>
  ),
  users: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M17 20v-2a4 4 0 00-4-4H7a4 4 0 00-4 4v2M10 10a4 4 0 100-8 4 4 0 000 8M21 20v-2a4 4 0 00-3-3.9M16 2.1a4 4 0 010 7.8" />
    </svg>
  ),
  seat: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  ),
  spark: (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M12 3l2.2 5.8L20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2z" />
    </svg>
  ),
  arrow: (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  ),
};
