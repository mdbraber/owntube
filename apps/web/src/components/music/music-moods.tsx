"use client";

import Link from "next/link";
import { MusicShelfRow } from "@/components/music/music-shelf";
import { MusicError, MusicLoading } from "@/components/music/music-status";
import type { WebMusicShelf } from "@/server/music/catalog";
import { trpc } from "@/trpc/react";

export function moodHref(mood: { title: string; params: string }): string {
  return `/music/mood/${encodeURIComponent(mood.params)}?t=${encodeURIComponent(mood.title)}`;
}

const CHIP =
  "shrink-0 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.5)] px-3.5 py-1.5 text-sm font-medium text-[hsl(var(--foreground))] transition hover:bg-[hsl(var(--accent))]";

/** A link to every mood and genre, then the moods themselves as chips. */
export function MusicMoodChips() {
  const query = trpc.music.moods.useQuery(undefined, {
    staleTime: 6 * 60 * 60_000,
    retry: 1,
  });
  const moods = query.data?.groups[0]?.moods ?? [];
  if (moods.length === 0) return null;
  return (
    <nav
      aria-label="Moods"
      className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]"
    >
      <Link href="/music/explore" className={`${CHIP} font-semibold`}>
        Moods & genres
      </Link>
      {moods.map((m) => (
        <Link key={m.params} href={moodHref(m)} className={CHIP}>
          {m.title}
        </Link>
      ))}
    </nav>
  );
}

/** Every mood and genre, in YouTube Music's groups. */
export function MusicMoodsClient() {
  const query = trpc.music.moods.useQuery(undefined, {
    staleTime: 6 * 60 * 60_000,
    retry: 1,
  });
  if (query.isPending) return <MusicLoading what="moods & genres" />;
  if (query.isError) return <MusicError what="moods & genres" />;
  return (
    <div className="space-y-8">
      {query.data.groups.map((g) => (
        <section key={g.title} className="space-y-3">
          <h2 className="m-0 text-xl font-bold tracking-tight">{g.title}</h2>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-5">
            {g.moods.map((m) => (
              <Link
                key={m.params}
                href={moodHref(m)}
                className="truncate rounded-[var(--radius-card)] border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.5)] px-4 py-3 text-sm font-semibold transition hover:bg-[hsl(var(--accent))]"
              >
                {m.title}
              </Link>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** One mood's or genre's shelves. */
export function MusicMoodClient({ params }: { params: string }) {
  const query = trpc.music.mood.useQuery(
    { params },
    { staleTime: 30 * 60_000, retry: 1 },
  );
  if (query.isPending) return <MusicLoading what="playlists" />;
  if (query.isError) return <MusicError what="this page" />;
  return <MoodShelves shelves={query.data.shelves} />;
}

function MoodShelves({ shelves }: { shelves: WebMusicShelf[] }) {
  return (
    <div className="space-y-8">
      {shelves.map((shelf, i) => (
        <MusicShelfRow key={`${shelf.title}-${i}`} shelf={shelf} />
      ))}
    </div>
  );
}
