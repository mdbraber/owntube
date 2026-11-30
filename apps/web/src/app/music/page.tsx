import { PageHeader } from "@/components/layout/page-header";
import { MusicHomeClient } from "@/components/music/music-home-client";
import { MusicMoodChips } from "@/components/music/music-moods";
import { MusicSearchBox } from "@/components/music/music-search-box";

/** YouTube Music: shelves, search, and albums, artists and playlists to play. */
export default function MusicPage() {
  return (
    <main className="ot-page space-y-6">
      <PageHeader title="Music" subtitle="From YouTube Music." />
      <MusicSearchBox />
      <MusicMoodChips />
      <MusicHomeClient />
    </main>
  );
}
