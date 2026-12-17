import { describe, expect, it } from "vitest";
import { centerCues } from "./captions.ts";

describe("centerCues", () => {
  it("drops YouTube's left-pinning cue settings", () => {
    const vtt = [
      "WEBVTT",
      "Kind: captions",
      "Language: en",
      "",
      "00:00:00.320 --> 00:00:03.110 align:start position:0%",
      " ",
      "so<00:00:00.640><c> today</c>",
      "",
      "00:00:03.110 --> 00:00:05.000 align:start position:0% line:85%",
      "hello",
      "",
    ].join("\n");
    expect(centerCues(vtt)).toBe(
      [
        "WEBVTT",
        "Kind: captions",
        "Language: en",
        "",
        "00:00:00.320 --> 00:00:03.110",
        " ",
        "so<00:00:00.640><c> today</c>",
        "",
        "00:00:03.110 --> 00:00:05.000 line:85%",
        "hello",
        "",
      ].join("\n"),
    );
  });

  it("leaves cues without settings alone", () => {
    const vtt = "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nhi\n";
    expect(centerCues(vtt)).toBe(vtt);
  });
});
