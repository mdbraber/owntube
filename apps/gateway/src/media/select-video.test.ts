import type { VideoFamily, VideoTrack } from "@owntube/playback/tracks";
import { describe, expect, it } from "vitest";
import { selectVideo } from "./routes.js";

function track(family: VideoFamily, height: number, fps = 25): VideoTrack {
  return {
    kind: "video",
    id: `${family}${height}${fps === 25 ? "" : `p${fps}`}`,
    family,
    width: Math.round((height * 16) / 9),
    height,
    fps,
    bitrate: height * 1000,
    mimeType: family === "vp9" ? "video/webm" : "video/mp4",
    codecs: family,
  } as VideoTrack;
}

const ids = (tracks: VideoTrack[]) => tracks.map((t) => t.id);

// hFC7S0bXn9I: H.264 up to 1080p, VP9 only at 360p.
const shortVp9 = [
  track("avc", 144),
  track("avc", 360),
  track("avc", 720),
  track("avc", 1080),
  track("vp9", 360),
];

describe("selectVideo", () => {
  it("drops a family whose ladder stops short of another's", () => {
    expect(ids(selectVideo(shortVp9, { families: ["vp9", "avc"] }))).toEqual([
      "avc144",
      "avc360",
      "avc720",
      "avc1080",
    ]);
  });

  it("keeps H.264 next to a VP9 ladder that goes past 1080p", () => {
    const video = [track("avc", 1080), track("vp9", 1080), track("vp9", 2160)];
    expect(ids(selectVideo(video, {}))).toEqual([
      "avc1080",
      "vp91080",
      "vp92160",
    ]);
  });

  it("compares ladders under the quality cap", () => {
    const video = [track("avc", 720), track("avc", 1080), track("vp9", 720)];
    expect(ids(selectVideo(video, { maxHeight: 720 }))).toEqual([
      "avc720",
      "vp9720",
    ]);
  });

  it("prefers the first listed family on a tie", () => {
    expect(
      ids(selectVideo(shortVp9, { prefer: ["vp9", "av01", "avc"] })),
    ).toEqual(["avc144", "avc360", "avc720", "avc1080"]);
    const full = [track("avc", 1080), track("vp9", 1080), track("av01", 1080)];
    expect(ids(selectVideo(full, { prefer: ["vp9", "av01", "avc"] }))).toEqual([
      "vp91080",
    ]);
  });

  it("prefers the family whose ladder goes highest", () => {
    const prefer: VideoFamily[] = ["vp9", "av01", "avc"];
    const vp9In4k = [
      track("avc", 1080),
      track("vp9", 1080),
      track("vp9", 2160),
    ];
    expect(ids(selectVideo(vp9In4k, { prefer }))).toEqual([
      "vp91080",
      "vp92160",
    ]);
    const av1In4k = [
      track("avc", 1080),
      track("vp9", 1440),
      track("av01", 1440),
      track("av01", 2160),
    ];
    expect(ids(selectVideo(av1In4k, { prefer }))).toEqual([
      "av011440",
      "av012160",
    ]);
  });

  it("compares the frame rate at the top quality", () => {
    const video = [
      track("vp9", 720, 60),
      track("vp9", 1080, 30),
      track("avc", 1080, 60),
    ];
    expect(ids(selectVideo(video, { prefer: ["vp9", "avc"] }))).toEqual([
      "avc1080p60",
    ]);
  });

  it("compares preferred ladders under the quality cap", () => {
    const video = [track("avc", 1080), track("vp9", 1080), track("av01", 2160)];
    expect(
      ids(selectVideo(video, { prefer: ["vp9", "av01"], maxHeight: 1080 })),
    ).toEqual(["vp91080"]);
  });

  it("never picks a family the client did not list", () => {
    expect(selectVideo(shortVp9, { prefer: ["vp9"] }).length).toBe(1);
  });

  it("offers nothing when no preferred family is left", () => {
    expect(selectVideo(shortVp9, { prefer: ["av01"] })).toEqual([]);
  });

  it("keeps a lone family, however short its ladder", () => {
    expect(ids(selectVideo(shortVp9, { families: ["vp9"] }))).toEqual([
      "vp9360",
    ]);
  });
});
