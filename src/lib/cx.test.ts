import { describe, expect, it } from "vitest";
import { cx } from "./cx";

describe("cx", () => {
  it("joins truthy class names and skips falsy ones", () => {
    expect(cx("a", false, null, undefined, "", "b")).toBe("a b");
  });

  it("supports conditional classes", () => {
    const active = true;
    expect(cx("base", active && "on", !active && "off")).toBe("base on");
  });
});
