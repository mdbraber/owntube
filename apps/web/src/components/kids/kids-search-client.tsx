"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { KidsMoreButton } from "@/components/kids/kids-more-button";
import { KidsShell } from "@/components/kids/kids-shell";
import {
  KidsItemsGrid,
  KidsMessage,
  KidsTilesSkeleton,
} from "@/components/kids/kids-tiles";
import { useKidsAudience } from "@/components/kids/use-kids-audience";
import { trpc } from "@/trpc/react";

/** Search, as YouTube Kids searches: only what it approved for children. */
export function KidsSearchClient({ q }: { q: string }) {
  const router = useRouter();
  const [text, setText] = useState(q);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const status = trpc.kids.status.useQuery(undefined, { staleTime: 60_000 });
  const searchOff = status.data?.searchEnabled === false;

  useEffect(() => setText(q), [q]);
  useEffect(() => {
    if (!q) inputRef.current?.focus();
  }, [q]);

  const audience = useKidsAudience();
  const results = trpc.kids.search.useInfiniteQuery(
    { q, audience },
    {
      enabled: q.length > 0 && !searchOff && audience !== undefined,
      getNextPageParam: (last) => last.continuation ?? undefined,
      staleTime: 10 * 60_000,
    },
  );
  const merged = useMemo(() => {
    const pages = results.data?.pages ?? [];
    const seen = new Set<string>();
    return {
      videos: pages
        .flatMap((p) => p.videos)
        .filter((v) => !seen.has(v.videoId) && Boolean(seen.add(v.videoId))),
      channels: pages[0]?.channels ?? [],
    };
  }, [results.data?.pages]);

  return (
    <KidsShell>
      {searchOff ? (
        <KidsMessage title="Search is off">
          A parent turned search off. Pick something on the home screen!
        </KidsMessage>
      ) : (
        <>
          <form
            className="mx-auto mb-8 flex max-w-2xl gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              const next = text.trim();
              if (next)
                router.push(`/kids/search?q=${encodeURIComponent(next)}`);
            }}
          >
            <input
              ref={inputRef}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Search"
              aria-label="Search"
              enterKeyHint="search"
              className="h-16 min-w-0 flex-1 rounded-full border-4 border-white bg-white px-6 font-extrabold text-slate-900 text-xl shadow-[0_5px_0_rgb(0_0_0/0.12)] outline-none placeholder:text-slate-400 focus:border-[var(--kids-accent)]"
            />
            <button
              type="submit"
              className="h-16 rounded-full bg-[var(--kids-accent)] px-7 font-black text-white text-xl shadow-[0_5px_0_rgb(0_0_0/0.15)] active:translate-y-0.5"
            >
              Go
            </button>
          </form>
          {!q ? null : results.isError ? (
            <KidsMessage title="Oops!">
              That didn&apos;t work. Try again in a moment.
            </KidsMessage>
          ) : results.isLoading ? (
            <KidsTilesSkeleton />
          ) : merged.videos.length === 0 && merged.channels.length === 0 ? (
            <KidsMessage title="Nothing found">Try another word!</KidsMessage>
          ) : (
            <>
              <KidsItemsGrid
                videos={merged.videos}
                channels={merged.channels}
              />
              {results.hasNextPage ? (
                <KidsMoreButton
                  busy={results.isFetchingNextPage}
                  onClick={() => void results.fetchNextPage()}
                />
              ) : null}
            </>
          )}
        </>
      )}
    </KidsShell>
  );
}
