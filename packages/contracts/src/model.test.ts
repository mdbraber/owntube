import { describe, expect, it } from "vitest";
import { countSchema, videoDetailSchema, videoSummarySchema } from "./model.ts";

const summary = {
  videoId: "dQw4w9WgXcQ",
  title: "t",
  thumbnails: [],
  live: "none",
  isShort: false,
};

describe("model", () => {
  it("accepts a minimal video summary", () => {
    expect(videoSummarySchema.parse(summary)).toEqual(summary);
  });

  it("rejects unknown live states and negative counts", () => {
    expect(
      videoSummarySchema.safeParse({ ...summary, live: "maybe" }).success,
    ).toBe(false);
    expect(
      countSchema.safeParse({ value: -1, approximate: false }).success,
    ).toBe(false);
  });

  it("requires a detail's own fields", () => {
    expect(videoDetailSchema.safeParse(summary).success).toBe(false);
    const detail = {
      ...summary,
      description: "",
      keywords: [],
      captions: [],
      chapters: [],
      related: [],
      unplayable: null,
    };
    // Fields added later default, so answers cached before them still parse.
    expect(videoDetailSchema.parse(detail)).toEqual({
      ...detail,
      audioLanguages: [],
      qualities: [],
    });
  });

  it("drops a malformed storyboard instead of failing the detail", () => {
    const detail = {
      ...summary,
      description: "",
      keywords: [],
      captions: [],
      chapters: [],
      related: [],
      unplayable: null,
      storyboard: {
        kind: "vod",
        templateUrl: "/sb/$M",
        thumbWidth: 160,
        thumbHeight: 90,
        thumbCount: 10,
        intervalMs: 0,
        columns: 5,
        rows: 5,
        sheetCount: 1,
      },
    };
    const parsed = videoDetailSchema.parse(detail);
    expect(parsed.storyboard).toBeUndefined();
    expect(parsed.title).toBe("t");
  });

  it("keeps a heatmap, and drops a malformed one", () => {
    const detail = {
      ...summary,
      description: "",
      keywords: [],
      captions: [],
      chapters: [],
      related: [],
      unplayable: null,
    };
    const heatmap = { bucketMs: 2140, intensities: [1, 0.42, 0] };
    expect(videoDetailSchema.parse({ ...detail, heatmap }).heatmap).toEqual(
      heatmap,
    );
    expect(
      videoDetailSchema.parse({
        ...detail,
        heatmap: { bucketMs: 2140, intensities: [1.5] },
      }).heatmap,
    ).toBeUndefined();
  });
});
