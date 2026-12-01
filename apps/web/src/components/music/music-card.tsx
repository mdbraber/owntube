"use client";

import Link from "next/link";
import { musicHref } from "@/components/music/music-links";
import { usePlayTracks } from "@/components/music/use-play-tracks";
import { cn } from "@/lib/utils";
import type { WebMusicItem } from "@/server/music/catalog";

const KIND_LABEL: Record<WebMusicItem["kind"], string> = {
  song: "Song",
  video: "Video",
  album: "Album",
  artist: "Artist",
  playlist: "Playlist",
};

/** An album, playlist, artist or track tile. Tracks start their radio; the rest open their page. */
export function MusicCard({
  item,
  grid = false,
}: {
  item: WebMusicItem;
  /** In a grid (the library): as wide as its cell. */
  grid?: boolean;
}) {
  const { radio, busy } = usePlayTracks();
  const href = musicHref(item);
  const round = item.kind === "artist";
  const wide = item.kind === "video";
  const subtitle =
    item.subtitle ??
    ([KIND_LABEL[item.kind], item.artists.map((a) => a.name).join(", ")]
      .filter(Boolean)
      .join(" • ") ||
      undefined);

  const body = (
    <>
      <div
        className={cn(
          "relative overflow-hidden bg-[hsl(var(--muted))]",
          round ? "aspect-square rounded-full" : "rounded-[var(--radius-card)]",
          !round && (wide ? "aspect-video" : "aspect-square"),
        )}
      >
        {item.thumbnailUrl ? (
          // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
          <img
            src={item.thumbnailUrl}
            alt=""
            loading="lazy"
            className="h-full w-full object-cover transition-transform group-hover:scale-[1.03]"
          />
        ) : null}
        {!href ? (
          <span className="absolute inset-0 flex items-center justify-center bg-black/0 text-white opacity-0 transition group-hover:bg-black/35 group-hover:opacity-100">
            <PlayGlyph />
          </span>
        ) : null}
      </div>
      <div className={cn("mt-2 min-w-0", round && "text-center")}>
        <p className="m-0 line-clamp-2 text-sm font-semibold leading-snug text-[hsl(var(--foreground))]">
          {item.title}
        </p>
        {subtitle ? (
          <p className="m-0 mt-0.5 line-clamp-2 text-xs text-[hsl(var(--muted-foreground))]">
            {subtitle}
          </p>
        ) : null}
      </div>
    </>
  );

  const width = grid ? "w-full" : wide ? "w-64" : "w-40 sm:w-44";
  if (href)
    return (
      <Link href={href} className={cn("group block shrink-0", width)}>
        {body}
      </Link>
    );
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => radio(item)}
      className={cn(
        "group block shrink-0 cursor-pointer text-left disabled:cursor-wait disabled:opacity-70",
        width,
      )}
      title={`Play ${item.title} and its radio`}
    >
      {body}
    </button>
  );
}

export function PlayGlyph({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={cn("h-10 w-10 drop-shadow", className)}
    >
      <path d="M8 5.14v13.72a1 1 0 0 0 1.5.86l11-6.86a1 1 0 0 0 0-1.72l-11-6.86A1 1 0 0 0 8 5.14z" />
    </svg>
  );
}
