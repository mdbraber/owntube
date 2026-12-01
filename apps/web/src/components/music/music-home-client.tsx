"use client";

import { MusicShelfRow } from "@/components/music/music-shelf";
import { MusicError, MusicLoading } from "@/components/music/music-status";
import { trpc } from "@/trpc/react";

/** YouTube Music's home (or Explore) shelves, as a signed-out visitor sees them. */
export function MusicHomeClient({
  section = "home",
}: {
  section?: "home" | "explore";
}) {
  const query = trpc.music.feed.useQuery(
    { section },
    { staleTime: 30 * 60_000, retry: 1 },
  );
  if (query.isPending) return <MusicLoading what="music" />;
  if (query.isError) return <MusicError what="music" />;
  return (
    <div className="space-y-10">
      {query.data.shelves.map((shelf, i) => (
        <MusicShelfRow key={`${shelf.title}-${i}`} shelf={shelf} />
      ))}
    </div>
  );
}
