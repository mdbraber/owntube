"use client";

import { useEffect } from "react";
import { trpc } from "@/trpc/react";

const STORAGE_KEY = "ot:watch-queue";

/**
 * Mirrors the server-backed queue into localStorage["ot:watch-queue"] (the
 * shape the player's Up-next and the iOS widget read: [{ href, title }]). The
 * server is the source of truth; this keeps the local cache in step and fires
 * `ot:watch-queue-updated` so the iOS shell mirrors it into the App Group.
 *
 * Also listens for `ot:queue-consume` (a video played from the queue) and
 * removes it from the server queue, and for `ot:queue-requeue` (Previous puts
 * the video it leaves back) and adds it again at the front.
 */
export function QueueSync() {
  const utils = trpc.useUtils();
  const authed = trpc.auth.session.useQuery().data?.authed ?? false;
  const list = trpc.queue.list.useQuery(undefined, { enabled: authed });
  const invalidate = () =>
    Promise.all([
      utils.queue.list.invalidate(),
      utils.queue.listDetailed.invalidate(),
    ]);
  const remove = trpc.queue.remove.useMutation({ onSettled: invalidate });
  // Previous puts the video it leaves back at the front (add queues on top).
  const requeue = trpc.queue.add.useMutation({ onSettled: invalidate });

  useEffect(() => {
    if (!authed) {
      try {
        if (localStorage.getItem(STORAGE_KEY)) {
          localStorage.setItem(STORAGE_KEY, "[]");
          window.dispatchEvent(new CustomEvent("ot:watch-queue-updated"));
        }
      } catch {}
      return;
    }
    if (!list.data) return;
    try {
      const mapped = list.data.map((i) => ({ href: i.href, title: i.title }));
      const next = JSON.stringify(mapped);
      if (localStorage.getItem(STORAGE_KEY) !== next) {
        localStorage.setItem(STORAGE_KEY, next);
        window.dispatchEvent(new CustomEvent("ot:watch-queue-updated"));
      }
    } catch {}
  }, [authed, list.data]);

  useEffect(() => {
    if (!authed) return;
    function onConsume(e: Event) {
      const vid = (e as CustomEvent<{ videoId?: string }>).detail?.videoId;
      if (typeof vid === "string" && vid) remove.mutate({ videoId: vid });
    }
    function onRequeue(e: Event) {
      const d = (e as CustomEvent<{ videoId?: string; title?: string }>).detail;
      if (typeof d?.videoId === "string" && d.videoId) {
        requeue.mutate({ videoId: d.videoId, title: d.title || d.videoId });
      }
    }
    window.addEventListener("ot:queue-consume", onConsume);
    window.addEventListener("ot:queue-requeue", onRequeue);
    return () => {
      window.removeEventListener("ot:queue-consume", onConsume);
      window.removeEventListener("ot:queue-requeue", onRequeue);
    };
  }, [authed, remove, requeue]);

  return null;
}
