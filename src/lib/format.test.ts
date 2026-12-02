import { describe, expect, it } from "vitest";
import { fmtDate, timeAgo } from "./format";

const NOW = new Date("2026-12-02T12:00:00Z").getTime();
const ago = (ms: number) => new Date(NOW - ms).toISOString();
const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;

describe("timeAgo", () => {
  it("says 'just now' for under a minute and for future timestamps", () => {
    expect(timeAgo(ago(30_000), NOW)).toBe("just now");
    expect(timeAgo(ago(-5 * MIN), NOW)).toBe("just now");
  });

  it("uses minutes, hours and days", () => {
    expect(timeAgo(ago(5 * MIN), NOW)).toBe("5m ago");
    expect(timeAgo(ago(3 * HOUR), NOW)).toBe("3h ago");
    expect(timeAgo(ago(2 * DAY), NOW)).toBe("2d ago");
  });

  it("switches to a calendar date after 30 days", () => {
    const old = ago(45 * DAY);
    expect(timeAgo(old, NOW)).toBe(fmtDate(old));
  });
});

describe("fmtDate", () => {
  it("formats an ISO timestamp as a medium date", () => {
    expect(fmtDate("2026-12-02T12:00:00Z")).toMatch(/2026/);
  });
});
