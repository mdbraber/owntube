import { describe, expect, it } from "vitest";
import { clampSidebarWidth, SIDEBAR_WIDTH } from "./watch-page-grid";

describe("clampSidebarWidth", () => {
  it("keeps a dragged width within the limits, rounded", () => {
    expect(clampSidebarWidth(512.4)).toBe(512);
    expect(clampSidebarWidth(100)).toBe(SIDEBAR_WIDTH.min);
    expect(clampSidebarWidth(5000)).toBe(SIDEBAR_WIDTH.max);
  });

  it("falls back to the default for an unreadable kept value", () => {
    expect(clampSidebarWidth(Number("wide"))).toBe(SIDEBAR_WIDTH.default);
  });
});
