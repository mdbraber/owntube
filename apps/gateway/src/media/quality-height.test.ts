import { describe, expect, it } from "vitest";
import { qualityHeight } from "./routes.js";

describe("qualityHeight", () => {
  it("is the height of a landscape picture", () => {
    expect(qualityHeight({ width: 1280, height: 720 })).toBe(720);
  });
  it("is the width of a vertical picture (a Short)", () => {
    expect(qualityHeight({ width: 720, height: 1280 })).toBe(720);
    expect(qualityHeight({ width: 360, height: 640 })).toBe(360);
  });
  it("falls back to the height when the width is unknown", () => {
    expect(qualityHeight({ width: 0, height: 480 })).toBe(480);
  });
});
