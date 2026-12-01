/**
 * Sharing a list of videos (the queue, a playlist) outside OwnTube.
 *
 * YouTube turns `watch_videos?video_ids=a,b,c` into an unnamed playlist
 * anyone can open, signed in or not. It takes at most 50 videos.
 */

export const YOUTUBE_WATCH_VIDEOS_MAX = 50;

export type ShareVideo = { videoId: string; title: string };

/** A youtube.com link that plays `videoIds` as a playlist (first 50 only). */
export function youtubePlaylistLink(videoIds: readonly string[]): {
  url: string;
  included: number;
  total: number;
} {
  const ids = videoIds.slice(0, YOUTUBE_WATCH_VIDEOS_MAX);
  return {
    url: `https://www.youtube.com/watch_videos?video_ids=${ids.map(encodeURIComponent).join(",")}`,
    included: ids.length,
    total: videoIds.length,
  };
}

/** One "Title — https://www.youtube.com/watch?v=…" line per video. */
export function listOfLinks(videos: readonly ShareVideo[]): string {
  return videos
    .map(
      (v) =>
        `${v.title.trim() || v.videoId} — https://www.youtube.com/watch?v=${encodeURIComponent(v.videoId)}`,
    )
    .join("\n");
}

/** The public page of a playlist shared by link, on this instance. */
export function sharedPlaylistPath(token: string): string {
  return `/playlists/shared/${encodeURIComponent(token)}`;
}
