"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import {
  SEARCH_GRID_CLASS,
  SearchShortsRowItem,
  type SearchSort,
  SearchVideoItem,
  SHORTS_ROW_AFTER,
  splitShorts,
} from "@/components/search/search-result-rows";
import type { UnifiedVideo } from "@/server/catalog/types";
import { trpc } from "@/trpc/react";

type SearchResultsGridProps = {
  query: string;
  sort: SearchSort;
  /** The first page, rendered on the server. */
  videos: UnifiedVideo[];
  /** YouTube's continuation after the first page, if there is more. */
  continuation: string | null;
};

type Page = { videos: UnifiedVideo[]; shorts: UnifiedVideo[] };

/**
 * Every result in one grid, so pages run on without gaps between them: the
 * first page, then the rest a YouTube page at a time as the end comes near.
 * Nothing more is asked of YouTube until then. A sort applies within each
 * page: YouTube's order across pages is its own.
 */
export function SearchResultsGrid({
  query,
  sort,
  videos,
  continuation,
}: SearchResultsGridProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [started, setStarted] = useState(false);
  const results = trpc.search.videos.useInfiniteQuery(
    { q: query },
    {
      enabled: started && continuation !== null,
      initialCursor: continuation,
      getNextPageParam: (last) => last.continuation ?? undefined,
      staleTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) =>
        error.data?.code !== "TOO_MANY_REQUESTS" && failureCount < 1,
    },
  );

  const pages = useMemo<Page[]>(() => {
    const seen = new Set<string>();
    const fresh = (list: UnifiedVideo[]) =>
      list.filter((v) => !seen.has(v.videoId) && Boolean(seen.add(v.videoId)));
    return [
      splitShorts(fresh(videos), sort),
      ...(results.data?.pages ?? []).map((p) =>
        splitShorts(fresh(p.videos), sort),
      ),
    ];
  }, [videos, results.data?.pages, sort]);

  const hasMore =
    continuation !== null && (!started || Boolean(results.hasNextPage));
  const canLoadMore = hasMore && !results.isFetching && !results.isError;
  const loadMore = () => {
    if (!started) setStarted(true);
    else if (canLoadMore) void results.fetchNextPage();
  };
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;

  // biome-ignore lint/correctness/useExhaustiveDependencies: re-observe after each page so a sentinel still in view keeps loading.
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !canLoadMore) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) loadMoreRef.current();
      },
      { root: null, rootMargin: "800px 0px", threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [canLoadMore, pages.length]);

  return (
    <>
      <ul className={SEARCH_GRID_CLASS}>
        {pages.map((page, i) => (
          // Pages only ever append, so their position is a stable key.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above
          <Fragment key={i}>
            {page.videos.slice(0, SHORTS_ROW_AFTER).map((v) => (
              <SearchVideoItem key={v.videoId} v={v} />
            ))}
            {page.shorts.length > 0 ? (
              <SearchShortsRowItem shorts={page.shorts} />
            ) : null}
            {page.videos.slice(SHORTS_ROW_AFTER).map((v) => (
              <SearchVideoItem key={v.videoId} v={v} />
            ))}
          </Fragment>
        ))}
      </ul>

      <div ref={sentinelRef} className="h-1 w-full" aria-hidden />

      {results.isFetching ? (
        <p className="text-center text-sm text-[hsl(var(--muted-foreground))]">
          Loading more…
        </p>
      ) : results.isError ? (
        <div className="flex flex-col items-center gap-2 text-sm text-[hsl(var(--muted-foreground))]">
          <p>Couldn&apos;t load more results.</p>
          <button
            type="button"
            onClick={() =>
              void (results.data ? results.fetchNextPage() : results.refetch())
            }
            className="rounded-md border border-[hsl(var(--border))] px-3 py-1.5 text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted))]"
          >
            Try again
          </button>
        </div>
      ) : started && !hasMore ? (
        <p className="text-center text-sm text-[hsl(var(--muted-foreground))]">
          No more results
        </p>
      ) : null}
    </>
  );
}
