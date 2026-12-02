import { and, asc, eq, sql } from "drizzle-orm";
import type { AppDb } from "@/server/db/client";
import { playlistItems, playlists } from "@/server/db/schema";

export function isOwnedPlaylist(
  db: AppDb,
  userId: number,
  playlistId: number,
): boolean {
  return (
    db
      .select({ id: playlists.id })
      .from(playlists)
      .where(and(eq(playlists.id, playlistId), eq(playlists.userId, userId)))
      .limit(1)
      .all()[0] !== undefined
  );
}

/**
 * Add a video to the front of one of the user's playlists (the manual order:
 * a new Slack share shows first, not after hundreds of older items). A video
 * already in the playlist stays where it is (the insert is ignored). False
 * when the playlist isn't the user's. Positions may go below 0; a reorder
 * renumbers them 0…n-1.
 */
export function addVideoToPlaylist(
  db: AppDb,
  userId: number,
  item: { playlistId: number; videoId: string; channelId?: string | null },
  now: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!isOwnedPlaylist(db, userId, item.playlistId)) return false;
  const minPos = db
    .select({
      n: sql<number>`coalesce(min(${playlistItems.position}), 1)`,
    })
    .from(playlistItems)
    .where(eq(playlistItems.playlistId, item.playlistId))
    .all()[0];
  db.insert(playlistItems)
    .values({
      playlistId: item.playlistId,
      videoId: item.videoId,
      channelId: item.channelId ?? null,
      addedAt: now,
      position: Number(minPos?.n ?? 1) - 1,
    })
    .onConflictDoNothing({
      target: [playlistItems.playlistId, playlistItems.videoId],
    })
    .run();
  db.update(playlists)
    .set({ updatedAt: now })
    .where(eq(playlists.id, item.playlistId))
    .run();
  return true;
}

/**
 * A video shared (again) at `at`: its added date in the playlist becomes the
 * latest share, so a re-shared video comes up under Recently added. Never
 * moves it back; its manual position stays.
 */
export function markShared(
  db: AppDb,
  item: { playlistId: number; videoId: string },
  at: number,
): void {
  db.update(playlistItems)
    .set({ addedAt: sql`max(${playlistItems.addedAt}, ${at})` })
    .where(
      and(
        eq(playlistItems.playlistId, item.playlistId),
        eq(playlistItems.videoId, item.videoId),
      ),
    )
    .run();
}

/**
 * The id of the user's playlist named `name` (trimmed, case-insensitive; the
 * oldest when several match), creating it when there is none.
 */
export function playlistIdByName(
  db: AppDb,
  userId: number,
  name: string,
  now: number = Math.floor(Date.now() / 1000),
): number {
  const wanted = name.trim();
  const found = db
    .select({ id: playlists.id })
    .from(playlists)
    .where(
      and(
        eq(playlists.userId, userId),
        sql`lower(trim(${playlists.name})) = lower(${wanted})`,
      ),
    )
    .orderBy(asc(playlists.id))
    .limit(1)
    .all()[0];
  if (found) return found.id;
  return db
    .insert(playlists)
    .values({ userId, name: wanted, createdAt: now, updatedAt: now })
    .returning({ id: playlists.id })
    .get().id;
}
