import { MusicSearchBox } from "@/components/music/music-search-box";
import { MusicSearchClient } from "@/components/music/music-search-client";

export default async function MusicSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim() ?? "";
  return (
    <div className="space-y-6">
      {/* Phones have no search in the top bar. */}
      <div className="md:hidden">
        <MusicSearchBox key={query} initial={query} />
      </div>
      {query ? (
        <MusicSearchClient q={query} />
      ) : (
        <p className="pt-10 text-center text-white/60">
          Search for songs, albums, artists and playlists.
        </p>
      )}
    </div>
  );
}
