import { describe, expect, it } from "vitest";
import {
  listOfLinks,
  sharedPlaylistPath,
  YOUTUBE_WATCH_VIDEOS_MAX,
  youtubePlaylistLink,
} from "@/lib/list-share";

describe("youtubePlaylistLink", () => {
  it("joins the ids into a watch_videos link", () => {
    expect(youtubePlaylistLink(["aaaaaaaaaaa", "bbbbbbbbbbb"])).toEqual({
      url: "https://www.youtube.com/watch_videos?video_ids=aaaaaaaaaaa,bbbbbbbbbbb",
      included: 2,
      total: 2,
    });
  });
  it("keeps only the first 50 and reports the total", () => {
    const ids = Array.from({ length: 130 }, (_, i) => `id${i}`);
    const link = youtubePlaylistLink(ids);
    expect(link.included).toBe(YOUTUBE_WATCH_VIDEOS_MAX);
    expect(link.total).toBe(130);
    expect(link.url.endsWith(",id49")).toBe(true);
  });
});

describe("listOfLinks", () => {
  it("writes one title and link per line, falling back to the id", () => {
    expect(
      listOfLinks([
        { videoId: "aaaaaaaaaaa", title: "First" },
        { videoId: "bbbbbbbbbbb", title: "  " },
      ]),
    ).toBe(
      "First — https://www.youtube.com/watch?v=aaaaaaaaaaa\nbbbbbbbbbbb — https://www.youtube.com/watch?v=bbbbbbbbbbb",
    );
  });
});

describe("sharedPlaylistPath", () => {
  it("encodes the token", () => {
    expect(sharedPlaylistPath("abc_DEF-1")).toBe("/playlists/shared/abc_DEF-1");
  });
});
