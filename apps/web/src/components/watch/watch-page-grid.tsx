"use client";

import type { ReactNode } from "react";
import { useWatchCinema } from "@/components/watch/watch-cinema-context";
import { cn } from "@/lib/utils";

type WatchPageGridProps = {
  /** The player slot (or the upcoming / unavailable notice in its place). */
  player: ReactNode;
  /** Title, channel row, description box, comments. */
  primary: ReactNode;
  /** Queue, chapters, related. */
  sidebar: ReactNode;
};

/**
 * Watch layout, YouTube-style, one grid in both modes:
 *
 *   normal (lg+)   player  | sidebar      cinema (lg+)   player  player
 *                  primary | sidebar                     primary sidebar
 *
 * Cinema only widens the player; the sidebar (queue, chapters, related) stays
 * beside the title and comments. The player, primary and sidebar keep their
 * place in the DOM across the toggle — only the grid areas change — so the
 * player slot is never remounted. Below lg it is one column in DOM order.
 */
export function WatchPageGrid({
  player,
  primary,
  sidebar,
}: WatchPageGridProps) {
  const cinema = useWatchCinema();
  const cinemaMode = Boolean(cinema?.cinemaMode);

  return (
    <main
      className={cn(
        "ot-page grid min-h-0 grid-cols-1 gap-x-8 gap-y-5",
        "lg:grid-cols-[minmax(0,3fr)_minmax(320px,1fr)]",
        cinemaMode
          ? "lg:grid-rows-[auto_1fr] lg:[grid-template-areas:'player_player'_'primary_sidebar']"
          : // The sidebar spans both rows; the 1fr row takes any extra height
            // so the title stays right under the player.
            "lg:grid-rows-[auto_1fr] lg:[grid-template-areas:'player_sidebar'_'primary_sidebar']",
      )}
    >
      <section className="min-w-0 lg:[grid-area:player]">{player}</section>
      <section className="min-w-0 space-y-5 lg:[grid-area:primary]">
        {primary}
      </section>
      <aside className="min-w-0 space-y-4 lg:[grid-area:sidebar]">
        {sidebar}
      </aside>
    </main>
  );
}
