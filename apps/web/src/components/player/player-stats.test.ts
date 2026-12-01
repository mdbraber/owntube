import { describe, expect, it } from "vitest";
import { maxAvailableText } from "@/components/player/player-stats";

describe("maxAvailableText", () => {
  it("shows the tallest rendition with its frame rate", () => {
    expect(
      maxAvailableText("aaaaaaaaaaa", {
        width: 3840,
        height: 2160,
        frameRate: 60,
      }),
    ).toBe("2160p60 · 3840×2160");
  });

  it("keeps the video's max after a fallback engine with a shorter ladder", () => {
    maxAvailableText("bbbbbbbbbbb", { width: 3840, height: 2160 });
    expect(maxAvailableText("bbbbbbbbbbb", { width: 1920, height: 1080 })).toBe(
      "2160p · 3840×2160 (this player: 1080p)",
    );
  });

  it("is a dash when nothing is known", () => {
    expect(maxAvailableText("ccccccccccc", undefined)).toBe("–");
  });
});
