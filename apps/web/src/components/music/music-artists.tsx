import type { MusicArtistRef } from "@owntube/contracts/model";
import Link from "next/link";
import { artistHref } from "@/components/music/music-links";

/** "Artist, Artist", each linked to its artist page when YouTube Music names one. */
export function MusicArtists({
  artists,
  className,
}: {
  artists: readonly MusicArtistRef[];
  className?: string;
}) {
  return (
    <span className={className}>
      {artists.map((a, i) => (
        <span key={`${a.channelId ?? a.name}-${i}`}>
          {i > 0 ? ", " : null}
          {a.channelId ? (
            <Link
              href={artistHref(a.channelId)}
              className="hover:text-[hsl(var(--foreground))] hover:underline"
              onClick={(e) => e.stopPropagation()}
            >
              {a.name}
            </Link>
          ) : (
            a.name
          )}
        </span>
      ))}
    </span>
  );
}
