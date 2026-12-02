import path from "node:path";
import { and, eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { runSqlMigrations } from "@/server/db/run-migrations";
import { playlistItems, users, videoMemos } from "@/server/db/schema";
import { addVideoToPlaylist } from "@/server/playlists/add-item";
import {
  PLAYLIST_SORTS,
  type PlaylistSort,
} from "@/server/playlists/items-query";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

const gateway = vi.hoisted(() => ({
  titles: new Map<string, string>(),
  calls: [] as string[][],
}));

// The gateway knows the titles in `gateway.titles`; other ids it leaves out.
vi.mock("@/server/catalog", () => ({
  fetchVideoSummaries: async (ids: readonly string[]) => {
    gateway.calls.push([...ids]);
    return new Map(
      ids.flatMap((id) => {
        const title = gateway.titles.get(id);
        return title ? [[id, { videoId: id, title, channelName: "Ch" }]] : [];
      }),
    );
  },
}));

// Added in this order (each to the front), at these times; `d` has no title anywhere.
const VIDEOS = [
  { id: "aaaaaaaaaaa", title: "Zebra crossing", addedAt: 100 },
  { id: "bbbbbbbbbbb", title: "apple pie", addedAt: 300 },
  { id: "ccccccccccc", title: "Mango", addedAt: 200 },
  { id: "ddddddddddd", title: undefined, addedAt: 400 },
  { id: "eeeeeeeeeee", title: "banana 100%", addedAt: 250 },
] as const;
const [a, b, c, d, e] = VIDEOS.map((v) => v.id) as [
  string,
  string,
  string,
  string,
  string,
];

const EXPECTED: Record<PlaylistSort, string[]> = {
  // Each new item goes first.
  manual: [e, d, c, b, a],
  added_desc: [d, b, e, c, a],
  added_asc: [a, c, e, b, d],
  // Case-insensitive; untitled last both ways.
  title_asc: [b, e, c, a, d],
  title_desc: [a, c, e, b, d],
};

let userSeq = 0;
function userIn(db: ReturnType<typeof createTestDb>["db"]) {
  const ts = 1;
  const user = db
    .insert(users)
    .values({
      email: `sort${userSeq++}@example.com`,
      passwordHash: "x",
      createdAt: ts,
      updatedAt: ts,
    })
    .returning({ id: users.id })
    .get();
  return {
    userId: user.id,
    caller: appRouter.createCaller({ db, userId: user.id }),
  };
}

async function setup() {
  gateway.titles.clear();
  gateway.calls.length = 0;
  for (const v of VIDEOS) if (v.title) gateway.titles.set(v.id, v.title);
  const { db, sqlite } = createTestDb();
  const { userId, caller } = userIn(db);
  const { id: playlistId } = await caller.playlists.create({ name: "Mix" });
  for (const v of VIDEOS)
    addVideoToPlaylist(db, userId, { playlistId, videoId: v.id }, v.addedAt);
  /** Every id, a page of `limit` at a time through itemsPage's cursors. */
  const pageAll = async (
    opts: { sort?: PlaylistSort; q?: string },
    limit = 2,
  ) => {
    const out: string[] = [];
    let cursor: string | null = null;
    let total = -1;
    for (let guard = 0; guard < 50; guard++) {
      const page: Awaited<ReturnType<typeof caller.playlists.itemsPage>> =
        await caller.playlists.itemsPage({
          playlistId,
          limit,
          cursor,
          ...opts,
        });
      expect(page.items.length).toBeLessThanOrEqual(limit);
      out.push(...page.items.map((i) => i.videoId));
      total = page.total;
      if (!page.nextCursor) break;
      cursor = page.nextCursor;
    }
    return { ids: out, total };
  };
  return { db, sqlite, userId, caller, playlistId, pageAll };
}

describe("playlist sort", () => {
  it("orders the whole playlist in every sort", async () => {
    const { caller, playlistId, sqlite } = await setup();
    for (const sort of PLAYLIST_SORTS) {
      const page = await caller.playlists.itemsPage({
        playlistId,
        limit: 100,
        sort,
      });
      expect(
        page.items.map((i) => i.videoId),
        sort,
      ).toEqual(EXPECTED[sort]);
      expect(page.total).toBe(5);
      expect(page.nextCursor).toBeNull();
    }
    sqlite.close();
  });

  it("pages through every sort with the cursor, each item once", async () => {
    const { pageAll, sqlite } = await setup();
    for (const sort of PLAYLIST_SORTS) {
      for (const limit of [1, 2, 3]) {
        const { ids, total } = await pageAll({ sort }, limit);
        expect(ids, `${sort} by ${limit}`).toEqual(EXPECTED[sort]);
        expect(total).toBe(5);
      }
    }
    sqlite.close();
  });

  it("saves the sort per playlist; the page, the TV list and the header follow it", async () => {
    const { caller, playlistId, sqlite, db } = await setup();
    const other = await caller.playlists.create({ name: "Other" });
    expect((await caller.playlists.detail({ playlistId }))?.sortOrder).toBe(
      "manual",
    );
    expect(
      await caller.playlists.setSort({ playlistId, sort: "added_desc" }),
    ).toEqual({ ok: true });
    expect((await caller.playlists.detail({ playlistId }))?.sortOrder).toBe(
      "added_desc",
    );
    expect(
      (await caller.playlists.detail({ playlistId: other.id }))?.sortOrder,
    ).toBe("manual");
    const page = await caller.playlists.itemsPage({ playlistId, limit: 10 });
    expect(page.sort).toBe("added_desc");
    expect(page.items.map((i) => i.videoId)).toEqual(EXPECTED.added_desc);
    // itemsDetailed (TV app, home blocks) stays a plain array, in that order.
    const rows = await caller.playlists.itemsDetailed({ playlistId });
    expect(rows.map((r) => r.videoId)).toEqual(EXPECTED.added_desc);
    const offsetPage = await caller.playlists.itemsDetailed({
      playlistId,
      limit: 2,
      cursor: 2,
    });
    expect(offsetPage.map((r) => r.videoId)).toEqual(
      EXPECTED.added_desc.slice(2, 4),
    );
    // Someone else can't change it.
    const stranger = userIn(db).caller;
    expect(
      await stranger.playlists.setSort({ playlistId, sort: "title_asc" }),
    ).toEqual({ ok: false });
    sqlite.close();
  });

  it("a new item while paging newest-first neither repeats nor skips a loaded one", async () => {
    const { db, userId, caller, playlistId, sqlite } = await setup();
    const first = await caller.playlists.itemsPage({
      playlistId,
      limit: 2,
      sort: "added_desc",
    });
    expect(first.items.map((i) => i.videoId)).toEqual([d, b]);
    // A Slack share arrives (newest of all).
    addVideoToPlaylist(db, userId, { playlistId, videoId: "fffffffffff" }, 500);
    const rest: string[] = [];
    let cursor = first.nextCursor;
    while (cursor) {
      const page = await caller.playlists.itemsPage({
        playlistId,
        limit: 2,
        sort: "added_desc",
        cursor,
      });
      rest.push(...page.items.map((i) => i.videoId));
      cursor = page.nextCursor;
    }
    expect(rest).toEqual([e, c, a]);
    sqlite.close();
  });

  it("breaks ties on equal added times so pages stay stable", async () => {
    const { db, userId, caller, sqlite, pageAll } = await setup();
    const { id: tied } = await caller.playlists.create({ name: "Tied" });
    const tiedIds = Array.from({ length: 7 }, (_, i) => `tie${i}xxxxxxx`);
    for (const id of tiedIds)
      addVideoToPlaylist(db, userId, { playlistId: tied, videoId: id }, 42);
    const all = async (sort: PlaylistSort) => {
      const out: string[] = [];
      let cursor: string | null = null;
      do {
        const page: Awaited<ReturnType<typeof caller.playlists.itemsPage>> =
          await caller.playlists.itemsPage({
            playlistId: tied,
            limit: 3,
            sort,
            cursor,
          });
        out.push(...page.items.map((i) => i.videoId));
        cursor = page.nextCursor;
      } while (cursor);
      return out;
    };
    expect(await all("added_asc")).toEqual(tiedIds);
    expect(await all("added_desc")).toEqual([...tiedIds].reverse());
    // Untitled ties (none of these has a title) end on the item id too.
    expect(await all("title_asc")).toEqual(tiedIds);
    expect(await all("title_desc")).toEqual([...tiedIds].reverse());
    void pageAll;
    sqlite.close();
  });

  it("a cursor from another sort (or a broken one) starts over", async () => {
    const { caller, playlistId, sqlite } = await setup();
    const first = await caller.playlists.itemsPage({
      playlistId,
      limit: 2,
      sort: "added_desc",
    });
    expect(first.nextCursor).toBeTruthy();
    for (const cursor of [first.nextCursor, "not-a-cursor"]) {
      const page = await caller.playlists.itemsPage({
        playlistId,
        limit: 2,
        sort: "title_asc",
        cursor,
      });
      expect(page.items.map((i) => i.videoId)).toEqual([b, e]);
    }
    sqlite.close();
  });

  it("looks up missing titles once for a title sort, not again within a day", async () => {
    const { caller, playlistId, sqlite } = await setup();
    await caller.playlists.itemsPage({
      playlistId,
      limit: 2,
      sort: "title_asc",
    });
    // First the whole playlist (titles unknown), then the page itself.
    expect(gateway.calls[0]?.sort()).toEqual([a, b, c, d, e]);
    gateway.calls.length = 0;
    await caller.playlists.itemsPage({
      playlistId,
      limit: 2,
      sort: "title_asc",
    });
    // Only the page; `d` (no title anywhere) isn't asked for again.
    expect(gateway.calls).toEqual([[b, e]]);
    sqlite.close();
  });

  it("keeps sorting by stored titles when the gateway is down", async () => {
    const { caller, playlistId, sqlite } = await setup();
    await caller.playlists.itemsPage({
      playlistId,
      limit: 10,
      sort: "title_asc",
    });
    gateway.titles.clear();
    const page = await caller.playlists.itemsPage({
      playlistId,
      limit: 10,
      sort: "title_desc",
    });
    expect(page.items.map((i) => i.videoId)).toEqual(EXPECTED.title_desc);
    expect(page.items[0]?.videoTitle).toBe("Zebra crossing");
    sqlite.close();
  });
});

describe("playlist filter", () => {
  async function withMemos() {
    const ctx = await setup();
    const memo = (
      videoId: string,
      text: string,
      source?: { label?: string; author?: string; url: string },
    ) =>
      ctx.caller.memos.add({
        videoId,
        text,
        videoTitle: "known",
        channelName: "Ch",
        channelId: "UCx",
        ...(source ? { source: { kind: "slack" as const, ...source } } : {}),
      });
    await memo(a, "Great for the road trip");
    await memo(c, "shared there", {
      url: "https://x.slack.com/archives/C1/p1",
      label: "#muziek",
      author: "Jan Jansen",
    });
    await memo(e, "also good", {
      url: "https://x.slack.com/archives/C2/p2",
      label: "#random",
      author: "Piet",
    });
    return ctx;
  }

  it("matches the video title, case-insensitive", async () => {
    const { pageAll, sqlite } = await withMemos();
    expect(await pageAll({ q: "MANGO" })).toEqual({ ids: [c], total: 1 });
    expect((await pageAll({ q: "an" })).ids.sort()).toEqual([c, e].sort());
    sqlite.close();
  });

  it("matches memo text, author and source label", async () => {
    const { pageAll, sqlite } = await withMemos();
    expect((await pageAll({ q: "road TRIP" })).ids).toEqual([a]);
    expect((await pageAll({ q: "jan jansen" })).ids).toEqual([c]);
    expect((await pageAll({ q: "piet" })).ids).toEqual([e]);
    expect(await pageAll({ q: "#muziek" })).toEqual({ ids: [c], total: 1 });
    expect((await pageAll({ q: "muziek" })).ids).toEqual([c]);
    sqlite.close();
  });

  it("finds a Slack share by its #channel in a playlist filled by memos.add", async () => {
    const { caller, sqlite } = await setup();
    const share = (videoId: string, channel: string, n: number) =>
      caller.memos.add({
        videoId,
        text: `listen to this ${n}`,
        source: {
          kind: "slack",
          url: `https://x.slack.com/archives/C/p${n}`,
          label: channel,
          author: "Someone",
        },
        playlistName: "MNOT Slack",
        videoTitle: `Song ${n}`,
        channelName: "Ch",
        channelId: "UCx",
      });
    for (let n = 0; n < 9; n++)
      await share(`slk${n}xxxxxxx`, n % 3 === 0 ? "#muziek" : "#general", n);
    const lists = await caller.playlists.list();
    const mnot = lists.find((l) => l.name === "MNOT Slack");
    expect(mnot).toBeDefined();
    const page = await caller.playlists.itemsPage({
      playlistId: mnot?.id ?? 0,
      limit: 2,
      q: "#muziek",
      sort: "added_asc",
    });
    expect(page.total).toBe(3);
    expect(page.items.map((i) => i.videoId)).toEqual([
      "slk0xxxxxxx",
      "slk3xxxxxxx",
    ]);
    const next = await caller.playlists.itemsPage({
      playlistId: mnot?.id ?? 0,
      limit: 2,
      q: "#muziek",
      sort: "added_asc",
      cursor: page.nextCursor,
    });
    expect(next.items.map((i) => i.videoId)).toEqual(["slk6xxxxxxx"]);
    expect(next.nextCursor).toBeNull();
    sqlite.close();
  });

  it("filters and sorts together, across pages", async () => {
    const { pageAll, sqlite } = await withMemos();
    // Titles with an "a" or a memo with one: a (memo + title), b, c, e.
    expect(await pageAll({ q: "a", sort: "title_desc" }, 1)).toEqual({
      ids: [a, c, e, b],
      total: 4,
    });
    sqlite.close();
  });

  it("only searches the user's own memos", async () => {
    const { db, caller, playlistId, pageAll, sqlite } = await withMemos();
    const stranger = userIn(db).caller;
    await stranger.memos.add({
      videoId: b,
      text: "secret words",
      videoTitle: "x",
      channelName: "Ch",
      channelId: "UCx",
    });
    expect(await pageAll({ q: "secret" })).toEqual({ ids: [], total: 0 });
    // And a stranger sees nothing of this playlist.
    expect(
      await stranger.playlists.itemsPage({ playlistId, limit: 10, q: "a" }),
    ).toMatchObject({ items: [], total: 0 });
    void caller;
    sqlite.close();
  });

  it("takes % and _ literally and shows an empty result", async () => {
    const { pageAll, sqlite } = await withMemos();
    expect((await pageAll({ q: "100%" })).ids).toEqual([e]);
    expect(await pageAll({ q: "%%" })).toEqual({ ids: [], total: 0 });
    expect(await pageAll({ q: "_" })).toEqual({ ids: [], total: 0 });
    expect(await pageAll({ q: "nothing like this" })).toEqual({
      ids: [],
      total: 0,
    });
    sqlite.close();
  });
});

describe("migration 0031", () => {
  it("runs again without harm, and playlists default to manual", async () => {
    const { db, sqlite, caller, playlistId } = await setup();
    await caller.playlists.setSort({ playlistId, sort: "title_asc" });
    expect(() =>
      runSqlMigrations(
        sqlite,
        path.join(process.cwd(), "src/server/db/migrations"),
      ),
    ).not.toThrow();
    expect((await caller.playlists.detail({ playlistId }))?.sortOrder).toBe(
      "title_asc",
    );
    const { id } = await caller.playlists.create({ name: "New" });
    expect((await caller.playlists.detail({ playlistId: id }))?.sortOrder).toBe(
      "manual",
    );
    void db;
    sqlite.close();
  });
});

describe("added date of a shared video", () => {
  const addedAt = (
    db: ReturnType<typeof createTestDb>["db"],
    playlistId: number,
    videoId: string,
  ) =>
    db
      .select({ t: playlistItems.addedAt })
      .from(playlistItems)
      .where(
        and(
          eq(playlistItems.playlistId, playlistId),
          eq(playlistItems.videoId, videoId),
        ),
      )
      .all()[0]?.t;

  it("is the time it was shared, so Recently added follows the Slack channel", async () => {
    const { db, sqlite } = createTestDb();
    const { caller } = userIn(db);
    const share = (videoId: string, occurredAt: number | string) =>
      caller.memos.add({
        videoId,
        text: "listen",
        occurredAt,
        source: {
          kind: "slack",
          url: `https://x.slack.com/archives/C/p${videoId}`,
          label: "#muziek",
        },
        playlistName: "MNOT Slack",
        videoTitle: "Song",
        channelName: "Ch",
        channelId: "UCx",
      });
    // Older messages can arrive later (a backfill, a retry).
    await share("shareNewest", 1_700_003_000);
    await share("shareOldest", "1700001000.000200");
    await share("shareMiddle", 1_700_002_000);
    // A time in the future is clamped to now.
    const before = Math.floor(Date.now() / 1000);
    await share("shareFuture", 9_999_999_999);
    const mnot = (await caller.playlists.list()).find(
      (l) => l.name === "MNOT Slack",
    );
    const playlistId = mnot?.id ?? 0;
    expect(addedAt(db, playlistId, "shareOldest")).toBe(1_700_001_000);
    expect(addedAt(db, playlistId, "shareMiddle")).toBe(1_700_002_000);
    expect(addedAt(db, playlistId, "shareFuture")).toBeGreaterThanOrEqual(
      before,
    );
    expect(addedAt(db, playlistId, "shareFuture")).toBeLessThan(9_999_999_999);
    const page = await caller.playlists.itemsPage({
      playlistId,
      limit: 10,
      sort: "added_desc",
    });
    expect(page.items.map((i) => i.videoId)).toEqual([
      "shareFuture",
      "shareNewest",
      "shareMiddle",
      "shareOldest",
    ]);
    sqlite.close();
  });

  it("a video shared again comes up with its latest share", async () => {
    const { db, sqlite } = createTestDb();
    const { caller } = userIn(db);
    const share = (videoId: string, n: number, occurredAt: number) =>
      caller.memos.add({
        videoId,
        text: "again",
        occurredAt,
        source: { kind: "slack", url: `https://x.slack.com/archives/C/p${n}` },
        playlistName: "MNOT Slack",
        videoTitle: "Song",
        channelName: "Ch",
        channelId: "UCx",
      });
    await share("dQw4w9WgXcQ", 1, 1_700_001_000);
    await share("otherVideo1", 2, 1_700_002_000);
    await share("dQw4w9WgXcQ", 3, 1_700_003_000);
    // An older share arriving late never moves it back.
    await share("dQw4w9WgXcQ", 4, 1_700_000_500);
    const playlistId =
      (await caller.playlists.list()).find((l) => l.name === "MNOT Slack")
        ?.id ?? 0;
    expect(addedAt(db, playlistId, "dQw4w9WgXcQ")).toBe(1_700_003_000);
    const page = await caller.playlists.itemsPage({
      playlistId,
      limit: 10,
      sort: "added_desc",
    });
    expect(page.items.map((i) => i.videoId)).toEqual([
      "dQw4w9WgXcQ",
      "otherVideo1",
    ]);
    // A memo typed in OwnTube is not a share.
    await caller.memos.add({
      videoId: "otherVideo1",
      text: "note",
      playlistId,
    });
    expect(addedAt(db, playlistId, "otherVideo1")).toBe(1_700_002_000);
    sqlite.close();
  });

  it("migration 0033 moves a shared item to its latest share, once", async () => {
    const { db, sqlite } = createTestDb();
    const { userId, caller } = userIn(db);
    const { id: playlistId } = await caller.playlists.create({ name: "Mix" });
    const memo = (videoId: string, occurredAt: number, kind = "slack") =>
      db
        .insert(videoMemos)
        .values({
          userId,
          videoId,
          text: "x",
          occurredAt,
          createdAt: 9000,
          updatedAt: 9000,
          sourceKind: kind,
          sourceUrl:
            kind === "direct" ? null : `https://s/${videoId}/${occurredAt}`,
        })
        .run();
    // After 0032: added at its first share; shared twice more.
    addVideoToPlaylist(db, userId, { playlistId, videoId: "sharedThric" }, 100);
    memo("sharedThric", 100);
    memo("sharedThric", 300);
    memo("sharedThric", 200);
    // Added by hand: no share at its added time, left alone.
    addVideoToPlaylist(db, userId, { playlistId, videoId: "byHand00002" }, 150);
    memo("byHand00002", 400);
    // A later typed memo is not a share.
    addVideoToPlaylist(db, userId, { playlistId, videoId: "typedLater1" }, 100);
    memo("typedLater1", 100);
    memo("typedLater1", 500, "direct");
    const migrations = path.join(process.cwd(), "src/server/db/migrations");
    runSqlMigrations(sqlite, migrations);
    expect(addedAt(db, playlistId, "sharedThric")).toBe(300);
    expect(addedAt(db, playlistId, "byHand00002")).toBe(150);
    expect(addedAt(db, playlistId, "typedLater1")).toBe(100);
    runSqlMigrations(sqlite, migrations);
    expect(addedAt(db, playlistId, "sharedThric")).toBe(300);
    sqlite.close();
  });

  it("migration 0032 moves items a memo added to the share time, once", async () => {
    const { db, sqlite } = createTestDb();
    const { userId, caller } = userIn(db);
    const { id: playlistId } = await caller.playlists.create({ name: "Mix" });
    const memoAt = (videoId: string, occurredAt: number, createdAt: number) =>
      db
        .insert(videoMemos)
        .values({
          userId,
          videoId,
          text: "x",
          occurredAt,
          createdAt,
          updatedAt: createdAt,
          sourceKind: "slack",
          sourceUrl: `https://s/${videoId}/${occurredAt}`,
        })
        .run();
    // Added by memos.add before this change: added_at = the memo's created_at.
    addVideoToPlaylist(
      db,
      userId,
      { playlistId, videoId: "viaMemo0001" },
      5000,
    );
    memoAt("viaMemo0001", 1200, 5000);
    // Added by hand, with a memo that came later: left alone.
    addVideoToPlaylist(
      db,
      userId,
      { playlistId, videoId: "byHand00001" },
      4000,
    );
    memoAt("byHand00001", 1500, 4500);
    // Another user's memo on the same video changes nothing.
    addVideoToPlaylist(
      db,
      userId,
      { playlistId, videoId: "otherUser01" },
      6000,
    );
    const other = userIn(db);
    db.insert(videoMemos)
      .values({
        userId: other.userId,
        videoId: "otherUser01",
        text: "x",
        occurredAt: 100,
        createdAt: 6000,
        updatedAt: 6000,
        sourceKind: "direct",
      })
      .run();
    const migrations = path.join(process.cwd(), "src/server/db/migrations");
    runSqlMigrations(sqlite, migrations);
    expect(addedAt(db, playlistId, "viaMemo0001")).toBe(1200);
    expect(addedAt(db, playlistId, "byHand00001")).toBe(4000);
    expect(addedAt(db, playlistId, "otherUser01")).toBe(6000);
    // Every start runs it again: nothing moves twice.
    runSqlMigrations(sqlite, migrations);
    expect(addedAt(db, playlistId, "viaMemo0001")).toBe(1200);
    sqlite.close();
  });
});
