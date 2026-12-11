"use client";

import {
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useEffect,
  useRef,
  useState,
} from "react";
import { useWatchCinema } from "@/components/watch/watch-cinema-context";
import { cn } from "@/lib/utils";
import {
  clampSidebarWidth,
  SIDEBAR_WIDTH,
  SIDEBAR_WIDTH_COOKIE,
  writeWatchLayoutCookie,
} from "@/lib/watch-layout";

export { clampSidebarWidth, SIDEBAR_WIDTH };

type WatchPageGridProps = {
  /** The player slot (or the upcoming / unavailable notice in its place). */
  player: ReactNode;
  /** Title, channel row, description box, comments. */
  primary: ReactNode;
  /** Queue, chapters, related. */
  sidebar: ReactNode;
};

/** Where a dragged sidebar width is kept (and mirrored to a cookie). */
const SIDEBAR_WIDTH_KEY = "owntube:watch-sidebar-width";

/** The width dragged last on this browser (kept in localStorage). */
function useSidebarWidth(): [number, (width: number, keep?: boolean) => void] {
  const [width, setWidth] = useState(SIDEBAR_WIDTH.default);
  useEffect(() => {
    const kept = window.localStorage.getItem(SIDEBAR_WIDTH_KEY);
    if (kept === null) return;
    const width = clampSidebarWidth(Number(kept));
    setWidth(width);
    // Widths dragged before the cookie existed: let the skeleton know too.
    writeWatchLayoutCookie(SIDEBAR_WIDTH_COOKIE, String(width));
  }, []);
  const set = (next: number, keep = true) => {
    const clamped = clampSidebarWidth(next);
    setWidth(clamped);
    if (keep) {
      window.localStorage.setItem(SIDEBAR_WIDTH_KEY, String(clamped));
      writeWatchLayoutCookie(SIDEBAR_WIDTH_COOKIE, String(clamped));
    }
  };
  return [width, set];
}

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
 *
 * On lg+ the sidebar's width can be dragged by an invisible handle in the gap
 * left of it (double-click resets it); the width is kept per browser.
 */
export function WatchPageGrid({
  player,
  primary,
  sidebar,
}: WatchPageGridProps) {
  const cinema = useWatchCinema();
  const cinemaMode = Boolean(cinema?.cinemaMode);
  const [width, setWidth] = useSidebarWidth();
  const drag = useRef<{ x: number; width: number } | null>(null);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, width };
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    // Dragging left widens the sidebar; only the end of a drag is kept.
    setWidth(drag.current.width + drag.current.x - e.clientX, false);
  };
  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    setWidth(drag.current.width + drag.current.x - e.clientX);
    drag.current = null;
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const step = e.shiftKey ? 80 : 20;
    if (e.key === "ArrowLeft") setWidth(width + step);
    else if (e.key === "ArrowRight") setWidth(width - step);
    else return;
    e.preventDefault();
  };

  return (
    <main
      style={{ "--watch-sidebar-width": `${width}px` } as CSSProperties}
      className={cn(
        "ot-page grid min-h-0 grid-cols-1 gap-x-8 gap-y-5",
        "lg:grid-cols-[minmax(0,1fr)_min(var(--watch-sidebar-width),45%)]",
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
      <aside className="relative min-w-0 space-y-4 lg:[grid-area:sidebar]">
        {sidebar}
        {/* biome-ignore lint/a11y/useSemanticElements: a draggable splitter, not a rule */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize sidebar"
          aria-valuenow={width}
          aria-valuemin={SIDEBAR_WIDTH.min}
          aria-valuemax={SIDEBAR_WIDTH.max}
          tabIndex={0}
          className="absolute -left-6 top-0 bottom-0 z-10 !mt-0 hidden w-4 cursor-col-resize touch-none outline-none lg:block"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onDoubleClick={() => setWidth(SIDEBAR_WIDTH.default)}
          onKeyDown={onKeyDown}
        />
      </aside>
    </main>
  );
}
