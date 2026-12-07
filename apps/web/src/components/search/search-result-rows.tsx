import { VideoCard, VideoCardShort } from "@/components/videos/video-card";
import { watchHref } from "@/lib/yt-routes";
import type { UnifiedVideo } from "@/server/catalog/types";

export type SearchSort = "relevance" | "newest" | "views";

/** About this many videos (rounded up to whole rows) come before a page's Shorts row. */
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

/**
 * The class for the one grid all results go in. Dense packing lets the videos
 * after a Shorts row fill the row before it, so a Shorts row always follows
 * whole rows of videos, whatever the column count.
 */
export const SEARCH_GRID_CLASS =
  "ot-video-grid grid-flow-row-dense mx-[-16px] w-[calc(100%_+_2rem)] sm:mx-0 sm:w-full";

export function SearchVideoItem({ v }: { v: UnifiedVideo }) {
  return (
    <li className="h-full">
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
  );
}

/** A full-width, sideways-scrolling row of Shorts inside the results grid. */
export function SearchShortsRowItem({ shorts }: { shorts: UnifiedVideo[] }) {
  return (
    <li
      className="col-span-full min-w-0 space-y-3 px-4 sm:px-0"
      aria-label="Shorts"
    >
      <h2 className="text-lg font-semibold tracking-tight">Shorts</h2>
      <ul className="flex list-none flex-nowrap gap-3 overflow-x-auto pb-2">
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
    </li>
  );
}
