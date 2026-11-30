import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { watchHref } from "@/lib/yt-routes";
import { fetchVideoSummaries } from "@/server/catalog";
import { watchQueue } from "@/server/db/schema";
import { protectedProcedure, router } from "@/server/trpc/init";

function nowUnix(): number {
  return Math.floor(Date.now() / 1000);
}

const videoIdSchema = z.string().min(1).max(64);

/** Longest queue: a long playlist (the gateway reads up to 500 tracks). */
export const QUEUE_MAX = 500;
/** Queued videos whose details the queue page may fetch from YouTube. */
const LIVE_DETAILS = 50;

/**
 * Server-backed, per-user watch queue. Ordered by `position`; the client mirrors
 * it into localStorage["ot:watch-queue"] so the player's Up-next and the iOS
 * widget keep working from the same data.
 */
export const queueRouter = router({
  /** Lightweight list (used by the toggle button + localStorage sync). */
  list: protectedProcedure.query(({ ctx }) => {
    const items = ctx.db
      .select({
        videoId: watchQueue.videoId,
        title: watchQueue.title,
        channelId: watchQueue.channelId,
        position: watchQueue.position,
        addedAt: watchQueue.addedAt,
      })
      .from(watchQueue)
      .where(eq(watchQueue.userId, ctx.userId))
      .orderBy(asc(watchQueue.position))
      .all();
    return items.map((i) => ({ ...i, href: watchHref(i.videoId) }));
  }),

  /** Enriched list (title/channel/thumbnail) for the /queue page. */
  listDetailed: protectedProcedure.query(async ({ ctx }) => {
    const items = ctx.db
      .select({
        videoId: watchQueue.videoId,
        title: watchQueue.title,
        channelId: watchQueue.channelId,
        position: watchQueue.position,
      })
      .from(watchQueue)
      .where(eq(watchQueue.userId, ctx.userId))
      .orderBy(asc(watchQueue.position))
      .all();
    // A video YouTube no longer describes keeps what we stored. Only the head
    // of the queue may ask YouTube: an album or radio queues hundreds, and each
    // uncached video costs several requests. The rest come from the cache.
    const ids = items.map((i) => i.videoId);
    const [head, tail] = await Promise.all([
      fetchVideoSummaries(ids.slice(0, LIVE_DETAILS)).catch(() => new Map()),
      fetchVideoSummaries(ids.slice(LIVE_DETAILS), { cache: "only" }).catch(
        () => new Map(),
      ),
    ]);
    const byId = new Map([...tail, ...head]);
    return items.map((row) => {
      const v = byId.get(row.videoId);
      return {
        videoId: row.videoId,
        position: row.position,
        videoTitle: v?.title ?? row.title,
        thumbnailUrl: v?.thumbnailUrl as string | undefined,
        durationSeconds: v?.durationSeconds as number | undefined,
        channelId: row.channelId,
        channelName: v?.channelName ?? row.channelId,
        channelAvatarUrl: v?.channelAvatarUrl as string | undefined,
      };
    });
  }),

  add: protectedProcedure
    .input(
      z.object({
        videoId: videoIdSchema,
        title: z.string().min(1).max(300),
        channelId: z.string().max(128).optional(),
      }),
    )
    .mutation(({ ctx, input }) => {
      const rows = ctx.db
        .select({ position: watchQueue.position })
        .from(watchQueue)
        .where(eq(watchQueue.userId, ctx.userId))
        .all();
      // New videos go to the TOP of the queue (list is ordered by ascending
      // position), so the most recently added is played next.
      const minPos = rows.reduce(
        (m, r) => Math.min(m, r.position),
        Number.POSITIVE_INFINITY,
      );
      const nextPos = Number.isFinite(minPos) ? minPos - 1 : 0;
      ctx.db
        .insert(watchQueue)
        .values({
          userId: ctx.userId,
          videoId: input.videoId,
          title: input.title.trim().slice(0, 300),
          channelId: input.channelId ?? null,
          position: nextPos,
          addedAt: nowUnix(),
        })
        .onConflictDoNothing({
          target: [watchQueue.userId, watchQueue.videoId],
        })
        .run();
      return { ok: true as const };
    }),

  remove: protectedProcedure
    .input(z.object({ videoId: videoIdSchema }))
    .mutation(({ ctx, input }) => {
      ctx.db
        .delete(watchQueue)
        .where(
          and(
            eq(watchQueue.userId, ctx.userId),
            eq(watchQueue.videoId, input.videoId),
          ),
        )
        .run();
      return { ok: true as const };
    }),

  reorder: protectedProcedure
    .input(z.object({ videoIds: z.array(videoIdSchema).max(500) }))
    .mutation(({ ctx, input }) => {
      ctx.db.transaction((tx) => {
        input.videoIds.forEach((vid, idx) => {
          tx.update(watchQueue)
            .set({ position: idx })
            .where(
              and(
                eq(watchQueue.userId, ctx.userId),
                eq(watchQueue.videoId, vid),
              ),
            )
            .run();
        });
      });
      return { ok: true as const };
    }),

  /**
   * The queue becomes exactly these videos, in this order (playing an album,
   * a playlist or a radio: what follows the track that starts now).
   */
  replace: protectedProcedure
    .input(
      z.object({
        items: z
          .array(
            z.object({
              videoId: videoIdSchema,
              title: z.string().min(1).max(300),
              channelId: z.string().max(128).optional(),
            }),
          )
          .max(QUEUE_MAX),
      }),
    )
    .mutation(({ ctx, input }) => {
      const addedAt = nowUnix();
      const seen = new Set<string>();
      ctx.db.transaction((tx) => {
        tx.delete(watchQueue).where(eq(watchQueue.userId, ctx.userId)).run();
        input.items.forEach((item, position) => {
          if (seen.has(item.videoId)) return;
          seen.add(item.videoId);
          tx.insert(watchQueue)
            .values({
              userId: ctx.userId,
              videoId: item.videoId,
              title: item.title.trim().slice(0, 300),
              channelId: item.channelId ?? null,
              position,
              addedAt,
            })
            .run();
        });
      });
      return { ok: true as const };
    }),

  clear: protectedProcedure.mutation(({ ctx }) => {
    ctx.db.delete(watchQueue).where(eq(watchQueue.userId, ctx.userId)).run();
    return { ok: true as const };
  }),
});
