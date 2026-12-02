import { kidsAgeSchema } from "@owntube/contracts/model";
import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { KIDS_COUNTRY_CODES, KIDS_LANGUAGE_CODES } from "@/lib/kids-locale";
import { fetchVideoDetail } from "@/server/catalog";
import { UpstreamUnavailableError } from "@/server/errors/upstream-unavailable";
import {
  fetchKidsChannel,
  fetchKidsHome,
  fetchKidsRelated,
  fetchKidsSearch,
  type KidsView,
} from "@/server/kids/catalog";
import {
  getKidsSettings,
  isKidsVideo,
  PIN_PATTERN,
  pinLockedFor,
  updateKidsSettings,
  verifyKidsPin,
} from "@/server/kids/settings";
import type { TRPCContext } from "@/server/trpc/context";
import {
  protectedProcedure,
  publicProcedure,
  router,
} from "@/server/trpc/init";

async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof UpstreamUnavailableError)
      throw new TRPCError({ code: "BAD_GATEWAY", message: e.message });
    throw e;
  }
}

/** The account's age level and blocked channels; YouTube Kids' defaults when signed out. */
function viewOf(ctx: TRPCContext): KidsView {
  if (!ctx.userId) return { db: ctx.db, age: "younger", blocked: [] };
  const s = getKidsSettings(ctx.db, ctx.userId);
  return {
    db: ctx.db,
    age: s.age,
    blocked: s.blockedChannels.map((c) => c.channelId),
    ...(s.language ? { hl: s.language } : {}),
    ...(s.country ? { gl: s.country } : {}),
  };
}

const channelId = z.string().regex(/^UC[A-Za-z0-9_-]{22}$/);
const videoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);
/** The next page's token (`cursor`, for infinite queries). */
const cursor = z.string().max(16_384).nullish();
/** `kids.status`'s audience: only part of the client's query key. */
const audience = z.string().max(40).optional();
const pin = z.string().regex(PIN_PATTERN);

/** YouTube Kids, for the Kids pages. These answer in Kids mode. */
export const kidsRouter = router({
  /** Whether this session is locked, and what the Kids pages may offer. */
  status: publicProcedure.query(({ ctx }) => {
    const s = ctx.userId ? getKidsSettings(ctx.db, ctx.userId) : null;
    return {
      signedIn: Boolean(ctx.userId),
      locked: ctx.kids === true,
      hasPin: s?.hasPin ?? false,
      searchEnabled: s?.searchEnabled ?? true,
      age: s?.age ?? "younger",
      /**
       * Whom YouTube Kids picks for (age, language, country). The lists below
       * take it into their query key, so changing it loads them again.
       */
      audience: `${s?.age ?? "younger"}:${s?.language ?? ""}:${s?.country ?? ""}`,
    };
  }),
  home: publicProcedure
    .input(
      z
        .object({
          category: z
            .string()
            .regex(/^[A-Za-z0-9_=-]{1,100}$/)
            .optional(),
          audience,
        })
        .optional(),
    )
    .query(({ ctx, input }) =>
      guarded(() => fetchKidsHome(viewOf(ctx), input?.category)),
    ),
  search: publicProcedure
    .input(z.object({ q: z.string().trim().min(1).max(200), cursor, audience }))
    .query(({ ctx, input }) => {
      if (
        ctx.kids &&
        ctx.userId &&
        !getKidsSettings(ctx.db, ctx.userId).searchEnabled
      )
        throw new TRPCError({
          code: "FORBIDDEN",
          message: "Search is off in Kids mode.",
        });
      return guarded(() =>
        fetchKidsSearch(viewOf(ctx), input.q, input.cursor ?? undefined),
      );
    }),
  channel: publicProcedure
    .input(z.object({ channelId, cursor, audience }))
    .query(({ ctx, input }) => {
      const view = viewOf(ctx);
      if (view.blocked.includes(input.channelId))
        throw new TRPCError({ code: "NOT_FOUND", message: "Blocked." });
      return guarded(() =>
        fetchKidsChannel(view, input.channelId, input.cursor ?? undefined),
      );
    }),
  related: publicProcedure
    .input(z.object({ videoId, audience }))
    .query(({ ctx, input }) =>
      guarded(() => fetchKidsRelated(viewOf(ctx), input.videoId)),
    ),
  /**
   * A video's page, for the Kids apps' players: only a video YouTube Kids
   * listed, and none from a blocked channel (the web's Kids player checks the
   * same on its own page).
   */
  video: publicProcedure
    .input(z.object({ videoId }))
    .query(async ({ ctx, input }) => {
      if (!isKidsVideo(ctx.db, input.videoId))
        throw new TRPCError({ code: "NOT_FOUND", message: "Not in Kids." });
      const detail = await guarded(() =>
        fetchVideoDetail({ videoId: input.videoId }),
      );
      if (detail.channelId && viewOf(ctx).blocked.includes(detail.channelId))
        throw new TRPCError({ code: "NOT_FOUND", message: "Not in Kids." });
      return detail;
    }),
  /** The parent's PIN, for a Kids app's parent corner (sign out, server). */
  verifyPin: protectedProcedure
    .input(z.object({ pin }))
    .mutation(async ({ ctx, input }) => {
      if (!(await verifyKidsPin(ctx.db, ctx.userId, input.pin)))
        throw new TRPCError({
          code: "FORBIDDEN",
          message: pinMessage(ctx.userId),
        });
      return { ok: true };
    }),
  /** A parent blocks a channel from inside Kids mode, with the PIN. */
  blockChannel: protectedProcedure
    .input(z.object({ channelId, name: z.string().max(200), pin }))
    .mutation(async ({ ctx, input }) => {
      if (!(await verifyKidsPin(ctx.db, ctx.userId, input.pin)))
        throw new TRPCError({
          code: "FORBIDDEN",
          message: pinMessage(ctx.userId),
        });
      const s = getKidsSettings(ctx.db, ctx.userId);
      await updateKidsSettings(ctx.db, ctx.userId, {
        blockedChannels: [
          ...s.blockedChannels,
          { channelId: input.channelId, name: input.name },
        ],
      });
      return { ok: true };
    }),
});

export function pinMessage(userId: number): string {
  const wait = pinLockedFor(userId);
  return wait > 0
    ? `Too many tries. Try again in ${Math.ceil(wait / 60_000)} min.`
    : "Wrong PIN.";
}

/**
 * The parent's side: settings for Kids mode. Not under `kids.`, so a session
 * locked in Kids mode can't reach it.
 */
export const kidsParentRouter = router({
  get: protectedProcedure.query(({ ctx }) =>
    getKidsSettings(ctx.db, ctx.userId),
  ),
  update: protectedProcedure
    .input(
      z.object({
        age: kidsAgeSchema.optional(),
        /** null: automatic. */
        language: z.enum(KIDS_LANGUAGE_CODES).nullable().optional(),
        country: z.enum(KIDS_COUNTRY_CODES).nullable().optional(),
        searchEnabled: z.boolean().optional(),
        blockedChannels: z
          .array(z.object({ channelId, name: z.string().max(200) }))
          .max(500)
          .optional(),
        pin: pin.optional(),
      }),
    )
    .mutation(({ ctx, input }) =>
      updateKidsSettings(ctx.db, ctx.userId, input),
    ),
});
