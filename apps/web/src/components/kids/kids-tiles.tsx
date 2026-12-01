import Link from "next/link";
import { kidsWatchHref } from "@/lib/kids-routes";
import { formatDuration } from "@/lib/video-display";
import type { UnifiedChannel, UnifiedVideo } from "@/server/catalog/types";
import type { WebKidsPlaylist } from "@/server/kids/catalog";

/*
 * Kids mode's tiles: big, rounded, with a white frame, and nothing on them a
 * young child has to read to choose (the picture does the work).
 */

export function kidsChannelHref(channelId: string): string {
  return `/kids/channel/${encodeURIComponent(channelId)}`;
}

export function KidsVideoTile({ video }: { video: UnifiedVideo }) {
  const duration = formatDuration(video.durationSeconds);
  return (
    <Link
      href={kidsWatchHref(video.videoId)}
      className="group block rounded-[28px] outline-none focus-visible:ring-4 focus-visible:ring-[var(--kids-accent)]"
    >
      <div className="relative aspect-video overflow-hidden rounded-[28px] border-4 border-white bg-white/60 shadow-[0_6px_0_rgb(0_0_0/0.12)] transition-transform duration-150 group-hover:-translate-y-1 group-hover:rotate-[-0.6deg] group-active:translate-y-0.5">
        {video.thumbnailUrl ? (
          // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
          <img
            src={video.thumbnailUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : null}
        {duration ? (
          <span className="absolute right-2 bottom-2 rounded-full bg-black/70 px-2.5 py-0.5 font-bold text-sm text-white">
            {duration}
          </span>
        ) : null}
      </div>
      <p className="kids-clamp-2 mt-2 px-1 font-extrabold text-[15px] text-slate-900 leading-snug">
        {video.title}
      </p>
      {video.channelName ? (
        <p className="truncate px-1 font-semibold text-slate-700/80 text-xs">
          {video.channelName}
        </p>
      ) : null}
    </Link>
  );
}

export function KidsChannelBubble({ channel }: { channel: UnifiedChannel }) {
  return (
    <Link
      href={kidsChannelHref(channel.channelId)}
      className="group flex w-28 shrink-0 flex-col items-center gap-2 outline-none sm:w-32"
    >
      <span className="block aspect-square w-full overflow-hidden rounded-full border-[5px] border-white bg-white shadow-[0_6px_0_rgb(0_0_0/0.12)] transition-transform group-hover:-translate-y-1 group-hover:scale-105 group-focus-visible:ring-4 group-focus-visible:ring-[var(--kids-accent)]">
        {channel.avatarUrl ? (
          // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
          <img
            src={channel.avatarUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : null}
      </span>
      <span className="kids-clamp-2 text-center font-extrabold text-[13px] text-slate-900 leading-tight">
        {channel.name}
      </span>
    </Link>
  );
}

/** A playlist opens at its first video; YouTube Kids' suggestions follow it. */
export function KidsPlaylistTile({ playlist }: { playlist: WebKidsPlaylist }) {
  if (!playlist.firstVideoId) return null;
  return (
    <Link
      href={kidsWatchHref(playlist.firstVideoId)}
      className="group block rounded-[28px] outline-none focus-visible:ring-4 focus-visible:ring-[var(--kids-accent)]"
    >
      <div className="relative">
        <div className="absolute inset-x-4 -top-2 h-4 rounded-t-[20px] bg-white/70" />
        <div className="relative aspect-video overflow-hidden rounded-[28px] border-4 border-white bg-white/60 shadow-[0_6px_0_rgb(0_0_0/0.12)] transition-transform group-hover:-translate-y-1">
          {playlist.thumbnailUrl ? (
            // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
            <img
              src={playlist.thumbnailUrl}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover"
            />
          ) : null}
          {playlist.videoCount ? (
            <span className="absolute inset-y-0 right-0 flex w-1/3 flex-col items-center justify-center bg-black/60 font-black text-white">
              <span className="text-2xl">{playlist.videoCount}</span>
              <PlaylistGlyph />
            </span>
          ) : null}
        </div>
      </div>
      <p className="kids-clamp-2 mt-2 px-1 font-extrabold text-[15px] text-slate-900 leading-snug">
        {playlist.title}
      </p>
    </Link>
  );
}

function PlaylistGlyph() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">
      <title>Videos</title>
      <path
        d="M4 6h12M4 11h12M4 16h7"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path d="M15 14v6l5-3z" fill="currentColor" />
    </svg>
  );
}

/** Videos, playlists and channels as one grid, channels first in their own row. */
export function KidsItemsGrid({
  videos,
  channels = [],
  playlists = [],
}: {
  videos: UnifiedVideo[];
  channels?: UnifiedChannel[];
  playlists?: WebKidsPlaylist[];
}) {
  return (
    <div className="space-y-8">
      {channels.length > 0 ? (
        <div className="-mx-4 flex gap-4 overflow-x-auto px-4 pt-2 pb-3 sm:-mx-8 sm:px-8">
          {channels.map((c) => (
            <KidsChannelBubble key={c.channelId} channel={c} />
          ))}
        </div>
      ) : null}
      <div className="grid grid-cols-1 gap-x-5 gap-y-7 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
        {playlists.map((p) => (
          <KidsPlaylistTile key={p.playlistId} playlist={p} />
        ))}
        {videos.map((v) => (
          <KidsVideoTile key={v.videoId} video={v} />
        ))}
      </div>
    </div>
  );
}

export function KidsMessage({
  title,
  children,
}: {
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mx-auto mt-10 max-w-md rounded-[32px] border-4 border-white bg-white/80 p-8 text-center shadow-[0_8px_0_rgb(0_0_0/0.1)]">
      <p className="font-black text-2xl text-slate-900">{title}</p>
      {children ? (
        <div className="mt-3 font-semibold text-slate-700">{children}</div>
      ) : null}
    </div>
  );
}

export function KidsTilesSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-x-5 gap-y-7 min-[480px]:grid-cols-2 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5">
      {Array.from({ length: 8 }, (_, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: static placeholders.
          key={i}
          className="aspect-video animate-pulse rounded-[28px] border-4 border-white/70 bg-white/50"
        />
      ))}
    </div>
  );
}
