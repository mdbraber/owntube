"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  playFromQueue,
  readWatchQueue,
  writeWatchQueue,
} from "@/components/player/watch-queue";
import { ListActionsMenu } from "@/components/playlists/list-actions-menu";
import { Sheet } from "@/components/ui/sheet";
import { VideoThumbnailImg } from "@/components/videos/video-thumbnail-img";
import { cn } from "@/lib/utils";
import { formatDuration } from "@/lib/video-display";
import { removeFromQueue } from "@/lib/watch-queue-nav";
import { watchHref } from "@/lib/yt-routes";
import { trpc } from "@/trpc/react";

const COLLAPSED_KEY = "ot:queue-panel-collapsed";

type CurrentVideo = {
  videoId: string;
  title: string;
  channelName?: string | null;
};

/**
 * The queue on the watch page, as YouTube shows a playlist. `box` (lg and
 * up): a box in the sidebar, under the chapters, normal and cinema mode, with the
 * video playing now and what comes next; the header collapses it. `bar`
 * (below lg, where the sidebar would fall under the comments): one line
 * under the title, "Next: …", that opens the list in a bottom sheet.
 * A click plays that video (it leaves the queue, as with Next); × removes
 * one; ⋯ shares or saves the whole queue.
 */
export function WatchQueuePanel({
  current,
  variant,
  className,
}: {
  current: CurrentVideo;
  variant: "box" | "bar";
  className?: string;
}) {
  const queue = useWatchQueueItems(current.videoId);
  if (queue.items.length === 0) return null;
  return variant === "box" ? (
    <QueueBox current={current} queue={queue} className={className} />
  ) : (
    <QueueBar current={current} queue={queue} className={className} />
  );
}

function useWatchQueueItems(currentVideoId: string) {
  const utils = trpc.useUtils();
  const list = trpc.queue.listDetailed.useQuery();
  const remove = trpc.queue.remove.useMutation({
    onSettled: () =>
      Promise.all([
        utils.queue.list.invalidate(),
        utils.queue.listDetailed.invalidate(),
      ]),
  });
  // The video playing now has already left the queue; hide it if it is
  // queued again so it doesn't show twice.
  const items = (list.data ?? []).filter(
    (item) => item.videoId !== currentVideoId,
  );
  const removeItem = (videoId: string) => {
    writeWatchQueue(removeFromQueue(readWatchQueue(), watchHref(videoId)));
    utils.queue.listDetailed.setData(undefined, (old) =>
      old?.filter((x) => x.videoId !== videoId),
    );
    remove.mutate({ videoId });
  };
  return { items, removeItem, removing: remove.isPending };
}

type QueueState = ReturnType<typeof useWatchQueueItems>;

function QueueActions({ items }: { items: QueueState["items"] }) {
  return (
    <ListActionsMenu
      source={{ kind: "queue" }}
      videos={items.map((i) => ({
        videoId: i.videoId,
        title: i.videoTitle,
        channelId: i.channelId,
      }))}
    />
  );
}

function upNextLabel(count: number) {
  return `${count} ${count === 1 ? "video" : "videos"} up next`;
}

function QueueBox({
  current,
  queue,
  className,
}: {
  current: CurrentVideo;
  queue: QueueState;
  className?: string;
}) {
  const [collapsed, setCollapsed] = useState(false);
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
  const { items } = queue;

  return (
    <section
      aria-label="Queue"
      className={cn(
        "overflow-hidden rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))]",
        className,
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
              : upNextLabel(items.length)}
          </p>
        </button>
        <QueueActions items={items} />
        <button
          type="button"
          onClick={() => setCollapsedSaved(!collapsed)}
          aria-label={collapsed ? "Show queue" : "Hide queue"}
          title={collapsed ? "Show queue" : "Hide queue"}
          className="flex h-8 w-8 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
        >
          <ChevronIcon className={cn(collapsed && "rotate-180")} />
        </button>
      </header>
      {collapsed ? null : (
        <QueueList
          current={current}
          queue={queue}
          className="max-h-[26rem] overflow-y-auto pb-2"
        />
      )}
    </section>
  );
}

function QueueBar({
  current,
  queue,
  className,
}: {
  current: CurrentVideo;
  queue: QueueState;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const { items } = queue;

  return (
    <section
      aria-label="Queue"
      className={cn(
        "flex items-center gap-1 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] py-1 pr-1 pl-3",
        className,
      )}
    >
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="flex min-w-0 flex-1 items-center gap-2 py-1.5 text-left"
      >
        <div className="min-w-0 flex-1">
          <p className="m-0 truncate text-sm font-semibold">
            Next: {items[0]?.videoTitle}
          </p>
          <p className="m-0 truncate text-xs text-[hsl(var(--muted-foreground))]">
            Queue · {upNextLabel(items.length)}
          </p>
        </div>
        <ChevronIcon className="rotate-180 text-[hsl(var(--muted-foreground))]" />
      </button>
      <QueueActions items={items} />
      <Sheet open={open} onOpenChange={setOpen} title="Queue">
        <div className="px-4 pt-2 pb-2">
          <h2 className="m-0 text-lg font-bold tracking-tight">Queue</h2>
          <p className="m-0 text-xs text-[hsl(var(--muted-foreground))]">
            {upNextLabel(items.length)}
          </p>
        </div>
        <QueueList
          current={current}
          queue={queue}
          onPlay={() => setOpen(false)}
          className="pb-2"
        />
      </Sheet>
    </section>
  );
}

function QueueList({
  current,
  queue,
  onPlay,
  className,
}: {
  current: CurrentVideo;
  queue: QueueState;
  onPlay?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const currentEntry = {
    href: watchHref(current.videoId),
    title: current.title,
  };
  return (
    <ol className={cn("m-0 list-none p-0", className)}>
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
      {queue.items.map((item, idx) => (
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
              onPlay?.();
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
            disabled={queue.removing}
            onClick={() => queue.removeItem(item.videoId)}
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
  );
}

/** Points up; rotate 180° for down. */
function ChevronIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      className={cn("h-5 w-5 shrink-0 transition-transform", className)}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      aria-hidden="true"
    >
      <path d="M6 15l6-6 6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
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
