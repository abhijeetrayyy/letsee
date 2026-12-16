import { describe, expect, it } from "vitest";
import { opensLabel } from "@/utils/cinema";

describe("opensLabel", () => {
  it("says when a listed film opens, if that's still ahead", () => {
    expect(opensLabel("2026-12-18", "2026-12-16")).toBe("Opens 18 Dec");
  });
  it("says nothing once it has opened, or without a date", () => {
    expect(opensLabel("2026-12-16", "2026-12-16")).toBeNull();
    expect(opensLabel("2026-11-01", "2026-12-16")).toBeNull();
    expect(opensLabel(null, "2026-12-16")).toBeNull();
  });
});
