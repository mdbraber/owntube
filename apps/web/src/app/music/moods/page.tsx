import { PageHeader } from "@/components/layout/page-header";
import { MusicMoodsClient } from "@/components/music/music-moods";

export default function MusicMoodsPage() {
  return (
    <main className="ot-page space-y-6">
      <PageHeader title="Moods & genres" subtitle="From YouTube Music." />
      <MusicMoodsClient />
    </main>
  );
}
