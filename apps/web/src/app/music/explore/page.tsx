import type { Metadata } from "next";
import { MusicHomeClient } from "@/components/music/music-home-client";
import { MusicMoodsClient } from "@/components/music/music-moods";

export const metadata: Metadata = { title: "Explore" };

/** New releases and charts, then moods and genres. */
export default function MusicExplorePage() {
  return (
    <div className="space-y-12">
      <MusicHomeClient section="explore" />
      <section className="space-y-4">
        <h2 className="m-0 font-bold text-xl tracking-tight">
          Moods &amp; genres
        </h2>
        <MusicMoodsClient />
      </section>
    </div>
  );
}
