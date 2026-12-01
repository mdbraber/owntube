import { describe, expect, it } from "vitest";
import { users } from "@/server/db/schema";
import {
  listSaved,
  recentPlays,
  recordPlay,
  removeItem,
  savedKeys,
  saveItem,
} from "@/server/music/library";
import { createTestDb } from "@/test/db";

function setup() {
  const { db, sqlite } = createTestDb();
  const id = db
    .insert(users)
    .values({
      email: "m@example.test",
      passwordHash: "x",
      createdAt: 1,
      updatedAt: 1,
    })
    .returning({ id: users.id })
    .get().id;
  return { db, sqlite, id };
}

const song = (id: string, title = `Song ${id}`) => ({
  kind: "song" as const,
  id,
  title,
  artists: [{ name: "Artist", channelId: "UCabcdefghijklmnopqrstuv" }],
});

describe("music library", () => {
  it("likes songs and videos as songs, saves albums, lists newest first", () => {
    const { db, sqlite, id } = setup();
    saveItem(db, id, song("aaaaaaaaaaa"));
    saveItem(db, id, { ...song("bbbbbbbbbbb"), kind: "video" });
    saveItem(db, id, {
      kind: "album",
      id: "MPREb_x1",
      title: "Album",
      artists: [],
    });
    expect(
      listSaved(db, id, "song")
        .map((s) => s.id)
        .sort(),
    ).toEqual(["aaaaaaaaaaa", "bbbbbbbbbbb"]);
    expect(listSaved(db, id, "album").map((s) => s.title)).toEqual(["Album"]);
    expect(
      savedKeys(db, id, [
        { kind: "song", id: "aaaaaaaaaaa" },
        { kind: "album", id: "MPREb_x1" },
        { kind: "song", id: "ccccccccccc" },
      ]).sort(),
    ).toEqual(["album:MPREb_x1", "song:aaaaaaaaaaa"]);
    removeItem(db, id, { kind: "video", id: "bbbbbbbbbbb" });
    expect(listSaved(db, id, "song").map((s) => s.id)).toEqual(["aaaaaaaaaaa"]);
    sqlite.close();
  });

  it("lists each played song once, most recent first", () => {
    const { db, sqlite, id } = setup();
    recordPlay(db, id, song("aaaaaaaaaaa"), 1000);
    recordPlay(db, id, song("bbbbbbbbbbb"), 2000);
    recordPlay(db, id, song("aaaaaaaaaaa", "Again"), 3000);
    const recent = recentPlays(db, id);
    expect(recent.map((s) => s.id)).toEqual(["aaaaaaaaaaa", "bbbbbbbbbbb"]);
    expect(recent[0]?.title).toBe("Again");
    sqlite.close();
  });
});
