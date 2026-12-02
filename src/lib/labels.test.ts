import { describe, expect, it } from "vitest";
import { label } from "./labels";

describe("label", () => {
  it("maps API enum values to display text", () => {
    expect(label("full_time")).toBe("Full-time");
    expect(label("post_graduate")).toBe("Post-graduate");
    expect(label("per_year")).toBe("per year");
  });

  it("returns unknown values unchanged", () => {
    expect(label("Engineering")).toBe("Engineering");
  });
});
