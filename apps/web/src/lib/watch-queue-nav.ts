/**
 * Previous / Next over the watch queue. The queue is consumed as it plays (a
 * video leaves the queue when it starts), so Previous needs its own memory:
 * a per-tab history of the videos played from the queue. Pure functions here;
 * storage and navigation live in components/player/watch-queue.ts.
 */

export type QueueEntry = { href: string; title: string };

/** Past this point, Previous restarts the video instead of going back. */
export const RESTART_THRESHOLD_SECONDS = 3;

/** Enough to step back through a long session; older entries drop off. */
export const QUEUE_HISTORY_MAX = 50;

/**
 * What Previous does, as on YouTube: more than a few seconds in, restart the
 * video; otherwise go back to the video played before it, if there is one.
 */
export function previousAction(
  currentTime: number,
  history: readonly QueueEntry[],
): "restart" | "back" {
  if (currentTime > RESTART_THRESHOLD_SECONDS) return "restart";
  return history.length > 0 ? "back" : "restart";
}

/** Remember `entry` as just played (most recent last), without repeats. */
export function pushHistory(
  history: readonly QueueEntry[],
  entry: QueueEntry,
): QueueEntry[] {
  const rest = history.filter((h) => h.href !== entry.href);
  return [...rest, entry].slice(-QUEUE_HISTORY_MAX);
}

/** The most recently played entry and the history without it. */
export function popHistory(
  history: readonly QueueEntry[],
): [QueueEntry | null, QueueEntry[]] {
  if (history.length === 0) return [null, []];
  return [history[history.length - 1] ?? null, history.slice(0, -1)];
}

/** `entry` at the front of the queue (moved there if already queued). */
export function requeueFront(
  queue: readonly QueueEntry[],
  entry: QueueEntry,
): QueueEntry[] {
  return [entry, ...queue.filter((q) => q.href !== entry.href)];
}

/** The queue without `href`. */
export function removeFromQueue(
  queue: readonly QueueEntry[],
  href: string,
): QueueEntry[] {
  return queue.filter((q) => q.href !== href);
}
