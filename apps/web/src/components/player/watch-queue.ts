"use client";

import { useEffect, useState } from "react";
import {
  popHistory,
  pushHistory,
  type QueueEntry,
  removeFromQueue,
  requeueFront,
} from "@/lib/watch-queue-nav";
import { videoIdFromWatchHref } from "@/lib/yt-routes";

export type WatchQueueItem = { href: string; title: string };

const WATCH_QUEUE_STORAGE_KEY = "ot:watch-queue";

export function readWatchQueue(): WatchQueueItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(WATCH_QUEUE_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is WatchQueueItem =>
          Boolean(item) &&
          typeof item === "object" &&
          typeof (item as { href?: unknown }).href === "string" &&
          typeof (item as { title?: unknown }).title === "string",
      )
      .slice(0, 500);
  } catch {
    return [];
  }
}

export function writeWatchQueue(items: WatchQueueItem[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(WATCH_QUEUE_STORAGE_KEY, JSON.stringify(items));
    window.dispatchEvent(new CustomEvent("ot:watch-queue-updated"));
  } catch {}
}

/* -------------------------------------------------------------------------- */
/* Previous / Next                                                            */
/* -------------------------------------------------------------------------- */

const QUEUE_HISTORY_STORAGE_KEY = "ot:queue-history";
const QUEUE_HISTORY_EVENT = "ot:queue-history-updated";

/** Videos played from the queue in this tab, oldest first (sessionStorage). */
export function readQueueHistory(): QueueEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(
      window.sessionStorage.getItem(QUEUE_HISTORY_STORAGE_KEY) ?? "[]",
    ) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is QueueEntry =>
        Boolean(item) &&
        typeof item === "object" &&
        typeof (item as { href?: unknown }).href === "string" &&
        typeof (item as { title?: unknown }).title === "string",
    );
  } catch {
    return [];
  }
}

function writeQueueHistory(items: QueueEntry[]): void {
  try {
    window.sessionStorage.setItem(
      QUEUE_HISTORY_STORAGE_KEY,
      JSON.stringify(items),
    );
    window.dispatchEvent(new CustomEvent(QUEUE_HISTORY_EVENT));
  } catch {}
}

/** Number of videos Previous can go back to; follows every change. */
export function useQueueHistoryLength(): number {
  const [length, setLength] = useState(0);
  useEffect(() => {
    const load = () => setLength(readQueueHistory().length);
    load();
    window.addEventListener(QUEUE_HISTORY_EVENT, load);
    return () => window.removeEventListener(QUEUE_HISTORY_EVENT, load);
  }, []);
  return length;
}

/**
 * Play `item` from the queue: it leaves the queue (here and on the server,
 * via QueueSync), the video playing now is remembered for Previous, and the
 * page goes to `item`. Used by Next, autoplay and the queue panel.
 */
export function playFromQueue(
  item: QueueEntry,
  current: QueueEntry | null,
  navigate: (href: string) => void,
): void {
  writeWatchQueue(removeFromQueue(readWatchQueue(), item.href));
  window.dispatchEvent(
    new CustomEvent("ot:queue-consume", {
      detail: { videoId: videoIdFromWatchHref(item.href) ?? undefined },
    }),
  );
  if (current && current.href !== item.href) {
    writeQueueHistory(pushHistory(readQueueHistory(), current));
  }
  navigate(item.href);
}

/**
 * Go back to the video played before this one from the queue. The video
 * playing now goes back to the front of the queue, so Next returns to it.
 * False when there is nothing to go back to.
 */
export function playPreviousFromQueue(
  current: QueueEntry | null,
  navigate: (href: string) => void,
): boolean {
  const [previous, rest] = popHistory(readQueueHistory());
  if (!previous) return false;
  writeQueueHistory(rest);
  if (current) {
    writeWatchQueue(requeueFront(readWatchQueue(), current));
    window.dispatchEvent(
      new CustomEvent("ot:queue-requeue", {
        detail: {
          videoId: videoIdFromWatchHref(current.href) ?? undefined,
          title: current.title,
        },
      }),
    );
  }
  navigate(previous.href);
  return true;
}
