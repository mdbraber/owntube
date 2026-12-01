import { MusicHomeClient } from "@/components/music/music-home-client";
import { MusicMoodChips } from "@/components/music/music-moods";
import { RecentlyPlayedShelf } from "@/components/music-app/library-page";

/** OwnTube Music's home: moods to pick from, what you played, and YouTube Music's shelves. */
export default function MusicPage() {
  return (
    <div className="space-y-10">
      <MusicMoodChips />
      <RecentlyPlayedShelf />
      <MusicHomeClient />
    </div>
  );
}
