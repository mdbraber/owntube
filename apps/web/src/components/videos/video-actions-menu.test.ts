import { describe, expect, it } from "vitest";
import { popoverPosition } from "./video-actions-menu";

const viewport = { width: 1280, height: 800 };

describe("popoverPosition", () => {
  it("opens below the button, right edges aligned", () => {
    expect(
      popoverPosition({ top: 100, bottom: 132, right: 600 }, viewport),
    ).toEqual({ left: 360, top: 136, maxHeight: 656 });
  });

  it("opens above when there's little room below and more above", () => {
    expect(
      popoverPosition({ top: 700, bottom: 732, right: 600 }, viewport),
    ).toEqual({ left: 360, bottom: 104, maxHeight: 688 });
  });

  it("stays on screen at either edge", () => {
    expect(
      popoverPosition({ top: 100, bottom: 132, right: 100 }, viewport).left,
    ).toBe(8);
    expect(
      popoverPosition({ top: 100, bottom: 132, right: 1400 }, viewport).left,
    ).toBe(1032);
  });
});
