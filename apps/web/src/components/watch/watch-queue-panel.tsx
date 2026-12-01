"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import {
  playFromQueue,
  readWatchQueue,
  writeWatchQueue,
} from "@/components/player/watch-queue";
import { ListActionsMenu } from "@/components/playlists/list-actions-menu";
import { VideoThumbnailImg } from "@/components/videos/video-thumbnail-img";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/video-display";
import { removeFromQueue } from "@/lib/watch-queue-nav";
import { watchHref } from "@/lib/yt-routes";
import { trpc } from "@/trpc/react";

const COLLAPSED_KEY = "ot:queue-panel-collapsed";

/**
 * The queue beside the video, as YouTube shows a playlist: a box at the top
 * of the sidebar (normal and cinema mode) with the video playing now and
 * what comes next. A click plays that video (it leaves the queue, as with
 * Next); × removes one; ⋯ shares or saves the whole queue. The header
 * collapses the box, and the player's queue button opens and scrolls to it.
 */
export function WatchQueuePanel({
  current,
}: {
  current: { videoId: string; title: string; channelName?: string | null };
}) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const list = trpc.queue.listDetailed.useQuery();
  const remove = trpc.queue.remove.useMutation({
    onSettled: () =>
      Promise.all([
        utils.queue.list.invalidate(),
        utils.queue.listDetailed.invalidate(),
      ]),
  });
  const rootRef = useRef<HTMLElement>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [highlight, setHighlight] = useState(false);

  useEffect(() => {
    try {
      setCollapsed(window.localStorage.getItem(COLLAPSED_KEY) === "1");
    } catch {}
  }, []);
  const setCollapsedSaved = (next: boolean) => {
    setCollapsed(next);
    try {
      window.localStorage.setItem(COLLAPSED_KEY, next ? "1" : "0");
    } catch {}
  };

  // The player's queue button: open the box and bring it into view.
  useEffect(() => {
    const show = () => {
      setCollapsed(false);
      setHighlight(true);
      window.setTimeout(() => setHighlight(false), 900);
      requestAnimationFrame(() =>
        rootRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
      );
    };
    window.addEventListener("ot:show-queue-panel", show);
    return () => window.removeEventListener("ot:show-queue-panel", show);
  }, []);

  // The video playing now has already left the queue; hide it if it is
  // queued again so it doesn't show twice.
  const items = (list.data ?? []).filter(
    (item) => item.videoId !== current.videoId,
  );
  if (items.length === 0) return null;

  const currentEntry = {
    href: watchHref(current.videoId),
    title: current.title,
  };

  return (
    <section
      ref={rootRef}
      id="watch-queue-panel"
      aria-label="Queue"
      className={cn(
        "scroll-mt-20 overflow-hidden rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] transition-shadow",
        highlight && "ring-2 ring-[hsl(var(--primary)_/_0.6)]",
      )}
    >
      <header className="flex items-start gap-2 px-4 pt-3 pb-2">
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          onClick={() => setCollapsedSaved(!collapsed)}
          aria-expanded={!collapsed}
        >
          <h2 className="m-0 text-lg font-bold tracking-tight">Queue</h2>
          <p className="m-0 truncate text-xs text-[hsl(var(--muted-foreground))]">
            {collapsed
              ? `Next: ${items[0]?.videoTitle ?? ""}`
              : `${items.length} ${items.length === 1 ? "video" : "videos"} up next`}
          </p>
        </button>
        <ListActionsMenu
          source={{ kind: "queue" }}
          videos={items.map((i) => ({
            videoId: i.videoId,
            title: i.videoTitle,
            channelId: i.channelId,
          }))}
        />
        <button
          type="button"
          onClick={() => setCollapsedSaved(!collapsed)}
          aria-label={collapsed ? "Show queue" : "Hide queue"}
          title={collapsed ? "Show queue" : "Hide queue"}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
        >
          <svg
            viewBox="0 0 24 24"
            className={cn(
              "h-5 w-5 transition-transform",
              collapsed && "rotate-180",
            )}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            role="img"
            aria-label="Collapse"
          >
            <title>Collapse</title>
            <path
              d="M6 15l6-6 6 6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
      </header>

      {collapsed ? null : (
        <ol className="max-h-[26rem] overflow-y-auto pb-2">
          <li
            aria-current="true"
            className="flex items-center gap-2 bg-[hsl(var(--muted)_/_0.7)] py-1.5 pr-3 pl-1"
          >
            <span
              aria-hidden
              className="w-5 shrink-0 text-center text-[10px] text-[hsl(var(--foreground))]"
            >
              ▶
            </span>
            <QueueThumb videoId={current.videoId} />
            <div className="min-w-0 flex-1">
              <p className="m-0 line-clamp-2 text-sm font-semibold leading-snug">
                {current.title}
              </p>
              <p className="m-0 truncate text-xs text-[hsl(var(--muted-foreground))]">
                Now playing
                {current.channelName ? ` · ${current.channelName}` : ""}
              </p>
            </div>
          </li>
          {items.map((item, idx) => (
            <li
              key={item.videoId}
              className="group relative flex items-center gap-2 py-1.5 pr-3 pl-1 transition hover:bg-[hsl(var(--muted)_/_0.45)]"
            >
              <span className="w-5 shrink-0 text-center text-xs text-[hsl(var(--muted-foreground))]">
                {idx + 1}
              </span>
              <Link
                href={watchHref(item.videoId)}
                className="flex min-w-0 flex-1 items-center gap-2 after:absolute after:inset-0"
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) {
                    return; // new tab / window: leave the queue alone
                  }
                  e.preventDefault();
                  playFromQueue(
                    { href: watchHref(item.videoId), title: item.videoTitle },
                    currentEntry,
                    router.push,
                  );
                }}
              >
                <QueueThumb
                  videoId={item.videoId}
                  thumbnailUrl={item.thumbnailUrl}
                  durationSeconds={item.durationSeconds}
                />
                <div className="min-w-0 flex-1">
                  <p className="m-0 line-clamp-2 text-sm font-medium leading-snug">
                    {item.videoTitle}
                  </p>
                  <p className="m-0 truncate text-xs text-[hsl(var(--muted-foreground))]">
                    {item.channelName}
                  </p>
                </div>
              </Link>
              <button
                type="button"
                aria-label={`Remove ${item.videoTitle} from queue`}
                title="Remove from queue"
                disabled={remove.isPending}
                onClick={() => {
                  writeWatchQueue(
                    removeFromQueue(readWatchQueue(), watchHref(item.videoId)),
                  );
                  utils.queue.listDetailed.setData(undefined, (old) =>
                    old?.filter((x) => x.videoId !== item.videoId),
                  );
                  remove.mutate({ videoId: item.videoId });
                }}
                className="relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] opacity-0 transition group-hover:opacity-100 hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))] focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={2}
                  role="img"
                  aria-label="Remove"
                >
                  <title>Remove</title>
                  <path d="M6 6l12 12M18 6L6 18" strokeLinecap="round" />
                </svg>
              </button>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function QueueThumb({
  videoId,
  thumbnailUrl,
  durationSeconds,
}: {
  videoId: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
}) {
  const duration = formatDuration(durationSeconds);
  return (
    <div className="relative aspect-video w-24 shrink-0 overflow-hidden rounded-lg bg-[hsl(var(--muted))]">
      <VideoThumbnailImg
        url={thumbnailUrl}
        videoId={videoId}
        className="h-full w-full object-cover"
      />
      {duration ? (
        <span className="absolute right-1 bottom-1 rounded bg-black/80 px-1 text-[10px] font-medium text-white tabular-nums">
          {duration}
        </span>
      ) : null}
    </div>
  );
}
