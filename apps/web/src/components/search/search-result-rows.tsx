import { VideoCard, VideoCardShort } from "@/components/videos/video-card";
import { watchHref } from "@/lib/yt-routes";
import type { UnifiedVideo } from "@/server/catalog/types";

export type SearchSort = "relevance" | "newest" | "views";

/** The videos (not the Shorts) come before the Shorts row; after it, the rest. */
export const SHORTS_ROW_AFTER = 4;

export function sortVideos(videos: UnifiedVideo[], sort: SearchSort) {
  if (sort === "relevance") return videos;
  const clone = [...videos];
  if (sort === "newest") {
    clone.sort((a, b) => (b.publishedAt ?? 0) - (a.publishedAt ?? 0));
    return clone;
  }
  clone.sort((a, b) => (b.viewCount ?? 0) - (a.viewCount ?? 0));
  return clone;
}

/**
 * A page of results split as YouTube shows it: Shorts (which come from
 * YouTube's Shorts shelf, without their channels) apart from the videos.
 */
export function splitShorts(videos: UnifiedVideo[], sort: SearchSort) {
  return {
    videos: sortVideos(
      videos.filter((v) => !v.isShort),
      sort,
    ),
    shorts: sortVideos(
      videos.filter((v) => v.isShort),
      sort,
    ),
  };
}

export function SearchVideoGrid({ videos }: { videos: UnifiedVideo[] }) {
  return (
    <ul className="ot-video-grid mx-[-16px] w-[calc(100%_+_2rem)] sm:mx-0 sm:w-full">
      {videos.map((v) => (
        <li key={v.videoId} className="h-full">
          <VideoCard
            href={watchHref(v.videoId)}
            videoId={v.videoId}
            title={v.title}
            channelId={v.channelId}
            channelName={v.channelName}
            channelHref={
              v.channelId
                ? `/channel/${encodeURIComponent(v.channelId)}`
                : undefined
            }
            channelAvatarUrl={v.channelAvatarUrl}
            thumbnailUrl={v.thumbnailUrl}
            durationSeconds={v.durationSeconds}
            isLive={v.isLive}
            isUpcoming={v.isUpcoming}
            viewCount={v.viewCount}
            publishedText={v.publishedText}
            publishedAt={v.publishedAt}
          />
        </li>
      ))}
    </ul>
  );
}

/** A sideways-scrolling row of Shorts; nothing when there are none. */
export function SearchShortsRow({ shorts }: { shorts: UnifiedVideo[] }) {
  if (shorts.length === 0) return null;
  return (
    <section className="space-y-3" aria-label="Shorts">
      <h2 className="text-lg font-semibold tracking-tight">Shorts</h2>
      <ul className="-mx-4 flex list-none flex-nowrap gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:px-0">
        {shorts.map((v) => (
          <li key={v.videoId} className="w-36 min-w-0 shrink-0 sm:w-44">
            <VideoCardShort
              href={`/shorts?v=${encodeURIComponent(v.videoId)}`}
              videoId={v.videoId}
              title={v.title}
              channelId={v.channelId}
              channelName={v.channelName}
              thumbnailUrl={v.thumbnailUrl}
              durationSeconds={v.durationSeconds}
              viewCount={v.viewCount}
              publishedText={v.publishedText}
              publishedAt={v.publishedAt}
              layout="shelf"
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
