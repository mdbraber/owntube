"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  SearchShortsRow,
  type SearchSort,
  SearchVideoGrid,
  splitShorts,
} from "@/components/search/search-result-rows";
import { trpc } from "@/trpc/react";

type SearchMoreResultsProps = {
  query: string;
  sort: SearchSort;
  /** YouTube's continuation after the server-rendered first page. */
  continuation: string;
  /** Videos already on the page, so a later page doesn't repeat them. */
  shownIds: string[];
};

/**
 * The rest of a search, a YouTube page at a time, as the end of the results
 * comes near. A sort applies within each page: YouTube's order across pages
 * is its own.
 */
export function SearchMoreResults({
  query,
  sort,
  continuation,
  shownIds,
}: SearchMoreResultsProps) {
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  // Nothing is asked of YouTube until the end of the first page comes near.
  const [started, setStarted] = useState(false);
  const results = trpc.search.videos.useInfiniteQuery(
    { q: query },
    {
      enabled: started,
      initialCursor: continuation,
      getNextPageParam: (last) => last.continuation ?? undefined,
      staleTime: 10 * 60_000,
      refetchOnWindowFocus: false,
      retry: (failureCount, error) =>
        error.data?.code !== "TOO_MANY_REQUESTS" && failureCount < 1,
    },
  );

  const pages = useMemo(() => {
    const seen = new Set(shownIds);
    return (results.data?.pages ?? []).map((page) =>
      splitShorts(
        page.videos.filter(
          (v) => !seen.has(v.videoId) && Boolean(seen.add(v.videoId)),
        ),
        sort,
      ),
    );
  }, [results.data?.pages, shownIds, sort]);

  const canLoadMore =
    !started ||
    (results.hasNextPage && !results.isFetching && !results.isError);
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
      {pages.map((page, i) => (
        // Pages only ever append, so their position is a stable key.
        // biome-ignore lint/suspicious/noArrayIndexKey: see above
        <div key={i} className="space-y-6">
          {page.videos.length > 0 ? (
            <SearchVideoGrid videos={page.videos} />
          ) : null}
          <SearchShortsRow shorts={page.shorts} />
        </div>
      ))}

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
      ) : results.isSuccess && !results.hasNextPage ? (
        <p className="text-center text-sm text-[hsl(var(--muted-foreground))]">
          No more results
        </p>
      ) : null}
    </>
  );
}
