import { MusicCard } from "@/components/music/music-card";
import type { WebMusicShelf } from "@/server/music/catalog";

/** A titled, horizontally scrolling row of tiles. */
export function MusicShelfRow({ shelf }: { shelf: WebMusicShelf }) {
  return (
    <section className="space-y-3">
      <h2 className="m-0 text-xl font-bold tracking-tight">{shelf.title}</h2>
      <div className="-mx-1 flex gap-4 overflow-x-auto px-1 pb-2 [scrollbar-width:thin]">
        {shelf.items.map((item) => (
          <MusicCard key={`${item.kind}:${item.id}`} item={item} />
        ))}
      </div>
    </section>
  );
}
