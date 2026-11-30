"use client";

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

export function WatchLyrics({
  lyrics,
}: {
  lyrics: { text: string; source?: string };
}) {
  return (
    <div className="rounded-[var(--radius-card)] border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] p-5">
      <p className="m-0 whitespace-pre-line text-[15px] leading-relaxed text-[hsl(var(--foreground))]">
        {lyrics.text}
      </p>
      {lyrics.source ? (
        <p className="m-0 mt-4 text-xs text-[hsl(var(--muted-foreground))]">
          Source: {lyrics.source}
        </p>
      ) : null}
    </div>
  );
}
