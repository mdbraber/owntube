import { describe, expect, it } from "vitest";
import {
  cleanDeArrowTitle,
  pickDeArrowBranding,
  pickDeArrowThumbnailTime,
  pickDeArrowTitle,
} from "@/lib/dearrow";

const title = (over: Record<string, unknown> = {}) => ({
  title: "How the bridge was built",
  original: false,
  votes: 0,
  locked: false,
  UUID: "t1",
  ...over,
});

const thumb = (over: Record<string, unknown> = {}) => ({
  timestamp: 42.5,
  original: false,
  votes: 0,
  locked: false,
  UUID: "th1",
  ...over,
});

describe("cleanDeArrowTitle", () => {
  it("drops a leading > per word, keeps others", () => {
    expect(cleanDeArrowTitle(">iPhone review of the >GPU a>b")).toBe(
      "iPhone review of the GPU a>b",
    );
  });

  it("turns ‹ back into < and trims", () => {
    expect(cleanDeArrowTitle("  x ‹ y ")).toBe("x < y");
  });

  it("leaves a lone > alone", () => {
    expect(cleanDeArrowTitle("a > b")).toBe("a > b");
  });
});

describe("pickDeArrowTitle", () => {
  it("uses the first title when trusted and not original", () => {
    expect(pickDeArrowTitle([title(), title({ title: "Second" })])).toBe(
      "How the bridge was built",
    );
  });

  it("skips an original first title (does not fall through to the next)", () => {
    expect(
      pickDeArrowTitle([title({ original: true }), title({ title: "B" })]),
    ).toBeNull();
  });

  it("skips a downvoted unlocked title, keeps a downvoted locked one", () => {
    expect(pickDeArrowTitle([title({ votes: -1 })])).toBeNull();
    expect(pickDeArrowTitle([title({ votes: -1, locked: true })])).toBe(
      "How the bridge was built",
    );
  });

  it("returns null for empty, malformed or blank input", () => {
    expect(pickDeArrowTitle([])).toBeNull();
    expect(pickDeArrowTitle([{ votes: 3 }])).toBeNull();
    expect(pickDeArrowTitle([title({ title: "   " })])).toBeNull();
  });
});

describe("pickDeArrowThumbnailTime", () => {
  it("follows the same rule as titles", () => {
    expect(pickDeArrowThumbnailTime([thumb()])).toBe(42.5);
    expect(pickDeArrowThumbnailTime([thumb({ original: true })])).toBeNull();
    expect(pickDeArrowThumbnailTime([thumb({ votes: -2 })])).toBeNull();
    expect(pickDeArrowThumbnailTime([thumb({ timestamp: null })])).toBeNull();
  });
});

describe("pickDeArrowBranding", () => {
  it("combines title and thumbnail, or null when neither applies", () => {
    expect(
      pickDeArrowBranding({ titles: [title()], thumbnails: [thumb()] }),
    ).toEqual({ title: "How the bridge was built", thumbnailTime: 42.5 });
    expect(
      pickDeArrowBranding({ titles: [title({ original: true })] }),
    ).toBeNull();
    expect(pickDeArrowBranding("nope")).toBeNull();
  });
});
