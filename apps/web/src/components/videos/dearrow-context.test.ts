import { describe, expect, it } from "vitest";
import { deArrowThumbnailUrl } from "./dearrow-context";

describe("deArrowThumbnailUrl", () => {
  it("asks DeArrow's frame server through the gateway's image route", () => {
    expect(deArrowThumbnailUrl("dQw4w9WgXcQ", 12.5)).toBe(
      "/media/img/dearrow/api/v1/getThumbnail?videoID=dQw4w9WgXcQ&time=12.5",
    );
  });
});
