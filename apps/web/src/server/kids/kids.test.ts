import { afterEach, describe, expect, it } from "vitest";
import { kidsRedirect } from "@/lib/kids-routes";
import { users } from "@/server/db/schema";
import { nextKidsLock } from "@/server/kids/lock";
import {
  getKidsSettings,
  isKidsVideo,
  recordKidsVideos,
  resetPinFailuresForTests,
  updateKidsSettings,
  verifyKidsPin,
} from "@/server/kids/settings";
import { allowedInKidsMode } from "@/server/trpc/init";
import { createTestDb } from "@/test/db";

function withUser() {
  const { db, sqlite } = createTestDb();
  const now = Date.now();
  const id = db
    .insert(users)
    .values({
      email: "parent@example.test",
      passwordHash: "x",
      createdAt: now,
      updatedAt: now,
    })
    .returning({ id: users.id })
    .get().id;
  return { db, sqlite, id };
}

afterEach(() => resetPinFailuresForTests());

describe("Kids mode lock", () => {
  it("can't be entered before a PIN exists", async () => {
    const { db, sqlite, id } = withUser();
    expect(await nextKidsLock(id, false, { kids: "enter" }, db)).toBe(false);
    await updateKidsSettings(db, id, { pin: "1234" });
    expect(await nextKidsLock(id, false, { kids: "enter" }, db)).toBe(true);
    sqlite.close();
  });

  it("leaves only with the right PIN, and stops trying after five misses", async () => {
    const { db, sqlite, id } = withUser();
    await updateKidsSettings(db, id, { pin: "1234" });
    expect(await nextKidsLock(id, true, { kids: "exit" }, db)).toBe(true);
    expect(
      await nextKidsLock(id, true, { kids: "exit", pin: "0000" }, db),
    ).toBe(true);
    expect(
      await nextKidsLock(id, true, { kids: "exit", pin: "1234" }, db),
    ).toBe(false);
    for (let i = 0; i < 5; i++) await verifyKidsPin(db, id, "0000");
    expect(await verifyKidsPin(db, id, "1234")).toBe(false);
    sqlite.close();
  });

  it("ignores any other update", async () => {
    const { db, sqlite, id } = withUser();
    expect(await nextKidsLock(id, true, { kids: false }, db)).toBe(true);
    expect(await nextKidsLock(id, true, undefined, db)).toBe(true);
    expect(await nextKidsLock(id, false, { name: "x" }, db)).toBe(false);
    sqlite.close();
  });
});

describe("Kids settings", () => {
  it("defaults, saves, and keeps one entry per blocked channel", async () => {
    const { db, sqlite, id } = withUser();
    expect(getKidsSettings(db, id)).toEqual({
      hasPin: false,
      age: "younger",
      language: null,
      country: null,
      searchEnabled: true,
      blockedChannels: [],
    });
    const c = { channelId: "UCabcdefghijklmnopqrstuv", name: "A" };
    const s = await updateKidsSettings(db, id, {
      age: "older",
      searchEnabled: false,
      blockedChannels: [c, c],
    });
    expect(s).toEqual({
      hasPin: false,
      age: "older",
      language: null,
      country: null,
      searchEnabled: false,
      blockedChannels: [c],
    });
    const local = await updateKidsSettings(db, id, {
      language: "nl",
      country: "NL",
    });
    expect([local.language, local.country, local.age]).toEqual([
      "nl",
      "NL",
      "older",
    ]);
    const auto = await updateKidsSettings(db, id, { language: null });
    expect([auto.language, auto.country]).toEqual([null, "NL"]);
    sqlite.close();
  });

  it("plays only videos YouTube Kids listed", () => {
    const { db, sqlite } = withUser();
    expect(isKidsVideo(db, "aaaaaaaaaaa")).toBe(false);
    recordKidsVideos(db, [{ videoId: "aaaaaaaaaaa", channelId: "UCx" }]);
    recordKidsVideos(db, [{ videoId: "aaaaaaaaaaa" }]);
    expect(isKidsVideo(db, "aaaaaaaaaaa")).toBe(true);
    sqlite.close();
  });
});

describe("Kids mode routing", () => {
  it("keeps a locked session on the Kids pages", () => {
    expect(kidsRedirect("/kids", "")).toBeNull();
    expect(kidsRedirect("/kids/watch", "?v=abc")).toBeNull();
    expect(kidsRedirect("/subscriptions", "")).toBe("/kids");
    expect(kidsRedirect("/kidsfoo", "")).toBe("/kids");
    expect(kidsRedirect("/watch", "?v=dQw4w9WgXcQ")).toBe(
      "/kids/watch?v=dQw4w9WgXcQ",
    );
    expect(kidsRedirect("/login", "")).toBeNull();
    expect(kidsRedirect("/kids.webmanifest", "")).toBeNull();
    expect(kidsRedirect("/sw.js", "")).toBeNull();
  });

  it("answers only Kids procedures", () => {
    expect(allowedInKidsMode("kids.home")).toBe(true);
    expect(allowedInKidsMode("kids.blockChannel")).toBe(true);
    expect(allowedInKidsMode("kidsParent.update")).toBe(false);
    expect(allowedInKidsMode("history.list")).toBe(false);
    expect(allowedInKidsMode("settings.update")).toBe(false);
    expect(allowedInKidsMode("settings.get")).toBe(true);
  });
});
