import { cookies } from "next/headers";
import { cn } from "@/lib/utils";
import {
  CINEMA_COOKIE,
  parseCinemaCookie,
  parseSidebarWidthCookie,
  SIDEBAR_WIDTH_COOKIE,
} from "@/lib/watch-layout";

const RELATED_SKELETON_IDS = [
  "watch-related-1",
  "watch-related-2",
  "watch-related-3",
  "watch-related-4",
  "watch-related-5",
  "watch-related-6",
];

/**
 * The watch page's frames while it loads, on the same grid as
 * WatchPageGrid: cinema mode and the sidebar width come from the cookies the
 * page writes, so nothing jumps when it arrives. Without a cookie (cinema
 * never toggled on this browser) it assumes normal mode.
 */
export default async function WatchLoading() {
  const jar = await cookies();
  const cinema = parseCinemaCookie(jar.get(CINEMA_COOKIE)?.value) === true;
  const sidebarWidth = parseSidebarWidthCookie(
    jar.get(SIDEBAR_WIDTH_COOKIE)?.value,
  );
  const bar = "animate-pulse rounded bg-[hsl(var(--muted))]";
  return (
    <main
      style={
        { "--watch-sidebar-width": `${sidebarWidth}px` } as React.CSSProperties
      }
      className={cn(
        "ot-page grid min-h-0 grid-cols-1 gap-x-8 gap-y-5",
        "lg:grid-cols-[minmax(0,1fr)_min(var(--watch-sidebar-width),45%)] lg:grid-rows-[auto_1fr]",
        // Cinema widens only the player, from sm (as WatchCinemaProvider).
        cinema
          ? "lg:[grid-template-areas:'player_player'_'primary_sidebar']"
          : "lg:[grid-template-areas:'player_sidebar'_'primary_sidebar']",
      )}
    >
      <section className="min-w-0 lg:[grid-area:player]">
        <div className="mx-[-16px] aspect-video w-[calc(100%_+_2rem)] animate-pulse rounded-none bg-[hsl(var(--muted))] sm:mx-0 sm:w-auto sm:rounded-xl" />
      </section>
      <section className="min-w-0 space-y-3 lg:[grid-area:primary]">
        <div className={cn(bar, "h-7 w-2/3")} />
        <div className={cn(bar, "h-5 w-1/3")} />
      </section>
      <aside className="min-w-0 space-y-3 lg:[grid-area:sidebar]">
        {RELATED_SKELETON_IDS.map((id) => (
          <div key={id} className="flex gap-3 p-1">
            <div className="aspect-video w-40 shrink-0 animate-pulse rounded-lg bg-[hsl(var(--muted))]" />
            <div className="flex min-w-0 flex-1 flex-col gap-2 py-1">
              <div className={cn(bar, "h-3.5 w-full")} />
              <div className={cn(bar, "h-3 w-2/3")} />
            </div>
          </div>
        ))}
      </aside>
    </main>
  );
}
