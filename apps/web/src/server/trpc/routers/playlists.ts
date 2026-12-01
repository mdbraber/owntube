import { randomBytes } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { CHANNEL_TAG_MAX_LEN, normalizeChannelTag } from "@/lib/channel-tag";
import { fetchVideoSummaries } from "@/server/catalog";
import type { AppDb } from "@/server/db/client";
import { playlistItems, playlists, playlistTags } from "@/server/db/schema";
import { addVideoToPlaylist } from "@/server/playlists/add-item";
import {
  protectedProcedure,
  publicProcedure,
  router,
} from "@/server/trpc/init";

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

const playlistInputSchema = z.object({
  name: z.string().min(1).max(120),
  description: z.string().max(2000).optional(),
});

const rawTagSchema = z
  .string()
  .min(1)
  .max(CHANNEL_TAG_MAX_LEN + 8);

function ownedPlaylist(db: AppDb, userId: number, playlistId: number) {
  return db
    .select({ id: playlists.id })
    .from(playlists)
    .where(and(eq(playlists.id, playlistId), eq(playlists.userId, userId)))
    .limit(1)
    .all()[0];
}

function playlistTagRows(db: AppDb, userId: number, playlistId: number) {
  return db
    .select({ tag: playlistTags.tag })
    .from(playlistTags)
    .where(
      and(
        eq(playlistTags.userId, userId),
        eq(playlistTags.playlistId, playlistId),
      ),
    )
    .orderBy(asc(playlistTags.tag))
    .all()
    .map((r) => r.tag);
}

/** A playlist's items with title/thumbnail/duration, in order (one batch call). */
/** A playlist's items with titles; with `page`, only that slice is looked up. */
async function detailedItems(
  db: AppDb,
  playlistId: number,
  page?: { limit: number; offset: number },
) {
  const ordered = db
    .select({
      videoId: playlistItems.videoId,
      channelId: playlistItems.channelId,
    })
    .from(playlistItems)
    .where(eq(playlistItems.playlistId, playlistId))
    .orderBy(
      asc(playlistItems.position),
      asc(playlistItems.addedAt),
      asc(playlistItems.id),
    );
  const rows = (
    page ? ordered.limit(page.limit).offset(page.offset) : ordered
  ).all();
  // A video YouTube no longer describes keeps its id.
  const byId = await fetchVideoSummaries(rows.map((r) => r.videoId)).catch(
    () => new Map(),
  );
  return rows.map((row) => {
    const v = byId.get(row.videoId);
    return {
      videoId: row.videoId,
      videoTitle: (v?.title as string | undefined) ?? row.videoId,
      thumbnailUrl: v?.thumbnailUrl as string | undefined,
      durationSeconds: v?.durationSeconds as number | undefined,
      channelId: row.channelId,
      channelName: (v?.channelName as string | undefined) ?? row.channelId,
      channelAvatarUrl: v?.channelAvatarUrl as string | undefined,
    };
  });
}

/** An unguessable link token (128 bits, URL-safe). */
function newShareToken(): string {
  return randomBytes(16).toString("base64url");
}

const shareTokenSchema = z
  .string()
  .min(16)
  .max(64)
  .regex(/^[A-Za-z0-9_-]+$/);

const MAX_PLAYLIST_IMPORT = 500;

export const playlistsRouter = router({
  list: protectedProcedure.query(({ ctx }) => {
    const lists = ctx.db
      .select({
        id: playlists.id,
        name: playlists.name,
        description: playlists.description,
        createdAt: playlists.createdAt,
        updatedAt: playlists.updatedAt,
      })
      .from(playlists)
      .where(eq(playlists.userId, ctx.userId))
      .orderBy(desc(playlists.updatedAt))
      .all();

    const ids = lists.map((l) => l.id);
    const counts = ids.length
      ? ctx.db
          .select({
            playlistId: playlistItems.playlistId,
          })
          .from(playlistItems)
          .where(inArray(playlistItems.playlistId, ids))
          .all()
      : [];

    const byPlaylist = new Map<number, number>();
    for (const row of counts) {
      byPlaylist.set(row.playlistId, (byPlaylist.get(row.playlistId) ?? 0) + 1);
    }

    // First four items per playlist for the overview collage, plus tags.
    const previewByPlaylist = new Map<number, string[]>();
    if (ids.length) {
      const rows = ctx.db
        .select({
          playlistId: playlistItems.playlistId,
          videoId: playlistItems.videoId,
        })
        .from(playlistItems)
        .where(inArray(playlistItems.playlistId, ids))
        .orderBy(asc(playlistItems.position), asc(playlistItems.addedAt))
        .all();
      for (const row of rows) {
        const list = previewByPlaylist.get(row.playlistId) ?? [];
        if (list.length < 4) {
          list.push(row.videoId);
          previewByPlaylist.set(row.playlistId, list);
        }
      }
    }
    const tagsByPlaylist = new Map<number, string[]>();
    if (ids.length) {
      const rows = ctx.db
        .select({ playlistId: playlistTags.playlistId, tag: playlistTags.tag })
        .from(playlistTags)
        .where(
          and(
            eq(playlistTags.userId, ctx.userId),
            inArray(playlistTags.playlistId, ids),
          ),
        )
        .orderBy(asc(playlistTags.tag))
        .all();
      for (const row of rows) {
        const list = tagsByPlaylist.get(row.playlistId) ?? [];
        list.push(row.tag);
        tagsByPlaylist.set(row.playlistId, list);
      }
    }

    return lists.map((p) => ({
      ...p,
      itemCount: byPlaylist.get(p.id) ?? 0,
      previewVideoIds: previewByPlaylist.get(p.id) ?? [],
      tags: tagsByPlaylist.get(p.id) ?? [],
    }));
  }),

  /** One playlist with tags + count — the detail page header. */
  detail: protectedProcedure
    .input(z.object({ playlistId: z.number().int().positive() }))
    .query(({ ctx, input }) => {
      const row = ctx.db
        .select({
          id: playlists.id,
          name: playlists.name,
          description: playlists.description,
          shareToken: playlists.shareToken,
          createdAt: playlists.createdAt,
          updatedAt: playlists.updatedAt,
        })
        .from(playlists)
        .where(
          and(
            eq(playlists.id, input.playlistId),
            eq(playlists.userId, ctx.userId),
          ),
        )
        .limit(1)
        .all()[0];
      if (!row) return null;
      const count = ctx.db
        .select({ n: sql<number>`count(*)` })
        .from(playlistItems)
        .where(eq(playlistItems.playlistId, input.playlistId))
        .all()[0];
      return {
        ...row,
        itemCount: Number(count?.n ?? 0),
        tags: playlistTagRows(ctx.db, ctx.userId, input.playlistId),
      };
    }),

  /**
   * Lightweight membership map for status pills: every playlisted video the
   * user has, with its playlist name. Videos in multiple playlists appear once
   * per playlist (most recently added first) — the client keeps the first.
   */
  membership: protectedProcedure.query(({ ctx }) => {
    return ctx.db
      .select({
        videoId: playlistItems.videoId,
        playlistId: playlistItems.playlistId,
        playlistName: playlists.name,
      })
      .from(playlistItems)
      .innerJoin(playlists, eq(playlistItems.playlistId, playlists.id))
      .where(eq(playlists.userId, ctx.userId))
      .orderBy(desc(playlistItems.addedAt))
      .all();
  }),

  create: protectedProcedure
    .input(playlistInputSchema)
    .mutation(({ ctx, input }) => {
      const ts = nowUnix();
      const created = ctx.db
        .insert(playlists)
        .values({
          userId: ctx.userId,
          name: input.name.trim(),
          description: input.description?.trim() || null,
          createdAt: ts,
          updatedAt: ts,
        })
        .returning({ id: playlists.id })
        .get();
      return { id: created.id };
    }),

  rename: protectedProcedure
    .input(
      z.object({
        playlistId: z.number().int().positive(),
        name: z.string().min(1).max(120),
        description: z.string().max(2000).optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      ctx.db
        .update(playlists)
        .set({
          name: input.name.trim(),
          description: input.description?.trim() || null,
          updatedAt: nowUnix(),
        })
        .where(
          and(
            eq(playlists.id, input.playlistId),
            eq(playlists.userId, ctx.userId),
          ),
        )
        .run();
      return { ok: true };
    }),

  remove: protectedProcedure
    .input(z.object({ playlistId: z.number().int().positive() }))
    .mutation(({ ctx, input }) => {
      ctx.db
        .delete(playlists)
        .where(
          and(
            eq(playlists.id, input.playlistId),
            eq(playlists.userId, ctx.userId),
          ),
        )
        .run();
      return { ok: true };
    }),

  items: protectedProcedure
    .input(z.object({ playlistId: z.number().int().positive() }))
    .query(({ ctx, input }) => {
      const owner = ctx.db
        .select({ id: playlists.id })
        .from(playlists)
        .where(
          and(
            eq(playlists.id, input.playlistId),
            eq(playlists.userId, ctx.userId),
          ),
        )
        .limit(1)
        .all()[0];
      if (!owner) return { items: [] };
      const items = ctx.db
        .select({
          id: playlistItems.id,
          videoId: playlistItems.videoId,
          channelId: playlistItems.channelId,
          addedAt: playlistItems.addedAt,
        })
        .from(playlistItems)
        .where(eq(playlistItems.playlistId, input.playlistId))
        .orderBy(asc(playlistItems.position), asc(playlistItems.addedAt))
        .all();
      return { items };
    }),

  /**
   * Items with upstream title/thumbnail/duration — the detail page list. With
   * `limit`, one page of it from offset `cursor` (the detail page pages a long
   * playlist; without it every item, as the TV app and home blocks ask).
   */
  itemsDetailed: protectedProcedure
    .input(
      z.object({
        playlistId: z.number().int().positive(),
        limit: z.number().int().min(1).max(100).optional(),
        cursor: z.number().int().nonnegative().nullish(),
      }),
    )
    .query(async ({ ctx, input }) => {
      if (!ownedPlaylist(ctx.db, ctx.userId, input.playlistId)) return [];
      return detailedItems(
        ctx.db,
        input.playlistId,
        input.limit
          ? { limit: input.limit, offset: input.cursor ?? 0 }
          : undefined,
      );
    }),

  /**
   * Persist a drag reorder. The given videos take the places they hold now,
   * in the given order; the rest stay put. So a page that has loaded only part
   * of a long playlist can send just that part, and the full list works as
   * before. Positions are renumbered 0…n-1 on the way.
   */
  reorderItems: protectedProcedure
    .input(
      z.object({
        playlistId: z.number().int().positive(),
        videoIds: z.array(z.string().min(5).max(64)).max(1000),
      }),
    )
    .mutation(({ ctx, input }) => {
      if (!ownedPlaylist(ctx.db, ctx.userId, input.playlistId)) {
        return { ok: false as const };
      }
      ctx.db.transaction((tx) => {
        const current = tx
          .select({ videoId: playlistItems.videoId })
          .from(playlistItems)
          .where(eq(playlistItems.playlistId, input.playlistId))
          .orderBy(
            asc(playlistItems.position),
            asc(playlistItems.addedAt),
            asc(playlistItems.id),
          )
          .all()
          .map((r) => r.videoId);
        const present = new Set(current);
        const moved = [...new Set(input.videoIds)].filter((id) =>
          present.has(id),
        );
        const movedSet = new Set(moved);
        let k = 0;
        current.forEach((vid, idx) => {
          const next = movedSet.has(vid) ? (moved[k++] as string) : vid;
          tx.update(playlistItems)
            .set({ position: idx })
            .where(
              and(
                eq(playlistItems.playlistId, input.playlistId),
                eq(playlistItems.videoId, next),
              ),
            )
            .run();
        });
      });
      return { ok: true as const };
    }),

  /** Tags on one playlist (same idea + normalizer as channel tags). */
  tags: protectedProcedure
    .input(z.object({ playlistId: z.number().int().positive() }))
    .query(({ ctx, input }) => {
      return playlistTagRows(ctx.db, ctx.userId, input.playlistId);
    }),

  /** Every distinct playlist tag with usage counts (picker suggestions). */
  allTags: protectedProcedure.query(({ ctx }) => {
    const rows = ctx.db
      .select({
        tag: playlistTags.tag,
        count: sql<number>`count(distinct ${playlistTags.playlistId})`,
      })
      .from(playlistTags)
      .where(eq(playlistTags.userId, ctx.userId))
      .groupBy(playlistTags.tag)
      .orderBy(asc(playlistTags.tag))
      .all();
    return rows.map((r) => ({ tag: r.tag, count: Number(r.count) }));
  }),

  addTag: protectedProcedure
    .input(
      z.object({ playlistId: z.number().int().positive(), tag: rawTagSchema }),
    )
    .mutation(({ ctx, input }) => {
      const tag = normalizeChannelTag(input.tag);
      if (tag && ownedPlaylist(ctx.db, ctx.userId, input.playlistId)) {
        ctx.db
          .insert(playlistTags)
          .values({
            userId: ctx.userId,
            playlistId: input.playlistId,
            tag,
            createdAt: nowUnix(),
          })
          .onConflictDoNothing()
          .run();
      }
      return { tags: playlistTagRows(ctx.db, ctx.userId, input.playlistId) };
    }),

  removeTag: protectedProcedure
    .input(
      z.object({ playlistId: z.number().int().positive(), tag: rawTagSchema }),
    )
    .mutation(({ ctx, input }) => {
      const tag = normalizeChannelTag(input.tag);
      if (tag) {
        ctx.db
          .delete(playlistTags)
          .where(
            and(
              eq(playlistTags.userId, ctx.userId),
              eq(playlistTags.playlistId, input.playlistId),
              eq(playlistTags.tag, tag),
            ),
          )
          .run();
      }
      return { tags: playlistTagRows(ctx.db, ctx.userId, input.playlistId) };
    }),

  /**
   * Turn link sharing on (returns the token; an existing one is kept, so a
   * link handed out earlier keeps working) or off (the old link stops).
   */
  setSharing: protectedProcedure
    .input(
      z.object({
        playlistId: z.number().int().positive(),
        enabled: z.boolean(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const row = ctx.db
        .select({ id: playlists.id, shareToken: playlists.shareToken })
        .from(playlists)
        .where(
          and(
            eq(playlists.id, input.playlistId),
            eq(playlists.userId, ctx.userId),
          ),
        )
        .limit(1)
        .all()[0];
      if (!row) return { shareToken: null };
      const shareToken = input.enabled
        ? (row.shareToken ?? newShareToken())
        : null;
      if (shareToken !== row.shareToken) {
        ctx.db
          .update(playlists)
          .set({ shareToken })
          .where(eq(playlists.id, input.playlistId))
          .run();
      }
      return { shareToken };
    }),

  /**
   * A playlist shared by link, for anyone with the link (signed in or not):
   * name, description and videos only — never the owner or the tags.
   */
  shared: publicProcedure
    .input(z.object({ token: shareTokenSchema }))
    .query(async ({ ctx, input }) => {
      const row = ctx.db
        .select({
          id: playlists.id,
          name: playlists.name,
          description: playlists.description,
          updatedAt: playlists.updatedAt,
        })
        .from(playlists)
        .where(eq(playlists.shareToken, input.token))
        .limit(1)
        .all()[0];
      if (!row) return null;
      return {
        name: row.name,
        description: row.description,
        updatedAt: row.updatedAt,
        items: await detailedItems(ctx.db, row.id),
      };
    }),

  /**
   * A new playlist holding `videos` in this order: "Save to library" for the
   * queue and for a playlist someone shared. Optionally shared by link at once.
   */
  createFromVideos: protectedProcedure
    .input(
      playlistInputSchema.extend({
        videos: z
          .array(
            z.object({
              videoId: z.string().min(5).max(64),
              channelId: z.string().max(128).nullish(),
            }),
          )
          .min(1)
          .max(MAX_PLAYLIST_IMPORT),
        share: z.boolean().optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const ts = nowUnix();
      return ctx.db.transaction((tx) => {
        const created = tx
          .insert(playlists)
          .values({
            userId: ctx.userId,
            name: input.name.trim(),
            description: input.description?.trim() || null,
            shareToken: input.share ? newShareToken() : null,
            createdAt: ts,
            updatedAt: ts,
          })
          .returning({ id: playlists.id, shareToken: playlists.shareToken })
          .get();
        input.videos.forEach((v, position) => {
          tx.insert(playlistItems)
            .values({
              playlistId: created.id,
              videoId: v.videoId,
              channelId: v.channelId ?? null,
              addedAt: ts,
              position,
            })
            .onConflictDoNothing({
              target: [playlistItems.playlistId, playlistItems.videoId],
            })
            .run();
        });
        return { id: created.id, shareToken: created.shareToken };
      });
    }),

  addItem: protectedProcedure
    .input(
      z.object({
        playlistId: z.number().int().positive(),
        videoId: z.string().min(5).max(64),
        channelId: z.string().max(128).optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const ok = addVideoToPlaylist(ctx.db, ctx.userId, input, nowUnix());
      return ok ? { ok: true as const } : { ok: false as const };
    }),

  removeItem: protectedProcedure
    .input(
      z.object({
        playlistId: z.number().int().positive(),
        videoId: z.string().min(5).max(64),
      }),
    )
    .mutation(({ ctx, input }) => {
      const owner = ctx.db
        .select({ id: playlists.id })
        .from(playlists)
        .where(
          and(
            eq(playlists.id, input.playlistId),
            eq(playlists.userId, ctx.userId),
          ),
        )
        .limit(1)
        .all()[0];
      if (!owner) return { ok: false as const };

      ctx.db
        .delete(playlistItems)
        .where(
          and(
            eq(playlistItems.playlistId, input.playlistId),
            eq(playlistItems.videoId, input.videoId),
          ),
        )
        .run();

      ctx.db
        .update(playlists)
        .set({ updatedAt: nowUnix() })
        .where(eq(playlists.id, input.playlistId))
        .run();
      return { ok: true as const };
    }),
});
