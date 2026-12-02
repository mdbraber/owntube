import { describe, expect, it } from "vitest";
import { heatmapPath } from "@/lib/video-heatmap";

describe("heatmapPath", () => {
  it("curves through each bucket's middle, filled to the bottom", () => {
    expect(heatmapPath({ bucketMs: 5000, intensities: [1, 0] }, 10)).toBe(
      "M0 100 L0 0 L250 0 C500 0 500 90 750 90 L1000 90 L1000 100 Z",
    );
  });

  it("cuts off buckets past the end of the video", () => {
    // Three 4 s buckets over a 10 s video: the third starts at 8 s and ends past it.
    const d = heatmapPath({ bucketMs: 4000, intensities: [0, 0.5, 1] }, 10);
    expect(d).toBe(
      "M0 100 L0 90 L200 90 C400 90 400 45 600 45 C800 45 800 0 1000 0 L1000 0 L1000 100 Z",
    );
    expect(
      heatmapPath({ bucketMs: 4000, intensities: [0, 0.5, 1, 1] }, 10),
    ).toBe(d);
  });

  it("draws nothing without a duration", () => {
    expect(heatmapPath({ bucketMs: 1000, intensities: [1] }, 0)).toBeNull();
    expect(
      heatmapPath({ bucketMs: 1000, intensities: [1] }, Number.NaN),
    ).toBeNull();
  });
});
