"use client";

import { type ReactNode, useLayoutEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/** Collapsed height: the meta line plus about three lines of text. */
const COLLAPSED_PX = 112;

/**
 * The description's grey box, YouTube-style: collapsed to a few lines with
 * "…more"; a click anywhere in the box (but on a link or a button) opens it,
 * "Show less" closes it again. Short descriptions show whole, without either.
 */
export function WatchDescriptionBox({ children }: { children: ReactNode }) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [expanded, setExpanded] = useState(false);
  const [overflows, setOverflows] = useState(false);

  useLayoutEffect(() => {
    const el = contentRef.current;
    if (!el) return;
    const measure = () => setOverflows(el.scrollHeight > COLLAPSED_PX + 8);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const collapsed = overflows && !expanded;

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the "…more" button is the keyboard path; the box click is a pointer shortcut.
    // biome-ignore lint/a11y/noStaticElementInteractions: as above.
    <div
      className={cn(
        "rounded-xl bg-[hsl(var(--muted)_/_0.6)] p-4 transition-colors",
        collapsed && "cursor-pointer hover:bg-[hsl(var(--muted)_/_0.85)]",
      )}
      onClick={(e) => {
        if (!collapsed) return;
        if ((e.target as HTMLElement).closest("a,button")) return;
        setExpanded(true);
      }}
    >
      <div
        ref={contentRef}
        className={cn("relative", collapsed && "overflow-hidden")}
        style={collapsed ? { maxHeight: COLLAPSED_PX } : undefined}
      >
        {children}
      </div>
      {overflows ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          className="mt-1 text-sm font-semibold text-[hsl(var(--foreground))] hover:underline"
        >
          {expanded ? "Show less" : "…more"}
        </button>
      ) : null}
    </div>
  );
}
