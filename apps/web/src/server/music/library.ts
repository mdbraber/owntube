import { musicItemSchema } from "@owntube/contracts/model";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { z } from "zod";
import type { AppDb } from "@/server/db/client";
import { musicPlays, musicSaved } from "@/server/db/schema";
import type { WebMusicItem } from "@/server/music/catalog";

/**
 * The Music app's library: liked songs, saved albums, playlists and artists,
 * and what was played. Items are stored as YouTube Music listed them, so the
 * library needs no request to YouTube to show.
 */

export const LIBRARY_KINDS = ["song", "album", "playlist", "artist"] as const;
export type LibraryKind = (typeof LIBRARY_KINDS)[number];

/** A WebMusicItem as the client sends it back (validated, sizes capped). */
export const webMusicItemSchema = musicItemSchema
  .omit({ thumbnails: true })
  .extend({
    title: z.string().max(500),
    subtitle: z.string().max(500).optional(),
    thumbnailUrl: z.string().max(2000).optional(),
  });

/** Songs and music videos are liked as songs. */
function libraryKind(item: Pick<WebMusicItem, "kind">): LibraryKind {
  return item.kind === "video" ? "song" : item.kind;
}

function parse(json: string): WebMusicItem | null {
  try {
    const parsed = webMusicItemSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function listSaved(
  db: AppDb,
  userId: number,
  kind: LibraryKind,
  limit = 500,
): WebMusicItem[] {
  return db
    .select({ itemJson: musicSaved.itemJson })
    .from(musicSaved)
    .where(and(eq(musicSaved.userId, userId), eq(musicSaved.kind, kind)))
    .orderBy(desc(musicSaved.savedAt))
    .limit(limit)
    .all()
    .flatMap((r) => parse(r.itemJson) ?? []);
}

/** Which of these items are in the library, as `kind:id` keys. */
export function savedKeys(
  db: AppDb,
  userId: number,
  items: ReadonlyArray<Pick<WebMusicItem, "kind" | "id">>,
): string[] {
  if (items.length === 0) return [];
  const ids = [...new Set(items.map((i) => i.id))];
  return db
    .select({ kind: musicSaved.kind, itemId: musicSaved.itemId })
    .from(musicSaved)
    .where(and(eq(musicSaved.userId, userId), inArray(musicSaved.itemId, ids)))
    .all()
    .map((r) => `${r.kind}:${r.itemId}`);
}

export function saveItem(db: AppDb, userId: number, item: WebMusicItem): void {
  const kind = libraryKind(item);
  const values = {
    itemJson: JSON.stringify(item),
    savedAt: Date.now(),
  };
  db.insert(musicSaved)
    .values({ userId, kind, itemId: item.id, ...values })
    .onConflictDoUpdate({
      target: [musicSaved.userId, musicSaved.kind, musicSaved.itemId],
      set: values,
    })
    .run();
}

export function removeItem(
  db: AppDb,
  userId: number,
  item: Pick<WebMusicItem, "kind" | "id">,
): void {
  db.delete(musicSaved)
    .where(
      and(
        eq(musicSaved.userId, userId),
        eq(musicSaved.kind, libraryKind(item)),
        eq(musicSaved.itemId, item.id),
      ),
    )
    .run();
}

/** How many plays a library keeps. */
const PLAYS_KEPT = 2000;

export function recordPlay(
  db: AppDb,
  userId: number,
  item: WebMusicItem,
  now = Date.now(),
): void {
  db.insert(musicPlays)
    .values({
      userId,
      videoId: item.id,
      itemJson: JSON.stringify(item),
      playedAt: now,
    })
    .run();
  // Keep the newest PLAYS_KEPT.
  const cutoff = db
    .select({ playedAt: musicPlays.playedAt })
    .from(musicPlays)
    .where(eq(musicPlays.userId, userId))
    .orderBy(desc(musicPlays.playedAt))
    .limit(1)
    .offset(PLAYS_KEPT)
    .all()[0];
  if (cutoff)
    db.delete(musicPlays)
      .where(
        and(
          eq(musicPlays.userId, userId),
          lt(musicPlays.playedAt, cutoff.playedAt + 1),
        ),
      )
      .run();
}

/** Songs played, newest first, each once. */
export function recentPlays(
  db: AppDb,
  userId: number,
  limit = 50,
): WebMusicItem[] {
  const rows = db
    .select({
      itemJson: musicPlays.itemJson,
      last: sql<number>`max(${musicPlays.playedAt})`,
    })
    .from(musicPlays)
    .where(eq(musicPlays.userId, userId))
    .groupBy(musicPlays.videoId)
    .orderBy(desc(sql`max(${musicPlays.playedAt})`))
    .limit(limit)
    .all();
  return rows.flatMap((r) => parse(r.itemJson) ?? []);
}
