import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import { logger } from "@/lib/logger";
import { stripGoogleImageUrls } from "@/lib/youtube-image-via-instance";
import { apiTokenAllows } from "@/server/api-token";
import { UpstreamLiveUpcomingError } from "@/server/errors/upstream-live-upcoming";
import type { TRPCContext } from "@/server/trpc/context";

const t = initTRPC.context<TRPCContext>().create({
  transformer: superjson,
  errorFormatter({ shape, error }) {
    // An upcoming stream's start time, so a client (the TV) can say when it
    // begins rather than only that it can't play yet.
    const cause = error.cause;
    return cause instanceof UpstreamLiveUpcomingError
      ? {
          ...shape,
          data: {
            ...shape.data,
            premiereTimestamp: cause.premiereTimestamp ?? null,
          },
        }
      : shape;
  },
});

export const router = t.router;

/**
 * Browser responses carry no Google image URLs: they are moved onto the
 * instance (`stripGoogleImageUrls`), so a page's data and source name none and
 * nothing in the browser can load from Google by mistake. Native clients keep
 * upstream URLs: the TV resizes Google avatars itself, and installed TV apps
 * can't load relative paths.
 */
const browserSafeImages = t.middleware(async ({ ctx, next }) => {
  const result = await next();
  if (!result.ok || ctx.browser !== true) return result;
  return { ...result, data: stripGoogleImageUrls(result.data) };
});

/**
 * A session locked in Kids mode reaches the Kids procedures and nothing else
 * (no history, subscriptions, search or video pages of the rest of YouTube),
 * whatever the page in front of it asks for.
 */
const KIDS_MODE_PATHS = new Set([
  // Read by the app around every page (theme, signed-in state) and the player.
  "auth.me",
  "auth.session",
  "settings.get",
  "sponsorblock.segments",
]);
export function allowedInKidsMode(path: string): boolean {
  return path.startsWith("kids.") || KIDS_MODE_PATHS.has(path);
}
const kidsModeOnly = t.middleware(({ ctx, path, next }) => {
  if (ctx.kids && !allowedInKidsMode(path)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: "Not available in Kids mode.",
    });
  }
  return next();
});

/** Calls slower than this are logged, to find what keeps pages waiting. */
const SLOW_PROCEDURE_MS = 300;

/** Logs slow procedures (`trpc.slow`) with their path and time taken. */
const timed = t.middleware(async ({ path, type, next }) => {
  const started = performance.now();
  const result = await next();
  const ms = Math.round(performance.now() - started);
  if (ms >= SLOW_PROCEDURE_MS) {
    logger.info("trpc.slow", { path, type, ms, ok: result.ok });
  }
  return result;
});

export const publicProcedure = t.procedure
  .use(timed)
  .use(kidsModeOnly)
  .use(browserSafeImages);
export const protectedProcedure = publicProcedure.use(({ ctx, path, next }) => {
  if (!ctx.userId) {
    throw new TRPCError({
      code: "UNAUTHORIZED",
      message: "Authentication required.",
    });
  }
  if (ctx.apiToken && !apiTokenAllows(ctx.apiToken.scopes, path)) {
    throw new TRPCError({
      code: "FORBIDDEN",
      message: `This API token's scopes don't allow ${path}.`,
    });
  }
  return next({ ctx: { ...ctx, userId: ctx.userId } });
});
