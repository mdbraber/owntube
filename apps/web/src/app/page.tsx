import { HydrationBoundary } from "@tanstack/react-query";
import { createServerSideHelpers } from "@trpc/react-query/server";
import { redirect } from "next/navigation";
import superjson from "superjson";
import { HomeBlocksClient } from "@/components/home/home-blocks-client";
import {
  blockFeedFilter,
  blockFetchCount,
  DEFAULT_HOME_BLOCKS,
  type HomeBlock,
  homeBlockOption,
  isYtPlaylistBlock,
  playlistBlockPageSize,
} from "@/lib/home-blocks";
import { logger } from "@/lib/logger";
import { auth } from "@/server/auth";
import {
  getUserSettings,
  normalizeTrendingRegionStored,
} from "@/server/settings/profile";
import { createTRPCContext } from "@/server/trpc/context";
import { appRouter } from "@/server/trpc/root";

type Helpers = ReturnType<typeof createServerSideHelpers<typeof appRouter>>;

/**
 * How long the page waits for the blocks' first pages. Most are quick reads,
 * but some can reach the gateway or YouTube (subscriptions on a cold cache,
 * playlist and saved video details), and one slow block held up the whole
 * page. Blocks not ready by then are left to the client, which shows their
 * skeleton and fetches them; the server work already under way isn't lost
 * (the subscriptions page memo and the gateway's caches serve that fetch).
 */
const PREFETCH_BUDGET_MS = 500;

/**
 * Prefetch a block's first page with the *exact* input its client query uses
 * (shared derivation helpers keep the keys in sync), so react-query hydrates it
 * and the block paints without a skeleton. Unknown types fall through — the
 * client just fetches them as before (no regression).
 */
function prefetchBlock(
  helpers: Helpers,
  block: HomeBlock,
  region: string,
): Promise<unknown> {
  switch (block.type) {
    case "subscriptions":
    case "favorites":
    case "tag": {
      return helpers.subscriptions.mergedFeedInfinite.prefetchInfinite({
        limit: Math.min(48, Math.max(8, blockFetchCount(block) * 2)),
        ...blockFeedFilter(block),
        hideShorts: homeBlockOption(block, "hideShorts"),
        hideIgnored: homeBlockOption(block, "hideIgnored"),
      });
    }
    case "queue":
      return helpers.queue.listDetailed.prefetch();
    case "history":
      return helpers.history.list.prefetch({
        page: 1,
        pageSize: Math.min(24, blockFetchCount(block)),
        hideWatched: homeBlockOption(block, "hideCompleted"),
      });
    case "recommended":
      return helpers.feed.home.prefetchInfinite({
        region,
        pageSize: Math.min(48, Math.max(12, blockFetchCount(block))),
      });
    case "explore":
      return helpers.live.list.prefetch({ limit: 60 });
    case "saved":
      return helpers.interactions.listSaved.prefetch();
    case "playlist":
      // A YouTube playlist block is left to the client.
      if (isYtPlaylistBlock(block) || !block.playlistId) {
        return Promise.resolve();
      }
      return Promise.all([
        helpers.playlists.itemsDetailed.prefetchInfinite(
          { playlistId: block.playlistId, limit: playlistBlockPageSize(block) },
          { initialCursor: 0 },
        ),
        // The block's heading names the playlist.
        helpers.playlists.list.prefetch(),
      ]);
    default:
      return Promise.resolve();
  }
}

export default async function HomePage() {
  const session = await auth();
  // The modular home is built from personal library sections — signed-out
  // visitors land on the recommendation feed instead.
  if (!session?.user?.id) {
    redirect("/recommended");
  }

  // cache-only: the SSR prefetch must never block on the reco engine/upstream;
  // a cold home-feed miss just falls back to the client fetch.
  const ctx = { ...(await createTRPCContext()), prefetchCacheOnly: true };
  const helpers = createServerSideHelpers({
    router: appRouter,
    ctx,
    transformer: superjson,
  });

  // Resolve the block config + region server-side so the first client render
  // (and the queries it fires) match the prefetched/hydrated data.
  const settings =
    ctx.userId != null ? getUserSettings(ctx.db, ctx.userId) : null;
  const blocks: HomeBlock[] = settings?.homeBlocks ?? DEFAULT_HOME_BLOCKS;
  const region = normalizeTrendingRegionStored(
    settings?.trendingRegion ?? "US",
  );

  const started = performance.now();
  let pending = 0;
  const prefetches = [
    helpers.settings.get.prefetch(),
    ...blocks.map((b) => prefetchBlock(helpers, b, region)),
  ].map((p) => {
    pending++;
    return p.finally(() => {
      pending--;
    });
  });
  let budget: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([
    Promise.allSettled(prefetches),
    new Promise((resolve) => {
      budget = setTimeout(resolve, PREFETCH_BUDGET_MS);
    }),
  ]);
  clearTimeout(budget);
  const ms = Math.round(performance.now() - started);
  if (pending > 0 || ms >= 300) {
    logger.info("home.ssr_prefetch", { ms, blocks: blocks.length, pending });
  }

  return (
    <main className="ot-page">
      <HydrationBoundary state={helpers.dehydrate()}>
        <HomeBlocksClient initialBlocks={blocks} />
      </HydrationBoundary>
    </main>
  );
}
