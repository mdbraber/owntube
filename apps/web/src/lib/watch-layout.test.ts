import { describe, expect, it } from "vitest";
import {
  parseCinemaCookie,
  parseSidebarWidthCookie,
  SIDEBAR_WIDTH,
} from "./watch-layout";

describe("watch layout cookies", () => {
  it("reads cinema on, off, or not chosen", () => {
    expect(parseCinemaCookie("1")).toBe(true);
    expect(parseCinemaCookie("0")).toBe(false);
    expect(parseCinemaCookie(undefined)).toBeNull();
    expect(parseCinemaCookie("yes")).toBeNull();
  });

  it("reads a sidebar width within the limits", () => {
    expect(parseSidebarWidthCookie(undefined)).toBe(SIDEBAR_WIDTH.default);
    expect(parseSidebarWidthCookie("512")).toBe(512);
    expect(parseSidebarWidthCookie("9999")).toBe(SIDEBAR_WIDTH.max);
    expect(parseSidebarWidthCookie("x")).toBe(SIDEBAR_WIDTH.default);
  });
});
