import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { upsertChannelMetaRow } from "@/server/channel-meta/store";
import { users, watchHistory } from "@/server/db/schema";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

describe("historyRouter", () => {
  it("clearProgress forgets the position but keeps the entry", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-clear@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 120,
      positionSeconds: 120,
      videoDurationSeconds: 600,
      completed: false,
    });
    expect((await caller.history.progressAll())[0]?.positionSeconds).toBe(120);

    await caller.history.clearProgress({ videoId: "dQw4w9WgXcQ" });

    // Still in history, but no longer offers to resume.
    const progress = await caller.history.progressAll();
    expect(progress).toHaveLength(1);
    expect(progress[0]?.positionSeconds).toBe(0);
    expect(await caller.history.list({ page: 1, pageSize: 20 })).toHaveLength(
      1,
    );
    sqlite.close();
  });

  it("writes and lists history entries", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 42,
      completed: false,
    });
    const rows = await caller.history.list({ page: 1, pageSize: 20 });
    expect(rows).toHaveLength(1);
    expect(rows[0]?.videoId).toBe("dQw4w9WgXcQ");
    sqlite.close();
  });

  it("names the channel from the meta cache, never by its id", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-channel@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();
    upsertChannelMetaRow(db, {
      channelId: "UC1",
      channelName: "Rick Astley",
      avatarUrl: null,
    });

    const caller = appRouter.createCaller({ db, userId: user.id });
    // A play the DASH route recorded before it sent a channel name, and one
    // for a channel the cache has never seen.
    await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      videoTitle: "Never Gonna Give You Up",
    });
    await caller.history.upsertEvent({
      videoId: "aaaaaaaaaaa",
      channelId: "UC2",
      videoTitle: "Unknown channel",
    });

    const rows = await caller.history.list({ page: 1, pageSize: 20 });
    const byVideo = new Map(rows.map((r) => [r.videoId, r]));
    expect(byVideo.get("dQw4w9WgXcQ")?.channelName).toBe("Rick Astley");
    expect(byVideo.get("aaaaaaaaaaa")?.channelName).toBeUndefined();
    sqlite.close();
  });

  it("stores denormalized titles and matches them in search", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-search@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 42,
      completed: false,
      videoTitle: "Never Gonna Give You Up",
      channelName: "Rick Astley",
    });

    const byTitle = await caller.history.list({
      page: 1,
      pageSize: 20,
      q: "gonna give",
    });
    expect(byTitle).toHaveLength(1);
    expect(byTitle[0]?.videoTitle).toBe("Never Gonna Give You Up");
    expect(byTitle[0]?.channelName).toBe("Rick Astley");

    const byChannel = await caller.history.list({
      page: 1,
      pageSize: 20,
      q: "astley",
    });
    expect(byChannel).toHaveLength(1);

    const noMatch = await caller.history.list({
      page: 1,
      pageSize: 20,
      q: "unrelated query",
    });
    expect(noMatch).toHaveLength(0);
    sqlite.close();
  });

  it("keeps a single row per video and moves it up on re-watch", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-dedupe@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const first = await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 20,
      completed: false,
      videoDurationSeconds: 600,
    });
    // A second watch far later still folds into the same row (no duplicate).
    const second = await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 120,
      completed: false,
      videoDurationSeconds: 600,
    });
    expect(second).toEqual({ id: first.id, updated: true, dequeued: false });

    const activeRows = db
      .select()
      .from(watchHistory)
      .where(eq(watchHistory.userId, user.id))
      .all()
      .filter((r) => r.isDeleted === 0);
    expect(activeRows).toHaveLength(1);
    expect(activeRows[0]?.durationWatched).toBe(120);

    const listed = await caller.history.list({ page: 1, pageSize: 20 });
    expect(listed).toHaveLength(1);
    sqlite.close();
  });

  it("moves a video up only when it was opened or progressed, not on a repeated sync", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-nobump@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();
    const browser = appRouter.createCaller({ db, userId: user.id });
    const sync = appRouter.createCaller({
      db,
      userId: user.id,
      apiToken: { id: 1, userId: user.id, scopes: ["playback"] },
    });
    const event = {
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 300,
      positionSeconds: 300,
      completed: false,
      videoDurationSeconds: 600,
    };
    const { id } = await sync.history.upsertEvent(event);
    const old = now - 86_400;
    const age = () =>
      db
        .update(watchHistory)
        .set({ startedAt: old })
        .where(eq(watchHistory.id, id))
        .run();
    const startedAt = () =>
      db.select().from(watchHistory).where(eq(watchHistory.id, id)).get()
        ?.startedAt;

    // The same progress again (scheduled resync, paused-tab ping): stays put.
    age();
    await sync.history.upsertEvent(event);
    await browser.history.upsertEvent(event);
    expect(startedAt()).toBe(old);
    // A sync without any progress is not an "open" either.
    await sync.history.upsertEvent({
      ...event,
      durationWatched: 0,
      positionSeconds: undefined,
    });
    expect(startedAt()).toBe(old);

    // Opening the watch page (mount event) moves it up.
    await browser.history.upsertEvent({
      ...event,
      durationWatched: 0,
      positionSeconds: undefined,
    });
    expect(startedAt()).toBeGreaterThan(old);

    // A new position moves it up.
    age();
    await sync.history.upsertEvent({ ...event, positionSeconds: 320 });
    expect(startedAt()).toBeGreaterThan(old);

    // Finishing it moves it up; re-sending "completed" afterwards does not.
    age();
    await sync.history.upsertEvent({
      ...event,
      positionSeconds: 320,
      completed: true,
    });
    expect(startedAt()).toBeGreaterThan(old);
    age();
    await sync.history.upsertEvent({
      ...event,
      positionSeconds: 320,
      completed: true,
    });
    expect(startedAt()).toBe(old);
    sqlite.close();
  });

  it("hideWatched excludes completed videos and exposes progress fields", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-hide@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    await caller.history.upsertEvent({
      videoId: "partialVid0",
      channelId: "UC1",
      durationWatched: 100,
      completed: false,
      videoDurationSeconds: 600,
      videoTitle: "Half Watched",
      channelName: "Chan",
    });
    await caller.history.upsertEvent({
      videoId: "doneVideo00",
      channelId: "UC1",
      durationWatched: 590,
      completed: true,
      videoDurationSeconds: 600,
      videoTitle: "Finished",
      channelName: "Chan",
    });

    const all = await caller.history.list({ page: 1, pageSize: 20 });
    expect(all).toHaveLength(2);
    const partial = all.find((r) => r.videoId === "partialVid0");
    expect(partial?.videoDurationSeconds).toBe(600);
    expect(partial?.durationWatched).toBe(100);

    const unwatched = await caller.history.list({
      page: 1,
      pageSize: 20,
      hideWatched: true,
    });
    expect(unwatched).toHaveLength(1);
    expect(unwatched[0]?.videoId).toBe("partialVid0");
    sqlite.close();
  });

  it("stores videoDurationSeconds and max-merges it on the recent-watch path", async () => {
    const { db, sqlite } = createTestDb();
    const now = Math.floor(Date.now() / 1000);
    const user = db
      .insert(users)
      .values({
        email: "history-duration@example.com",
        passwordHash: "x",
        createdAt: now,
        updatedAt: now,
      })
      .returning({ id: users.id })
      .get();

    const caller = appRouter.createCaller({ db, userId: user.id });
    const first = await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 10,
      completed: false,
      videoDurationSeconds: 600,
    });
    // Same video within 30 min merges into the existing row; duration stays the max.
    const second = await caller.history.upsertEvent({
      videoId: "dQw4w9WgXcQ",
      channelId: "UC1",
      durationWatched: 30,
      completed: false,
      videoDurationSeconds: 0,
    });
    expect(second).toEqual({ id: first.id, updated: true, dequeued: false });

    const row = db
      .select()
      .from(watchHistory)
      .where(eq(watchHistory.id, first.id))
      .get();
    expect(row?.durationWatched).toBe(30);
    expect(row?.videoDurationSeconds).toBe(600);
    expect(row?.completed).toBe(0);
    sqlite.close();
  });
});
