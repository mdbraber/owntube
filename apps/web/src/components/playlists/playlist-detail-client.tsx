"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ListActionsMenu } from "@/components/playlists/list-actions-menu";
import { PlaylistFormModal } from "@/components/playlists/playlist-form-modal";
import { PlaylistMemos } from "@/components/playlists/playlist-memos";
import { PlaylistTags } from "@/components/playlists/playlist-tags";
import { selectClassName } from "@/components/settings/settings-ui";
import { useSettingsPatch } from "@/components/settings/use-settings-patch";
import {
  type DraggableRowItem,
  DraggableVideoRows,
} from "@/components/videos/draggable-video-rows";
import { MemoIcon } from "@/components/videos/video-action-icons";
import { cn } from "@/lib/utils";
import type { PlaylistSort } from "@/server/playlists/items-query";
import { trpc } from "@/trpc/react";

/** Rows per page: a long playlist loads (and looks up titles) as you scroll. */
const PAGE_SIZE = 50;
/** Typing pause (ms) before the filter asks the server. */
const FILTER_DEBOUNCE_MS = 250;

const SORT_OPTIONS: { value: PlaylistSort; label: string }[] = [
  { value: "manual", label: "Manual order" },
  { value: "added_desc", label: "Recently added" },
  { value: "added_asc", label: "Oldest added first" },
  { value: "title_asc", label: "Title A–Z" },
  { value: "title_desc", label: "Title Z–A" },
];

/** `value`, once it has stopped changing for `ms`. */
function useDebounced<T>(value: T, ms: number): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return settled;
}

/**
 * A playlist's own page, channel-style: a brand-colored header with name,
 * description, count, editable tags and an Edit button, then the items as
 * the shared reorderable row list. "Memos" shows each video's memos under
 * it (an account setting, so it holds for every playlist).
 */
export function PlaylistDetailClient({ playlistId }: { playlistId: number }) {
  const utils = trpc.useUtils();
  const detailQuery = trpc.playlists.detail.useQuery({ playlistId });
  // Sorted and filtered on the server across the whole playlist; the saved
  // sort shows at once while a new choice is being saved.
  const [chosenSort, setChosenSort] = useState<PlaylistSort | null>(null);
  const sort = chosenSort ?? detailQuery.data?.sortOrder ?? "manual";
  const [filterText, setFilterText] = useState("");
  const q = useDebounced(filterText.trim(), FILTER_DEBOUNCE_MS);
  const itemsQuery = trpc.playlists.itemsPage.useInfiniteQuery(
    { playlistId, limit: PAGE_SIZE, sort, ...(q ? { q } : {}) },
    {
      enabled: detailQuery.isSuccess,
      getNextPageParam: (last) => last.nextCursor ?? undefined,
    },
  );
  const total = itemsQuery.data?.pages[0]?.total;

  const invalidate = () =>
    Promise.all([
      utils.playlists.itemsPage.invalidate({ playlistId }),
      utils.playlists.itemsDetailed.invalidate({ playlistId }),
      utils.playlists.detail.invalidate({ playlistId }),
      utils.playlists.list.invalidate(),
      utils.playlists.membership.invalidate(),
    ]);
  const reorder = trpc.playlists.reorderItems.useMutation({
    onSettled: invalidate,
  });
  const removeItem = trpc.playlists.removeItem.useMutation({
    onSettled: invalidate,
  });
  const saveSort = trpc.playlists.setSort.useMutation({
    onSettled: async () => {
      await Promise.all([
        utils.playlists.detail.invalidate({ playlistId }),
        // Home blocks, the TV and music apps follow the saved sort too.
        utils.playlists.itemsDetailed.invalidate({ playlistId }),
      ]);
      setChosenSort(null);
    },
  });
  // Drag reorder only makes sense on the whole playlist in its own order.
  const reorderable = sort === "manual" && !q;

  const [items, setItems] = useState<DraggableRowItem[]>([]);
  useEffect(() => {
    if (itemsQuery.data)
      setItems(itemsQuery.data.pages.flatMap((p) => p.items));
  }, [itemsQuery.data]);

  // The next page once the end of the list nears.
  const sentinelRef = useRef<HTMLDivElement>(null);
  const queryRef = useRef(itemsQuery);
  queryRef.current = itemsQuery;
  const hasNextPage = Boolean(itemsQuery.hasNextPage);
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-observe after each page so a sentinel still in view keeps loading.
  useEffect(() => {
    if (!hasNextPage) return;
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        const q = queryRef.current;
        if (!q.hasNextPage || q.isFetchingNextPage) return;
        void q.fetchNextPage();
      },
      { root: null, rootMargin: "600px 0px", threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasNextPage, items.length]);

  const [editOpen, setEditOpen] = useState(false);
  const detail = detailQuery.data;

  const { settings, save } = useSettingsPatch();
  const showMemos = settings?.showMemosInPlaylists ?? false;
  // Memos for the rows loaded so far (pages arrive as the list scrolls).
  const loadedIds = (itemsQuery.data?.pages.flatMap((p) => p.items) ?? [])
    .slice(0, 500)
    .map((i) => i.videoId);
  const memosQuery = trpc.memos.byVideos.useQuery(
    { videoIds: loadedIds },
    { enabled: showMemos && loadedIds.length > 0 },
  );
  const memosByVideo = new Map(
    (memosQuery.data ?? []).map((v) => [v.videoId, v.memos]),
  );

  if (detailQuery.isLoading) {
    return (
      <p className="py-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
        Loading…
      </p>
    );
  }
  if (!detail) {
    return (
      <div className="space-y-3 py-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
        <p>This playlist does not exist (or was deleted).</p>
        <Link
          href="/playlists"
          className="font-medium text-[hsl(var(--primary))] underline-offset-4 hover:underline"
        >
          Back to playlists
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Channel-style header on the standard playlist background (brand). */}
      <header className="relative overflow-hidden rounded-2xl bg-[hsl(var(--primary))] px-6 py-7 text-white sm:px-8">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/12 via-transparent to-black/25"
        />
        <div className="relative space-y-3">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-white/70">
            <Link href="/playlists" className="hover:text-white">
              Playlists
            </Link>{" "}
            · {detail.itemCount} {detail.itemCount === 1 ? "video" : "videos"}
            {detail.shareToken ? " · Shared by link" : ""}
          </p>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="m-0 max-w-2xl text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
              {detail.name}
            </h1>
            {/* Edit, then the ⋯ menu last (top right, as on every page). */}
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                aria-pressed={showMemos}
                onClick={() => void save({ showMemosInPlaylists: !showMemos })}
                title={showMemos ? "Hide memos" : "Show each video's memos"}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-semibold text-white transition",
                  showMemos
                    ? "border-white/60 bg-white/20 hover:bg-white/25"
                    : "border-white/25 bg-black/20 text-white/85 hover:bg-black/35",
                )}
              >
                <MemoIcon className="h-4 w-4" />
                Memos
              </button>
              <button
                type="button"
                onClick={() => setEditOpen(true)}
                className="rounded-full border border-white/25 bg-black/20 px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-black/35"
              >
                Edit
              </button>
              <ListActionsMenu
                source={{
                  kind: "playlist",
                  playlistId,
                  shareToken: detail.shareToken,
                }}
                videos={items.map((i) => ({
                  videoId: i.videoId,
                  title: i.videoTitle,
                  channelId: i.channelId,
                }))}
                rssFeed={{ kind: "playlist", refId: String(playlistId) }}
                buttonClassName="flex h-9 w-9 items-center justify-center rounded-full text-white/85 transition hover:bg-white/15 hover:text-white"
              />
            </div>
          </div>
          {detail.description ? (
            <p className="m-0 max-w-2xl whitespace-pre-line text-sm text-white/85">
              {detail.description}
            </p>
          ) : null}
          <PlaylistTags playlistId={playlistId} tone="dark" />
        </div>
      </header>

      {detail.itemCount > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={filterText}
            onChange={(e) => setFilterText(e.currentTarget.value)}
            placeholder="Filter by title, memo, author or #channel"
            aria-label="Filter this playlist"
            className={cn(selectClassName, "min-w-0 flex-1 px-3 sm:max-w-md")}
          />
          <select
            aria-label="Sort this playlist"
            className={selectClassName}
            value={sort}
            disabled={saveSort.isPending}
            onChange={(e) => {
              const next = e.currentTarget.value as PlaylistSort;
              setChosenSort(next);
              saveSort.mutate({ playlistId, sort: next });
            }}
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {q && total !== undefined ? (
            <span
              aria-live="polite"
              className="text-sm text-[hsl(var(--muted-foreground))]"
            >
              {total} {total === 1 ? "result" : "results"}
            </span>
          ) : null}
        </div>
      ) : null}

      {!itemsQuery.isLoading && items.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] py-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
          {q ? (
            <>
              No videos match “{q}”.{" "}
              <button
                type="button"
                onClick={() => setFilterText("")}
                className="font-medium text-[hsl(var(--primary))] underline-offset-4 hover:underline"
              >
                Clear filter
              </button>
            </>
          ) : (
            <>
              No videos yet — use <strong>Add to playlist</strong> on any video.
            </>
          )}
        </p>
      ) : (
        <DraggableVideoRows
          items={items}
          reorderable={reorderable}
          surface="playlist"
          removeLabel="Remove from playlist"
          removeDisabled={removeItem.isPending}
          onMove={(from, to) =>
            setItems((arr) => {
              const next = [...arr];
              const [m] = next.splice(from, 1);
              next.splice(to, 0, m);
              return next;
            })
          }
          // Only the loaded rows are sent; the server keeps the rest in place.
          onDrop={() => {
            setItems((current) => {
              reorder.mutate({
                playlistId,
                videoIds: current.map((i) => i.videoId),
              });
              return current;
            });
          }}
          onRemove={(videoId) => {
            setItems((arr) => arr.filter((x) => x.videoId !== videoId));
            removeItem.mutate({ playlistId, videoId });
          }}
          details={
            showMemos
              ? (videoId) => (
                  <PlaylistMemos
                    videoId={videoId}
                    memos={memosByVideo.get(videoId) ?? []}
                  />
                )
              : undefined
          }
        />
      )}

      {hasNextPage || itemsQuery.isFetchingNextPage ? (
        <div
          ref={sentinelRef}
          className="py-6 text-center text-sm text-[hsl(var(--muted-foreground))]"
        >
          Loading more…
        </div>
      ) : null}

      <PlaylistFormModal
        open={editOpen}
        onClose={() => setEditOpen(false)}
        playlist={{
          id: detail.id,
          name: detail.name,
          description: detail.description,
        }}
      />
    </div>
  );
}
