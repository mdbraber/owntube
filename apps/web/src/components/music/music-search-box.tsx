"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Input } from "@/components/ui/input";

/** Searches YouTube Music (songs, albums, artists, playlists). */
export function MusicSearchBox({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  return (
    <form
      className="max-w-xl"
      onSubmit={(e) => {
        e.preventDefault();
        const query = q.trim();
        if (query) router.push(`/music/search?q=${encodeURIComponent(query)}`);
      }}
    >
      <Input
        type="search"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        placeholder="Search songs, albums, artists"
        aria-label="Search music"
        enterKeyHint="search"
      />
    </form>
  );
}
