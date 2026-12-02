import {
  and,
  eq,
  inArray,
  isNull,
  lt,
  or,
  type SQL,
  type SQLWrapper,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import { fetchVideoSummaries } from "@/server/catalog";
import type { AppDb } from "@/server/db/client";
import { playlistItems, videoMemos, videoTitles } from "@/server/db/schema";

/** How a playlist's items are ordered; saved per playlist (playlists.sort_order). */
export const PLAYLIST_SORTS = [
  "manual",
  "added_desc",
  "added_asc",
  "title_asc",
  "title_desc",
] as const;
export type PlaylistSort = (typeof PLAYLIST_SORTS)[number];
export const playlistSortSchema = z.enum(PLAYLIST_SORTS);

export function asPlaylistSort(value: string | null | undefined): PlaylistSort {
  return (PLAYLIST_SORTS as readonly string[]).includes(value ?? "")
    ? (value as PlaylistSort)
    : "manual";
}

/** A video without a title is asked for again after this long (seconds). */
const UNTITLED_RECHECK = 24 * 60 * 60;

type Key = (number | string)[];

/**
 * Per sort: the key every row is ordered by (ties end on the item id, so the
 * order is total), its direction, and so the keyset cursor. Untitled videos
 * come last in both A–Z and Z–A.
 */
const titleKey = sql<string>`lower(coalesce(${videoTitles.title}, ''))`;
const untitled = sql<number>`(${videoTitles.title} is null)`;
const titled = sql<number>`(${videoTitles.title} is not null)`;
const SORT_KEYS: Record<PlaylistSort, { cols: SQL[]; desc: boolean }> = {
  manual: {
    cols: [
      sql`${playlistItems.position}`,
      sql`${playlistItems.addedAt}`,
      sql`${playlistItems.id}`,
    ],
    desc: false,
  },
  added_desc: {
    cols: [sql`${playlistItems.addedAt}`, sql`${playlistItems.id}`],
    desc: true,
  },
  added_asc: {
    cols: [sql`${playlistItems.addedAt}`, sql`${playlistItems.id}`],
    desc: false,
  },
  title_asc: {
    cols: [untitled, titleKey, sql`${playlistItems.id}`],
    desc: false,
  },
  title_desc: {
    cols: [titled, titleKey, sql`${playlistItems.id}`],
    desc: true,
  },
};

const cursorSchema = z.object({
  s: playlistSortSchema,
  k: z.array(z.union([z.number(), z.string()])).min(2),
});

/** An opaque cursor: the sort it belongs to and the last row's key. */
export function encodeCursor(sort: PlaylistSort, key: Key): string {
  return Buffer.from(JSON.stringify({ s: sort, k: key })).toString("base64url");
}

/** The key to continue after; null when the cursor is bad or for another sort. */
export function decodeCursor(cursor: string, sort: PlaylistSort): Key | null {
  try {
    const parsed = cursorSchema.safeParse(
      JSON.parse(Buffer.from(cursor, "base64url").toString("utf8")),
    );
    if (!parsed.success || parsed.data.s !== sort) return null;
    if (parsed.data.k.length !== SORT_KEYS[sort].cols.length) return null;
    return parsed.data.k;
  } catch {
    return null;
  }
}

/** `%text%` for LIKE, with LIKE's own wildcards taken literally. */
function likePattern(q: string): string {
  return `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}

/**
 * Items matching `q` (case-insensitive) in the video title or in one of the
 * user's memos on the video: its text, author or source label (a Slack
 * channel such as `#muziek`).
 */
function filterCondition(userId: number, q: string): SQL {
  const p = likePattern(q);
  const like = (col: SQLWrapper) => sql`${col} like ${p} escape '\\'`;
  return sql`(${like(videoTitles.title)} or exists (
    select 1 from ${videoMemos}
    where ${videoMemos.userId} = ${userId}
      and ${videoMemos.videoId} = ${playlistItems.videoId}
      and (${like(videoMemos.text)}
        or ${like(videoMemos.sourceAuthor)}
        or ${like(videoMemos.sourceLabel)}
        or ${like(videoMemos.videoTitle)})
  ))`;
}

export type ItemsQuery = {
  playlistId: number;
  userId: number;
  sort: PlaylistSort;
  q?: string;
  limit?: number;
  /** Keyset cursor from a previous page (itemsPage). */
  after?: Key | null;
  /** Offset (itemsDetailed's older paging). */
  offset?: number;
};

/** One page of a playlist's item rows, sorted and filtered in SQL. */
export function selectItems(db: AppDb, query: ItemsQuery) {
  const { cols, desc } = SORT_KEYS[query.sort];
  const q = query.q?.trim();
  const where = [eq(playlistItems.playlistId, query.playlistId)];
  if (q) where.push(filterCondition(query.userId, q));
  const base = and(...where);
  const keyset = query.after
    ? sql`(${sql.join(cols, sql`, `)}) ${desc ? sql`<` : sql`>`} (${sql.join(
        query.after.map((v) => sql`${v}`),
        sql`, `,
      )})`
    : undefined;
  const select = db
    .select({
      videoId: playlistItems.videoId,
      channelId: playlistItems.channelId,
      key: sql<string>`json_array(${sql.join(cols, sql`, `)})`,
    })
    .from(playlistItems)
    .leftJoin(videoTitles, eq(videoTitles.videoId, playlistItems.videoId))
    .where(keyset ? and(base, keyset) : base)
    .orderBy(...cols.map((c) => (desc ? sql`${c} desc` : sql`${c} asc`)));
  const limited =
    query.limit !== undefined
      ? select.limit(query.limit).offset(query.offset ?? 0)
      : select;
  const rows = limited.all().map((r) => ({
    videoId: r.videoId,
    channelId: r.channelId,
    key: JSON.parse(r.key) as Key,
  }));
  const total = () =>
    Number(
      db
        .select({ n: sql<number>`count(*)` })
        .from(playlistItems)
        .leftJoin(videoTitles, eq(videoTitles.videoId, playlistItems.videoId))
        .where(base)
        .all()[0]?.n ?? 0,
    );
  return { rows, total };
}

/** Keep the titles a summary lookup returned; ids it left out are marked untitled. */
export function storeTitles(
  db: AppDb,
  videoIds: readonly string[],
  found: Map<string, { title?: unknown; channelName?: unknown }>,
  now: number = Math.floor(Date.now() / 1000),
): void {
  if (videoIds.length === 0) return;
  db.transaction((tx) => {
    for (const videoId of new Set(videoIds)) {
      const v = found.get(videoId);
      const title = typeof v?.title === "string" && v.title ? v.title : null;
      const channelName =
        typeof v?.channelName === "string" && v.channelName
          ? v.channelName
          : null;
      tx.insert(videoTitles)
        .values({ videoId, title, channelName, checkedAt: now })
        .onConflictDoUpdate({
          target: videoTitles.videoId,
          // A failed lookup never wipes a title already known.
          set: {
            title: sql`coalesce(excluded.title, ${videoTitles.title})`,
            channelName: sql`coalesce(excluded.channel_name, ${videoTitles.channelName})`,
            checkedAt: now,
          },
        })
        .run();
    }
  });
}

const filling = new Map<number, Promise<void>>();

/**
 * Before a playlist is sorted by title or searched: look up the titles of
 * items that have none stored yet (once; the gateway serves rows it has on
 * hand without asking YouTube). Concurrent calls for one playlist share the
 * work. A gateway failure leaves the titles as they are.
 */
export function ensureTitles(
  db: AppDb,
  playlistId: number,
  now: number = Math.floor(Date.now() / 1000),
): Promise<void> {
  const running = filling.get(playlistId);
  if (running) return running;
  const work = (async () => {
    const missing = db
      .select({ videoId: playlistItems.videoId })
      .from(playlistItems)
      .leftJoin(videoTitles, eq(videoTitles.videoId, playlistItems.videoId))
      .where(
        and(
          eq(playlistItems.playlistId, playlistId),
          or(
            isNull(videoTitles.videoId),
            and(
              isNull(videoTitles.title),
              lt(videoTitles.checkedAt, now - UNTITLED_RECHECK),
            ),
          ),
        ),
      )
      .all()
      .map((r) => r.videoId);
    if (missing.length === 0) return;
    const found = await fetchVideoSummaries(missing).catch(() => null);
    if (found) storeTitles(db, missing, found, now);
  })().finally(() => filling.delete(playlistId));
  filling.set(playlistId, work);
  return work;
}

/** Stored titles for ids (fallback when the gateway gives none). */
export function storedTitles(
  db: AppDb,
  videoIds: readonly string[],
): Map<string, { title: string | null; channelName: string | null }> {
  if (videoIds.length === 0) return new Map();
  return new Map(
    db
      .select({
        videoId: videoTitles.videoId,
        title: videoTitles.title,
        channelName: videoTitles.channelName,
      })
      .from(videoTitles)
      .where(inArray(videoTitles.videoId, [...videoIds]))
      .all()
      .map((r) => [r.videoId, r]),
  );
}
