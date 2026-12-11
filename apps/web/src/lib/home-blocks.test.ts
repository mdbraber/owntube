import { describe, expect, it } from "vitest";
import {
  blockFeedFilter,
  blockFetchCount,
  type HomeBlock,
  homeBlockHref,
  homeBlockTitle,
  isScrollRow,
  isYtPlaylistBlock,
  loadsOnScroll,
  migrateHomeBlockLayout,
  newYtPlaylistBlock,
  parseYtPlaylistId,
  scrollsInside,
} from "@/lib/home-blocks";

function block(patch: Partial<HomeBlock>): HomeBlock {
  return {
    id: "b",
    type: "subscriptions",
    limit: 8,
    rows: 2,
    layout: "cards",
    size: "md",
    ...patch,
  };
}

describe("home block feeds", () => {
  it("favorites resolve on the server", () => {
    const fav = block({ type: "favorites" });
    expect(blockFeedFilter(fav)).toEqual({ favorites: true });
    expect(homeBlockTitle(fav)).toBe("Favorites");
    expect(homeBlockHref(fav)).toBe("/favorites");
  });

  it("tag blocks carry their bundle and match mode", () => {
    const tag = block({
      type: "tag",
      options: { "tag:music": true, "tag:live": true, "tag:news": false },
    });
    expect(blockFeedFilter(tag)).toEqual({
      includeTags: ["music", "live"],
      excludeTags: ["news"],
      tagMatch: "any",
    });
    expect(homeBlockTitle(tag)).toBe("#music · #live");

    const all = block({ ...tag, options: { ...tag.options, matchAll: true } });
    expect(blockFeedFilter(all).tagMatch).toBe("all");
    expect(homeBlockTitle(all)).toBe("#music + #live");
    expect(homeBlockHref(all)).toBe(
      "/tags?tag=music&tag=live&not=news&match=all",
    );
    expect(homeBlockTitle({ ...all, title: " Gigs " })).toBe("Gigs");
  });

  it("subscription blocks keep their any-tag filter", () => {
    expect(blockFeedFilter(block({ options: { "tag:music": true } }))).toEqual({
      includeTags: ["music"],
      excludeTags: undefined,
    });
  });
});

describe("home block layout migration", () => {
  it("turns the old list layout into List", () => {
    expect(
      migrateHomeBlockLayout({ id: "q", layout: "rows", rows: 4 }),
    ).toEqual({ id: "q", layout: "list", rows: 4 });
  });

  it("turns a one-row scrollable card grid into Row and drops the option", () => {
    expect(
      migrateHomeBlockLayout({
        id: "s",
        layout: "cards",
        rows: 1,
        options: { scrollRow: true, hideShorts: false },
      }),
    ).toEqual({
      id: "s",
      layout: "row",
      rows: 1,
      options: { hideShorts: false },
    });
  });

  it("ignores scrollRow on a multi-row grid", () => {
    expect(
      migrateHomeBlockLayout({
        id: "s",
        layout: "cards",
        rows: 2,
        options: { scrollRow: true },
      }),
    ).toEqual({ id: "s", layout: "cards", rows: 2, options: {} });
  });

  it("a Row fetches a first screenful and more", () => {
    expect(blockFetchCount(block({ layout: "row" }))).toBe(48);
    expect(isScrollRow(block({ layout: "row" }))).toBe(true);
    expect(isScrollRow(block({ layout: "cards", rows: 1 }))).toBe(false);
  });
});

describe("YouTube playlist blocks", () => {
  const PL = "PLx0sYbCqOb8TBPRdmBHs5Iftvv9TPboYG";

  it("reads the playlist id from a link or a bare id", () => {
    expect(parseYtPlaylistId(PL)).toBe(PL);
    expect(parseYtPlaylistId(` ${PL} `)).toBe(PL);
    expect(
      parseYtPlaylistId(`https://www.youtube.com/playlist?list=${PL}&si=x`),
    ).toBe(PL);
    expect(
      parseYtPlaylistId(`youtube.com/watch?v=dQw4w9WgXcQ&list=${PL}&index=2`),
    ).toBe(PL);
    expect(
      parseYtPlaylistId(`https://music.youtube.com/playlist?list=${PL}`),
    ).toBe(PL);
    expect(parseYtPlaylistId(`https://owntube.example/playlist/${PL}`)).toBe(
      PL,
    );
    expect(
      parseYtPlaylistId("https://www.youtube.com/watch?v=dQw4w9WgXcQ"),
    ).toBe(null);
    expect(parseYtPlaylistId("hello world")).toBe(null);
    expect(parseYtPlaylistId("")).toBe(null);
  });

  it("is a playlist block that links to the YouTube playlist page", () => {
    const yt = newYtPlaylistBlock(PL);
    expect(yt.type).toBe("playlist");
    expect(isYtPlaylistBlock(yt)).toBe(true);
    expect(isYtPlaylistBlock(block({ type: "playlist", playlistId: 3 }))).toBe(
      false,
    );
    expect(homeBlockHref(yt)).toBe(`/playlist?list=${PL}`);
    expect(homeBlockTitle(yt)).toBe("YouTube playlist");
    expect(homeBlockTitle(yt, "Lo-fi")).toBe("Lo-fi");
    expect(homeBlockTitle({ ...yt, title: "Mine" }, "Lo-fi")).toBe("Mine");
  });
});

describe("blocks that scroll inside", () => {
  it("is cards or a list with scroll on, never a row", () => {
    expect(scrollsInside(block({ scroll: true }))).toBe(true);
    expect(scrollsInside(block({ layout: "list", scroll: true }))).toBe(true);
    expect(scrollsInside(block({ layout: "row", scroll: true }))).toBe(false);
    expect(scrollsInside(block({}))).toBe(false);
  });

  it("loads on as it's scrolled, like a row, and fetches a row's first page", () => {
    expect(loadsOnScroll(block({ scroll: true }))).toBe(true);
    expect(loadsOnScroll(block({ layout: "row" }))).toBe(true);
    expect(loadsOnScroll(block({}))).toBe(false);
    expect(blockFetchCount(block({ scroll: true }))).toBe(48);
    expect(blockFetchCount(block({}))).toBe(16);
  });
});
