"use client";

import { useMemo } from "react";
import { KidsMoreButton } from "@/components/kids/kids-more-button";
import { KidsShell } from "@/components/kids/kids-shell";
import {
  KidsItemsGrid,
  KidsMessage,
  KidsTilesSkeleton,
} from "@/components/kids/kids-tiles";
import { useKidsAudience } from "@/components/kids/use-kids-audience";
import { trpc } from "@/trpc/react";

/** A channel's videos, the ones YouTube Kids approved. */
export function KidsChannelClient({ channelId }: { channelId: string }) {
  const audience = useKidsAudience();
  const page = trpc.kids.channel.useInfiniteQuery(
    { channelId, audience },
    {
      enabled: audience !== undefined,
      getNextPageParam: (last) => last.continuation ?? undefined,
      staleTime: 10 * 60_000,
    },
  );
  const first = page.data?.pages[0];
  const videos = useMemo(() => {
    const seen = new Set<string>();
    return (page.data?.pages ?? [])
      .flatMap((p) => p.videos)
      .filter((v) => !seen.has(v.videoId) && Boolean(seen.add(v.videoId)));
  }, [page.data?.pages]);

  return (
    <KidsShell>
      {page.isError ? (
        <KidsMessage title="Oops!">
          This channel isn&apos;t here right now.
        </KidsMessage>
      ) : !first ? (
        <KidsTilesSkeleton />
      ) : (
        <>
          <div className="relative mb-10 overflow-hidden rounded-[36px] border-4 border-white bg-white/70 shadow-[0_8px_0_rgb(0_0_0/0.1)]">
            {first.channel.bannerUrl ? (
              // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
              <img
                src={first.channel.bannerUrl}
                alt=""
                className="h-32 w-full object-cover sm:h-44"
              />
            ) : (
              <div className="h-24 bg-[var(--kids-accent)]" />
            )}
            <div className="flex items-center gap-4 p-4">
              {first.channel.avatarUrl ? (
                // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
                <img
                  src={first.channel.avatarUrl}
                  alt=""
                  className="-mt-14 h-24 w-24 rounded-full border-[5px] border-white bg-white object-cover sm:h-28 sm:w-28"
                />
              ) : null}
              <h1 className="font-black text-2xl text-slate-900 sm:text-3xl">
                {first.channel.name}
              </h1>
            </div>
          </div>
          {videos.length === 0 ? (
            <KidsMessage title="No videos here yet" />
          ) : (
            <KidsItemsGrid videos={videos} />
          )}
          {page.hasNextPage ? (
            <KidsMoreButton
              busy={page.isFetchingNextPage}
              onClick={() => void page.fetchNextPage()}
            />
          ) : null}
        </>
      )}
    </KidsShell>
  );
}
