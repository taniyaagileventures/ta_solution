/** Medium-format date, e.g. "Dec 2, 2026". */
export const fmtDate = (iso: string): string => new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });

/** Relative time such as "5m ago"; falls back to a date after 30 days. */
export function timeAgo(iso: string, now: number = Date.now()): string {
  const mins = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString(undefined, { dateStyle: "medium" });
}
