import type { WebMusicItem } from "@/server/music/catalog";

/** Where a music item opens; songs and videos have no page of their own (they play). */
export function musicHref(
  item: Pick<WebMusicItem, "kind" | "id">,
): string | null {
  const id = encodeURIComponent(item.id);
  switch (item.kind) {
    case "album":
      return `/music/album/${id}`;
    case "playlist":
      return `/music/playlist/${id}`;
    case "artist":
      return `/music/artist/${id}`;
    default:
      return null;
  }
}

export function artistHref(channelId: string): string {
  return `/music/artist/${encodeURIComponent(channelId)}`;
}
