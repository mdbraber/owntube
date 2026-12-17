import { describe, expect, it } from "vitest";
import { tvChannelOf, updateFileFor } from "./releases";

describe("TV update channels", () => {
  it("serves OwnTube from update.json, as before channels", () => {
    expect(tvChannelOf(null)).toBe("main");
    expect(tvChannelOf("")).toBe("main");
    expect(updateFileFor("main")).toBe("update.json");
  });

  it("gives Kids and Music their own files", () => {
    expect(updateFileFor(tvChannelOf("kids") ?? "main")).toBe(
      "update-kids.json",
    );
    expect(updateFileFor(tvChannelOf("music") ?? "main")).toBe(
      "update-music.json",
    );
  });

  it("refuses unknown channels (no path tricks)", () => {
    expect(tvChannelOf("../secrets")).toBeNull();
    expect(tvChannelOf("beta")).toBeNull();
  });
});
