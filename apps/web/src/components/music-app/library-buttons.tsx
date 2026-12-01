"use client";

import type { WebMusicItem } from "@/server/music/catalog";
import { trpc } from "@/trpc/react";

/** Songs and music videos are liked as songs (see server/music/library.ts). */
export function libraryKey(item: Pick<WebMusicItem, "kind" | "id">): string {
  return `${item.kind === "video" ? "song" : item.kind}:${item.id}`;
}

/**
 * Which of `items` are in the library. One query per list (a track list, a
 * page header), shared by its buttons; nothing when signed out.
 */
export function useLibrarySaved(
  items: ReadonlyArray<Pick<WebMusicItem, "kind" | "id">>,
): { signedIn: boolean; saved: Set<string> } {
  const signedIn = trpc.auth.session.useQuery().data?.authed ?? false;
  const refs = items.map((i) => ({ kind: i.kind, id: i.id }));
  const query = trpc.musicLibrary.saved.useQuery(
    { items: refs.slice(0, 500) },
    { enabled: signedIn && refs.length > 0, staleTime: 60_000 },
  );
  return { signedIn, saved: new Set(query.data ?? []) };
}

/** Adds to or removes from the library, and refreshes what shows it. */
export function useLibraryToggle() {
  const utils = trpc.useUtils();
  const refresh = () => {
    void utils.musicLibrary.saved.invalidate();
    void utils.musicLibrary.list.invalidate();
  };
  const save = trpc.musicLibrary.save.useMutation({ onSettled: refresh });
  const remove = trpc.musicLibrary.remove.useMutation({ onSettled: refresh });
  return {
    busy: save.isPending || remove.isPending,
    toggle: (item: WebMusicItem, saved: boolean) => {
      if (saved) remove.mutate({ kind: item.kind, id: item.id });
      else save.mutate({ item });
    },
  };
}

/** A heart for a song (liked songs), or "Save to library" for the rest. */
export function LibraryButton({
  item,
  saved,
  variant = "icon",
  className = "",
}: {
  item: WebMusicItem;
  saved: boolean;
  variant?: "icon" | "pill";
  className?: string;
}) {
  const { toggle, busy } = useLibraryToggle();
  const song = item.kind === "song" || item.kind === "video";
  const label = song
    ? saved
      ? "Remove from liked songs"
      : "Like"
    : saved
      ? "Remove from library"
      : "Save to library";
  if (variant === "pill")
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => toggle(item, saved)}
        className={`inline-flex items-center gap-2 rounded-full border border-white/25 px-4 py-2 font-medium text-sm transition hover:bg-white/10 disabled:opacity-60 ${className}`}
      >
        {song ? <HeartGlyph filled={saved} /> : <LibraryGlyph filled={saved} />}
        {song ? (saved ? "Liked" : "Like") : saved ? "Saved" : "Save"}
      </button>
    );
  return (
    <button
      type="button"
      disabled={busy}
      onClick={() => toggle(item, saved)}
      aria-label={label}
      title={label}
      aria-pressed={saved}
      className={`shrink-0 rounded-full p-1.5 transition hover:bg-white/10 disabled:opacity-60 ${saved ? "text-white" : "text-white/60 hover:text-white"} ${className}`}
    >
      {song ? <HeartGlyph filled={saved} /> : <LibraryGlyph filled={saved} />}
    </button>
  );
}

export function HeartGlyph({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      <path
        d="M12 20.5s-7.5-4.4-9.3-9.1C1.5 8.2 3.6 4.5 7.2 4.5c2 0 3.6 1.1 4.8 2.7 1.2-1.6 2.8-2.7 4.8-2.7 3.6 0 5.7 3.7 4.5 6.9-1.8 4.7-9.3 9.1-9.3 9.1z"
        fill={filled ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LibraryGlyph({ filled }: { filled: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden="true">
      {filled ? (
        <path
          d="M5 4h14v16l-7-4-7 4z"
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M5 4h14v16l-7-4-7 4zM12 8v6M9 11h6"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
