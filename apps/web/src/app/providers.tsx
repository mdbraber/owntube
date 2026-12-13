"use client";

import {
  type DehydratedState,
  HydrationBoundary,
  QueryClient,
  QueryClientProvider,
} from "@tanstack/react-query";
import { httpBatchLink, splitLink } from "@trpc/client";
import { Suspense, useEffect, useState } from "react";
import superjson from "superjson";
import { PlayerProvider } from "@/components/player/player-context";
import { QueueSync } from "@/components/queue/queue-sync";
import { FaviconSync } from "@/components/settings/favicon-sync";
import { MiniPlayerSync } from "@/components/settings/mini-player-sync";
import { SponsorBlockSync } from "@/components/settings/sponsorblock-sync";
import { ThemeSync } from "@/components/settings/theme-sync";
import { InAppHistorySync } from "@/components/shell/in-app-history-sync";
import { ActionToastProvider } from "@/components/videos/action-toast";
import { DeArrowProvider } from "@/components/videos/dearrow-context";
import { IgnoredVideosProvider } from "@/components/videos/ignored-videos-context";
import { MemoCountsProvider } from "@/components/videos/memo-counts-context";
import { VideoMembershipProvider } from "@/components/videos/video-membership-context";
import { restoreQueryCache, startQueryCachePersist } from "@/lib/query-persist";
import { isTransientNetworkError } from "@/lib/query-retry";
import { trpc } from "@/trpc/react";

function getBaseUrl() {
  if (typeof window !== "undefined") {
    return "";
  }
  if (process.env.VERCEL_URL) {
    return `https://${process.env.VERCEL_URL}`;
  }
  return `http://localhost:${process.env.PORT ?? 3000}`;
}

export function Providers({
  children,
  dehydratedState,
}: {
  children: React.ReactNode;
  /** App-wide SSR-prefetched queries (settings, sidebar subs) to hydrate once. */
  dehydratedState?: DehydratedState;
}) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 60_000,
            // Retry transient connection drops: Safari 18+ fires a request
            // into a keep-alive connection the server already closed and
            // reports the failure without retrying it itself ("network
            // connection was lost") — the request never reached the wire, so
            // an immediate retry succeeds. Only network-level failures — a
            // tRPC error from the server carries an httpStatus and shouldn't
            // be retried blindly.
            retry: (failureCount, error) =>
              isTransientNetworkError(error) && failureCount < 3,
          },
          mutations: {
            // Mutations don't retry by default, so a dropped connection surfaces
            // (e.g. the ~20s history.upsertEvent ping). Our mutations are
            // idempotent (upsert/set/conflict-safe), so retrying a lost
            // connection is safe and makes the error vanish.
            retry: (failureCount, error) =>
              isTransientNetworkError(error) && failureCount < 2,
            retryDelay: (attempt) => Math.min(500 * 2 ** attempt, 3000),
          },
        },
      }),
  );
  // Restore the last IndexedDB snapshot, then persist future cache changes.
  // Persisting starts only after restore so we don't overwrite the snapshot
  // with an empty cache before reading it.
  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | undefined;
    void restoreQueryCache(queryClient).finally(() => {
      if (cancelled) return;
      stop = startQueryCachePersist(queryClient);
    });
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [queryClient]);

  const [trpcClient] = useState(() =>
    trpc.createClient({
      links: [
        // Mutations get their own link with `keepalive: true`: it tells the
        // browser to let the request outlive the page context that started
        // it, which is exactly the race that produces Safari's "network
        // connection was lost" — most of our mutation pings (history's ~20s
        // tick, visibilitychange/pagehide flushes) fire right as the tab
        // backgrounds and iOS/macOS Safari tears down its connections. Body
        // sizes here are tiny JSON payloads, well under the keepalive 64KB
        // cap, so this is safe to apply to every mutation.
        splitLink({
          condition: (op) => op.type === "mutation",
          true: httpBatchLink({
            url: `${getBaseUrl()}/api/trpc`,
            transformer: superjson,
            fetch: (url, options) =>
              fetch(url, { ...options, keepalive: true }),
          }),
          false: httpBatchLink({
            url: `${getBaseUrl()}/api/trpc`,
            transformer: superjson,
            // Defense-in-depth against any future per-item query fan-out (a
            // page firing one query per row instead of one bulk query):
            // splits an oversized batch into multiple GET requests instead of
            // building a single URL long enough to hit server/proxy length
            // limits (414/431). Must stay above the largest *single* query URL,
            // or tRPC rejects it outright ("Input is too big for a single
            // dispatch"): shorts.feed with 200 `excludeVideoIds` plus a
            // continuation is ~4.5KB. 6000 still sits under nginx's 8KB
            // request-line buffer and Node's 16KB header limit.
            maxURLLength: 6000,
          }),
        }),
      ],
    }),
  );

  return (
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <HydrationBoundary state={dehydratedState}>
          <ThemeSync />
          <FaviconSync />
          <MiniPlayerSync />
          <SponsorBlockSync />
          <QueueSync />
          <Suspense fallback={null}>
            <InAppHistorySync />
          </Suspense>
          <ActionToastProvider>
            <IgnoredVideosProvider>
              <VideoMembershipProvider>
                <MemoCountsProvider>
                  <DeArrowProvider>
                    <PlayerProvider>{children}</PlayerProvider>
                  </DeArrowProvider>
                </MemoCountsProvider>
              </VideoMembershipProvider>
            </IgnoredVideosProvider>
          </ActionToastProvider>
        </HydrationBoundary>
      </QueryClientProvider>
    </trpc.Provider>
  );
}
