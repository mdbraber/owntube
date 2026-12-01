"use client";

import { WatchDescriptionBox } from "@/components/watch/watch-description-box";
import { trpc } from "@/trpc/react";

/**
 * A music video's lyrics, from YouTube Music. Asked only for videos in
 * YouTube's Music category (`videoId` undefined otherwise), so other videos
 * cost no request; nothing when YouTube Music has none.
 */
export function useWatchLyrics(videoId: string | undefined) {
  const query = trpc.music.lyrics.useQuery(
    { videoId: videoId ?? "" },
    { enabled: Boolean(videoId), staleTime: 24 * 60 * 60_000, retry: false },
  );
  return query.data ?? null;
}

/**
 * Lyrics under the description, in the same collapsible box (no tabs under
 * the video any more). Nothing while loading or when there are none.
 */
export function WatchLyricsBox({ videoId }: { videoId: string }) {
  const lyrics = useWatchLyrics(videoId);
  if (!lyrics) return null;
  return (
    <WatchDescriptionBox>
      <p className="mb-2 text-sm font-semibold text-[hsl(var(--foreground))]">
        Lyrics
      </p>
      <p className="m-0 whitespace-pre-line text-sm leading-relaxed text-[hsl(var(--foreground))]">
        {lyrics.text}
      </p>
      {lyrics.source ? (
        <p className="m-0 mt-3 text-xs text-[hsl(var(--muted-foreground))]">
          Source: {lyrics.source}
        </p>
      ) : null}
    </WatchDescriptionBox>
  );
}
