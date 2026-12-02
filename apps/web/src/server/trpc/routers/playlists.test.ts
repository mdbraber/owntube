import { eq } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import { playlistItems, users } from "@/server/db/schema";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

const lookups = vi.hoisted(() => ({ calls: [] as string[][] }));

// Titles come from the gateway; here each id is its own title.
vi.mock("@/server/catalog", () => ({
  fetchVideoSummaries: async (ids: readonly string[]) => {
    lookups.calls.push([...ids]);
    return new Map(ids.map((id) => [id, { videoId: id, title: id }]));
  },
}));

const ids = (n: number) =>
  Array.from({ length: n }, (_, i) => `vid${String(i).padStart(8, "0")}`);

async function playlistOf(videoIds: string[]) {
  const { db, sqlite } = createTestDb();
  const ts = Math.floor(Date.now() / 1000);
  const user = db
    .insert(users)
    .values({
      email: "pages@example.com",
      passwordHash: "x",
      createdAt: ts,
      updatedAt: ts,
    })
    .returning({ id: users.id })
    .get();
  const caller = appRouter.createCaller({ db, userId: user.id });
  const { id: playlistId } = await caller.playlists.create({ name: "Long" });
  // A new item goes first: add last-first, so they show in the given order.
  for (const videoId of [...videoIds].reverse())
    await caller.playlists.addItem({ playlistId, videoId });
  const order = async () =>
    (await caller.playlists.itemsDetailed({ playlistId })).map(
      (r) => r.videoId,
    );
  return { db, sqlite, caller, playlistId, order };
}

describe("playlistsRouter", () => {
  it("creates playlist and adds an item", async () => {
    const { db, sqlite } = createTestDb();
    const ts = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "playlist@example.com",
        passwordHash: "x",
        createdAt: ts,
        updatedAt: ts,
      })
      .returning({ id: users.id })
      .get();
    const caller = appRouter.createCaller({ db, userId: user.id });
    const created = await caller.playlists.create({ name: "Favorites" });
    await caller.playlists.addItem({
      playlistId: created.id,
      videoId: "dQw4w9WgXcQ",
      channelId: "UCX",
    });
    const lists = await caller.playlists.list();
    expect(lists).toHaveLength(1);
    expect(lists[0]?.itemCount).toBe(1);
    sqlite.close();
  });

  it("adds a new item to the front of the manual order", async () => {
    const [a, b, c] = ids(3) as [string, string, string];
    const { caller, playlistId, sqlite, order } = await playlistOf([a, b]);
    await caller.playlists.addItem({ playlistId, videoId: c });
    expect(await order()).toEqual([c, a, b]);
    // One already there stays put.
    await caller.playlists.addItem({ playlistId, videoId: b });
    expect(await order()).toEqual([c, a, b]);
    // After a reorder (positions 0…n-1) the next one still goes first.
    await caller.playlists.reorderItems({ playlistId, videoIds: [b, a, c] });
    const d = "vidnewfront";
    await caller.playlists.addItem({ playlistId, videoId: d });
    expect(await order()).toEqual([d, b, a, c]);
    sqlite.close();
  });

  it("pages the detailed items and looks up only that page", async () => {
    const all = ids(7);
    const { caller, playlistId, sqlite, order } = await playlistOf(all);
    lookups.calls.length = 0;
    const page = (cursor: number) =>
      caller.playlists
        .itemsDetailed({ playlistId, limit: 3, cursor })
        .then((rows) => rows.map((r) => r.videoTitle));
    expect(await page(0)).toEqual(all.slice(0, 3));
    expect(await page(3)).toEqual(all.slice(3, 6));
    expect(await page(6)).toEqual(all.slice(6));
    expect(lookups.calls.map((c) => c.length)).toEqual([3, 3, 1]);
    // Without a limit, every item (the TV app and home blocks).
    expect(await order()).toEqual(all);
    sqlite.close();
  });

  it("reorders a loaded part of a playlist and leaves the rest", async () => {
    const [a, b, c, d, e] = ids(5) as [string, string, string, string, string];
    const { db, caller, playlistId, sqlite, order } = await playlistOf([
      a,
      b,
      c,
      d,
      e,
    ]);
    // A removal leaves a gap in the positions (0, 2, 3, 4).
    await caller.playlists.removeItem({ playlistId, videoId: b });
    // Only the first two rows were loaded; the page sends just those, swapped.
    await caller.playlists.reorderItems({ playlistId, videoIds: [c, a] });
    expect(await order()).toEqual([c, a, d, e]);
    // The full list still works as before.
    await caller.playlists.reorderItems({ playlistId, videoIds: [e, d, c, a] });
    expect(await order()).toEqual([e, d, c, a]);
    const positions = db
      .select({ p: playlistItems.position })
      .from(playlistItems)
      .where(eq(playlistItems.playlistId, playlistId))
      .all()
      .map((r) => r.p)
      .sort();
    expect(positions).toEqual([0, 1, 2, 3]);
    sqlite.close();
  });
});
