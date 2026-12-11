"use client";

import Link from "next/link";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  SubscriptionTagFilter,
  type TagState,
} from "@/components/subscriptions/subscription-tag-filter";
import { Button } from "@/components/ui/button";
import { PullToRefreshHint } from "@/components/ui/pull-to-refresh-hint";
import { Sheet } from "@/components/ui/sheet";
import { useIgnoredVideos } from "@/components/videos/ignored-videos-context";
import {
  ChevronDownIcon,
  MoreIcon,
  PlaylistIcon,
  XIcon,
} from "@/components/videos/video-action-icons";
import type { VideoActionSurface } from "@/components/videos/video-action-registry";
import { VideoCard } from "@/components/videos/video-card";
import { VideoGrid } from "@/components/videos/video-grid";
import { useWatchProgressMap } from "@/components/videos/video-membership-context";
import { VideoRow } from "@/components/videos/video-row";
import { VideoThumbnailImg } from "@/components/videos/video-thumbnail-img";
import { useAutoFillColumns } from "@/hooks/use-auto-fill-columns";
import { usePullToRefresh } from "@/hooks/use-pull-to-refresh";
import {
  blockFeedFilter,
  blockFetchCount,
  blockTagLists,
  CARD_MIN_WIDTH_PX,
  DEFAULT_HOME_BLOCKS,
  HOME_BLOCK_LABEL,
  HOME_BLOCK_LAYOUT_LABEL,
  HOME_BLOCK_LAYOUTS,
  HOME_BLOCK_ROWS,
  HOME_BLOCK_SIZE_LABEL,
  HOME_BLOCK_SIZES,
  type HomeBlock,
  type HomeBlockSize,
  type HomeBlockType,
  hasTagFilter,
  homeBlockHref,
  homeBlockOption,
  homeBlockTitle,
  isScrollRow,
  isYtPlaylistBlock,
  loadsOnScroll,
  newHomeBlockId,
  newYtPlaylistBlock,
  parseYtPlaylistId,
  SECTION_OPTIONS,
  scrollsInside,
  TAG_OPTION_PREFIX,
  tagViewHref,
} from "@/lib/home-blocks";
import { cn } from "@/lib/utils";
import { formatPublishedLabel } from "@/lib/video-display";
import { watchHref } from "@/lib/yt-routes";
import type { UnifiedVideo } from "@/server/catalog/types";
import { trpc } from "@/trpc/react";

/* ------------------------------ block data ------------------------------ */

type BlockVideo = {
  videoId: string;
  title: string;
  channelId?: string | null;
  channelName?: string | null;
  channelAvatarUrl?: string | null;
  thumbnailUrl?: string | null;
  durationSeconds?: number;
  publishedText?: string;
  publishedAt?: number;
};

function toUnified(v: BlockVideo): UnifiedVideo {
  return {
    videoId: v.videoId,
    title: v.title,
    channelId: v.channelId ?? undefined,
    channelName: v.channelName ?? undefined,
    channelAvatarUrl: v.channelAvatarUrl ?? undefined,
    thumbnailUrl: v.thumbnailUrl ?? undefined,
    durationSeconds: v.durationSeconds,
    publishedText: v.publishedText,
    publishedAt: v.publishedAt,
  } as UnifiedVideo;
}

function fromUnified(v: UnifiedVideo): BlockVideo {
  return {
    videoId: v.videoId,
    title: v.title,
    channelId: v.channelId,
    channelName: v.channelName,
    channelAvatarUrl: v.channelAvatarUrl,
    thumbnailUrl: v.thumbnailUrl,
    durationSeconds: v.durationSeconds,
    publishedText: v.publishedText,
    publishedAt: v.publishedAt,
  };
}

/**
 * One horizontally scrolling row of cards (the Row layout). It runs to the end
 * of its source: while the source has more, a sentinel near the end loads the
 * next page; once it has everything, a "See all" tile closes the row.
 */
function HorizontalShelf({
  videos,
  block,
  surface,
  hasMore,
  onLoadMore,
  seeAllHref,
}: {
  videos: BlockVideo[];
  block: HomeBlock;
  surface: VideoActionSurface;
  hasMore: boolean;
  onLoadMore?: () => void;
  seeAllHref: string;
}) {
  const sentinelRef = useRef<HTMLLIElement | null>(null);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;

  useEffect(() => {
    if (!hasMore) return;
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) onLoadMoreRef.current?.();
      },
      { rootMargin: "0px 600px 0px 0px", threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [hasMore]);

  const cardWidth = CARD_MIN_WIDTH_PX[block.size];
  return (
    <ul className="-mx-1 flex w-full min-w-0 max-w-full snap-x gap-4 overflow-x-auto px-1 pb-2">
      {videos.map((v) => (
        <li
          key={v.videoId}
          className="shrink-0 snap-start"
          style={{ width: cardWidth }}
        >
          <VideoCard
            href={watchHref(v.videoId)}
            videoId={v.videoId}
            title={v.title}
            channelId={v.channelId ?? undefined}
            channelName={v.channelName ?? undefined}
            channelHref={
              v.channelId
                ? `/channel/${encodeURIComponent(v.channelId)}`
                : undefined
            }
            channelAvatarUrl={v.channelAvatarUrl ?? undefined}
            thumbnailUrl={v.thumbnailUrl ?? undefined}
            durationSeconds={v.durationSeconds}
            publishedText={v.publishedText}
            publishedAt={v.publishedAt}
            surface={surface}
          />
        </li>
      ))}
      {hasMore ? (
        <li ref={sentinelRef} aria-hidden className="w-px shrink-0" />
      ) : (
        <li className="shrink-0 snap-start" style={{ width: cardWidth / 2 }}>
          <SeeAllTile href={seeAllHref} />
        </li>
      )}
    </ul>
  );
}

/** The closing tile of a Row: the block's full page. */
function SeeAllTile({ href }: { href: string }) {
  return (
    <Link
      href={href}
      className="flex aspect-[8/9] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[hsl(var(--border))] text-sm font-semibold text-[hsl(var(--muted-foreground))] transition hover:border-[hsl(var(--primary)_/_0.5)] hover:text-[hsl(var(--primary))]"
    >
      <span className="text-2xl leading-none" aria-hidden>
        →
      </span>
      See all
    </Link>
  );
}

/**
 * Pages a cards/list block fetches beyond the first to fill its rows. Sources
 * drop videos *after* picking a page (Shorts, ignored, and watched ones when
 * hidden), so a page can come back well short; this bounds the catch-up for a
 * source that is nearly all Shorts.
 */
const MAX_FILL_PAGES = 6;

/**
 * A block that scrolls inside: as tall as its first `inView` items (the
 * block's rows), the rest a scroll away, with a fade at the bottom while
 * there's more. Nearing the end loads the next page.
 */
function BlockScrollArea({
  inView,
  hasMore,
  isFetchingMore,
  onLoadMore,
  children,
}: {
  inView: number;
  hasMore: boolean;
  isFetchingMore: boolean;
  onLoadMore?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [maxHeight, setMaxHeight] = useState<number>();
  const [atEnd, setAtEnd] = useState(false);
  const check = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const left = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAtEnd(left <= 4);
    if (left < 320 && hasMore && !isFetchingMore) onLoadMore?.();
  }, [hasMore, isFetchingMore, onLoadMore]);
  useLayoutEffect(() => {
    const el = ref.current;
    const list = el?.querySelector("ul");
    if (!el || !list) return;
    // The bottom of the lowest item in view (offsets are from `el`).
    const measure = () => {
      const items = Array.from(list.children).slice(0, inView);
      let bottom = 0;
      for (const item of items) {
        if (item instanceof HTMLElement) {
          bottom = Math.max(bottom, item.offsetTop + item.offsetHeight);
        }
      }
      if (bottom > 0) setMaxHeight(bottom);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(list);
    return () => observer.disconnect();
  }, [inView]);
  // Re-check after each render: new items or a new height change both.
  useEffect(() => {
    check();
  });
  const fade =
    "linear-gradient(to bottom, black calc(100% - 3rem), transparent)";
  return (
    <div
      ref={ref}
      onScroll={check}
      className="relative overflow-y-auto"
      style={{
        maxHeight,
        maskImage: atEnd ? undefined : fade,
        WebkitMaskImage: atEnd ? undefined : fade,
      }}
    >
      {children}
    </div>
  );
}

function VideoBlockBody({
  videos,
  block,
  surface,
  isLoading,
  hasMore = false,
  isFetchingMore = false,
  onLoadMore,
  seeAllHref,
}: {
  videos: BlockVideo[];
  block: HomeBlock;
  surface: VideoActionSurface;
  isLoading: boolean;
  /**
   * The source has more pages: a Row loads them as it's scrolled; cards and
   * lists load them while they show fewer videos than their rows hold.
   */
  hasMore?: boolean;
  /** A next page is on its way (so filling waits for it). */
  isFetchingMore?: boolean;
  onLoadMore?: () => void;
  /** Row layout: where the closing "See all" tile goes (default: the block's page). */
  seeAllHref?: string;
}) {
  // Cards render full rows only: computed columns × configured rows, so the
  // last row is never ragged regardless of viewport width. At one column a
  // "card" is just an oversized row — fall back to the compact rows layout
  // with a doubled count (similar content, phone-appropriate density).
  const grid = useAutoFillColumns(CARD_MIN_WIDTH_PX[block.size]);
  const singleColumn = grid.columns <= 1;
  const scrollRow = isScrollRow(block);
  // On phones (single column) every block renders as edge-to-edge cards — the
  // full-width thumbnail people expect on mobile, matching the feed. The block's
  // rows/cards choice applies on wider screens.
  const effectiveLayout = scrollRow
    ? "row"
    : singleColumn
      ? "cards"
      : block.layout;
  const rowCount = block.rows;
  // Scrolling inside: not on phones, where it would fight the page's scroll.
  const scrolls = scrollsInside(block) && !singleColumn;
  // What the layout shows without scrolling: whole grid rows, or the list's
  // lines.
  const inView =
    effectiveLayout === "cards"
      ? grid.columns * block.rows
      : effectiveLayout === "list"
        ? rowCount
        : 0;
  // A block that scrolls fills one row (or two lines) past that, so there is
  // something to scroll to; more loads as it's scrolled.
  const needed = scrolls
    ? inView + (effectiveLayout === "cards" ? grid.columns : 2)
    : inView;
  const fillsRef = useRef(0);
  const onLoadMoreRef = useRef(onLoadMore);
  onLoadMoreRef.current = onLoadMore;
  useEffect(() => {
    if (
      !hasMore ||
      isLoading ||
      isFetchingMore ||
      videos.length >= needed ||
      fillsRef.current >= MAX_FILL_PAGES
    ) {
      return;
    }
    fillsRef.current += 1;
    onLoadMoreRef.current?.();
  }, [hasMore, isLoading, isFetchingMore, videos.length, needed]);
  if (isLoading && videos.length === 0) {
    return (
      <p className="py-4 text-sm text-[hsl(var(--muted-foreground))]">
        Loading…
      </p>
    );
  }
  if (videos.length === 0) {
    return (
      <p className="rounded-[var(--radius-card)] border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] py-8 text-center text-sm text-[hsl(var(--muted-foreground))]">
        Nothing here yet.
      </p>
    );
  }
  if (effectiveLayout === "row") {
    return (
      <HorizontalShelf
        videos={videos}
        block={block}
        surface={surface}
        hasMore={hasMore}
        onLoadMore={onLoadMore}
        seeAllHref={seeAllHref ?? homeBlockHref(block)}
      />
    );
  }
  const scrollArea = (content: ReactNode) =>
    scrolls ? (
      <BlockScrollArea
        inView={inView}
        hasMore={hasMore}
        isFetchingMore={isFetchingMore}
        onLoadMore={onLoadMore}
      >
        {content}
      </BlockScrollArea>
    ) : (
      content
    );
  if (effectiveLayout === "cards") {
    return (
      <div ref={grid.ref}>
        {scrollArea(
          <VideoGrid
            videos={(scrolls ? videos : videos.slice(0, inView)).map(toUnified)}
            size="large"
            minColumnWidthPx={CARD_MIN_WIDTH_PX[block.size]}
            enableSwipe
            surface={surface}
          />,
        )}
      </div>
    );
  }
  return scrollArea(
    <ul ref={grid.ref} className="space-y-1">
      {(scrolls ? videos : videos.slice(0, rowCount)).map((v) => (
        <li key={v.videoId}>
          <VideoRow
            videoId={v.videoId}
            title={v.title}
            channelId={v.channelId}
            channelName={v.channelName}
            thumbnailUrl={v.thumbnailUrl}
            durationSeconds={v.durationSeconds}
            meta={
              formatPublishedLabel(v.publishedText, v.publishedAt) ?? undefined
            }
            surface={surface}
            size={singleColumn ? "sm" : block.size}
            enableSwipe
          />
        </li>
      ))}
    </ul>,
  );
}

/**
 * Tag filters for a subscriptions block, stored in the options record as
 * `tag:<name>` keys — true = include ("only these"), false = exclude, absent
 * = off. Mirrors the tri-state filter on the subscriptions page.
 */
function blockTagState(block: HomeBlock, tag: string): TagState {
  const value = block.options?.[`${TAG_OPTION_PREFIX}${tag}`];
  if (value === true) return "include";
  if (value === false) return "exclude";
  return "off";
}

/** Drops completed videos when the block's hide-finished option is on. */
function useHideFinished(block: HomeBlock, videos: BlockVideo[]): BlockVideo[] {
  const progressMap = useWatchProgressMap();
  if (!homeBlockOption(block, "hideFinished")) return videos;
  return videos.filter((v) => {
    const p = progressMap.get(v.videoId);
    // YouTube-style: near-finished (≥90%) counts as watched.
    return !p || (!p.completed && p.fraction < 0.9);
  });
}

function SubscriptionsBlockBody({
  block,
  pageSize,
  seeAllHref,
}: {
  block: HomeBlock;
  /** Videos per fetch; defaults to what the block shows (over-fetched). */
  pageSize?: number;
  /** Row layout: the closing tile's link (default: the block's page). */
  seeAllHref?: string;
}) {
  const hideIgnored = homeBlockOption(block, "hideIgnored");
  // Server-fetched pages already exclude ignored videos; this also drops the
  // ones ignored *this session*, so pressing Ignore removes the card at once
  // instead of leaving it until the next refetch.
  const { sessionIgnored } = useIgnoredVideos();
  // Over-fetch: the feed strips shorts/restricted *after* the limit, so a
  // page of exactly `limit` often arrives short. Infinite so the scrollable
  // shelf can keep pulling pages.
  const query = trpc.subscriptions.mergedFeedInfinite.useInfiniteQuery(
    {
      limit: pageSize ?? Math.min(48, Math.max(8, blockFetchCount(block) * 2)),
      ...blockFeedFilter(block),
      hideShorts: homeBlockOption(block, "hideShorts"),
      hideIgnored,
    },
    { getNextPageParam: (last) => last.nextCursor ?? undefined },
  );
  const fetched = (query.data?.pages.flatMap((p) => p.videos) ??
    []) as BlockVideo[];
  const videos = useHideFinished(
    block,
    hideIgnored
      ? fetched.filter((v) => !sessionIgnored.has(v.videoId))
      : fetched,
  );
  const scrollable = loadsOnScroll(block);
  return (
    <VideoBlockBody
      videos={scrollable ? videos : videos.slice(0, blockFetchCount(block))}
      block={block}
      surface="subscriptions"
      isLoading={query.isPending}
      hasMore={query.hasNextPage}
      isFetchingMore={query.isFetchingNextPage}
      onLoadMore={() => {
        if (!query.isFetchingNextPage) void query.fetchNextPage();
      }}
      seeAllHref={seeAllHref}
    />
  );
}

/**
 * One tag's subscription uploads as a scrollable row (Subscriptions > By
 * tag): a Home subscriptions block filtered to the tag, so cards, actions and
 * paging behave exactly as there. It fetches a screenful at a time; the row's
 * end sentinel pulls the next page as it is scrolled sideways.
 */
export function SubscriptionTagShelf({
  tag,
  size,
  hideWatched,
  hideShorts,
  hideIgnored,
}: {
  tag: string;
  size: HomeBlockSize;
  hideWatched: boolean;
  hideShorts: boolean;
  hideIgnored: boolean;
}) {
  const block = useMemo<HomeBlock>(
    () => ({
      id: `by-tag:${tag}`,
      type: "subscriptions",
      limit: 16,
      rows: 1,
      layout: "row",
      size,
      options: {
        hideFinished: hideWatched,
        hideShorts,
        hideIgnored,
        [`${TAG_OPTION_PREFIX}${tag}`]: true,
      },
    }),
    [tag, size, hideWatched, hideShorts, hideIgnored],
  );
  return (
    <SubscriptionsBlockBody
      block={block}
      pageSize={TAG_SHELF_PAGE}
      seeAllHref={tagViewHref({ includeTags: [tag] })}
    />
  );
}

/**
 * Videos per By-tag row fetch: a phone shows ~1.5 cards, a desktop ~5, so a
 * dozen covers the first screen with room to swipe before the next page.
 */
const TAG_SHELF_PAGE = 12;

/** The personalized recommendation feed (same source as /recommended). */
function RecommendedBlockBody({ block }: { block: HomeBlock }) {
  const settings = trpc.settings.get.useQuery();
  const region = settings.data?.trendingRegion ?? "US";
  const scrollable = loadsOnScroll(block);
  const query = trpc.feed.home.useInfiniteQuery(
    {
      region,
      pageSize: Math.min(48, Math.max(12, blockFetchCount(block))),
    },
    {
      initialCursor: 0,
      getNextPageParam: (last, all) => {
        if (!last.hasMore || last.videos.length === 0) return undefined;
        return all.reduce((n, p) => n + p.videos.length, 0);
      },
    },
  );
  const seen = new Set<string>();
  const videos: BlockVideo[] = [];
  for (const v of query.data?.pages.flatMap((p) => p.videos) ?? []) {
    if (seen.has(v.videoId)) continue;
    seen.add(v.videoId);
    videos.push(fromUnified(v));
  }
  return (
    <VideoBlockBody
      videos={scrollable ? videos : videos.slice(0, blockFetchCount(block))}
      block={block}
      surface="feed"
      isLoading={query.isPending}
      hasMore={query.hasNextPage}
      isFetchingMore={query.isFetchingNextPage}
      onLoadMore={() => {
        if (!query.isFetchingNextPage) void query.fetchNextPage();
      }}
    />
  );
}

/** YouTube's Live page (same source as /live). */
function ExploreBlockBody({ block }: { block: HomeBlock }) {
  const query = trpc.live.list.useQuery({ limit: 60 });
  const videos: BlockVideo[] = (query.data?.videos ?? []).map(fromUnified);
  return (
    <VideoBlockBody
      videos={
        loadsOnScroll(block) ? videos : videos.slice(0, blockFetchCount(block))
      }
      block={block}
      surface="feed"
      isLoading={query.isPending}
    />
  );
}

/** History pages a Row grows by as it's scrolled (the API caps one at 100). */
const HISTORY_ROW_STEP = 24;
const HISTORY_ROW_MAX = 100;

function HistoryBlockBody({ block }: { block: HomeBlock }) {
  // The block's own value for the shared option definition — independent of
  // the History page's filter.
  // A Row widens its one page as it's scrolled (keeping what's shown while
  // the bigger page loads); past the cap, "See all" opens the History page.
  const scrollable = loadsOnScroll(block);
  const [rowPageSize, setRowPageSize] = useState(HISTORY_ROW_STEP);
  const pageSize = scrollable
    ? rowPageSize
    : Math.min(24, blockFetchCount(block));
  const query = trpc.history.list.useQuery(
    {
      page: 1,
      pageSize,
      hideWatched: homeBlockOption(block, "hideCompleted"),
    },
    { placeholderData: (prev) => prev },
  );
  const videos: BlockVideo[] = (query.data ?? []).map((item) => ({
    videoId: item.videoId,
    title: item.videoTitle ?? item.videoId,
    channelId: item.channelId,
    channelName: item.channelName,
    channelAvatarUrl: item.channelAvatarUrl,
    thumbnailUrl: item.thumbnailUrl,
    durationSeconds:
      item.videoDurationSeconds > 0 ? item.videoDurationSeconds : undefined,
  }));
  return (
    <VideoBlockBody
      videos={videos}
      block={block}
      surface="history"
      isLoading={query.isPending}
      hasMore={
        scrollable &&
        (query.data?.length ?? 0) >= pageSize &&
        pageSize < HISTORY_ROW_MAX
      }
      onLoadMore={() => {
        if (!query.isFetching)
          setRowPageSize((n) =>
            Math.min(HISTORY_ROW_MAX, n + HISTORY_ROW_STEP),
          );
      }}
    />
  );
}

function QueueBlockBody({ block }: { block: HomeBlock }) {
  const query = trpc.queue.listDetailed.useQuery();
  const videos: BlockVideo[] = (query.data ?? [])
    .slice(0, loadsOnScroll(block) ? undefined : blockFetchCount(block))
    .map((item) => ({
      videoId: item.videoId,
      title: item.videoTitle,
      channelId: item.channelId,
      channelName: item.channelName,
      channelAvatarUrl: item.channelAvatarUrl,
      thumbnailUrl: item.thumbnailUrl,
      durationSeconds: item.durationSeconds,
    }));
  const visible = useHideFinished(block, videos);
  return (
    <VideoBlockBody
      videos={visible}
      block={block}
      surface="queue"
      isLoading={query.isPending}
    />
  );
}

function SavedBlockBody({ block }: { block: HomeBlock }) {
  const query = trpc.interactions.listSaved.useQuery();
  const videos: BlockVideo[] = (query.data ?? [])
    .slice(0, loadsOnScroll(block) ? undefined : blockFetchCount(block))
    .map((item) => ({
      videoId: item.videoId,
      title: item.videoTitle,
      channelId: item.channelId,
      channelName: item.channelName,
      channelAvatarUrl: item.channelAvatarUrl,
      thumbnailUrl: item.thumbnailUrl,
      durationSeconds: item.durationSeconds,
    }));
  const visible = useHideFinished(block, videos);
  return (
    <VideoBlockBody
      videos={visible}
      block={block}
      surface="saved"
      isLoading={query.isPending}
    />
  );
}

function PlaylistBlockBody({ block }: { block: HomeBlock }) {
  const playlistId = block.playlistId ?? 0;
  const scrollable = loadsOnScroll(block);
  const wanted = blockFetchCount(block);
  // A playlist can hold hundreds of videos: fetch (and look up) a page at a
  // time — over-fetched, since Hide finished may drop some — not all of it.
  const pageSize = Math.min(48, Math.max(8, wanted * 2));
  const query = trpc.playlists.itemsDetailed.useInfiniteQuery(
    { playlistId, limit: pageSize },
    {
      enabled: playlistId > 0,
      initialCursor: 0,
      getNextPageParam: (last, pages) =>
        last.length < pageSize
          ? undefined
          : pages.reduce((n, p) => n + p.length, 0),
    },
  );
  const fetched: BlockVideo[] = (query.data?.pages.flat() ?? []).map(
    (item) => ({
      videoId: item.videoId,
      title: item.videoTitle,
      channelId: item.channelId,
      channelName: item.channelName,
      channelAvatarUrl: item.channelAvatarUrl,
      thumbnailUrl: item.thumbnailUrl,
      durationSeconds: item.durationSeconds,
    }),
  );
  const visible = useHideFinished(block, fetched);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  return (
    <VideoBlockBody
      videos={scrollable ? visible : visible.slice(0, wanted)}
      block={block}
      surface="playlist"
      isLoading={query.isPending && playlistId > 0}
      hasMore={hasNextPage}
      isFetchingMore={isFetchingNextPage}
      onLoadMore={() => {
        if (!isFetchingNextPage) void fetchNextPage();
      }}
    />
  );
}

/** Pages a YouTube playlist block is cached for (the gateway caches 30 min). */
const YT_PLAYLIST_STALE_MS = 10 * 60_000;

/**
 * A public YouTube playlist's videos, a page (~100) at a time: the Row pulls
 * the next page as it's scrolled, cards and lists page on only while hiding
 * watched videos leaves them short.
 */
function useYtPlaylistPages(ytPlaylistId: string | undefined) {
  return trpc.channel.ytPlaylist.useInfiniteQuery(
    { playlistId: ytPlaylistId ?? "" },
    {
      enabled: Boolean(ytPlaylistId),
      staleTime: YT_PLAYLIST_STALE_MS,
      retry: 1,
      getNextPageParam: (last) =>
        last.videos.length > 0 ? (last.continuation ?? undefined) : undefined,
    },
  );
}

function YtPlaylistBlockBody({ block }: { block: HomeBlock }) {
  const scrollable = loadsOnScroll(block);
  const wanted = blockFetchCount(block);
  const query = useYtPlaylistPages(block.ytPlaylistId);
  const seen = new Set<string>();
  const fetched: BlockVideo[] = [];
  for (const v of query.data?.pages.flatMap((p) => p.videos) ?? []) {
    if (seen.has(v.videoId)) continue;
    seen.add(v.videoId);
    fetched.push(fromUnified(v));
  }
  const visible = useHideFinished(block, fetched);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  if (query.isError) {
    return (
      <p className="rounded-[var(--radius-card)] border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] py-8 text-center text-sm text-[hsl(var(--muted-foreground))]">
        Could not load this playlist. Try again later.
      </p>
    );
  }
  return (
    <VideoBlockBody
      videos={scrollable ? visible : visible.slice(0, wanted)}
      block={block}
      surface="feed"
      isLoading={query.isPending}
      hasMore={hasNextPage}
      isFetchingMore={isFetchingNextPage}
      onLoadMore={() => {
        if (!isFetchingNextPage) void fetchNextPage();
      }}
    />
  );
}

/** The playlists overview as a block: collage tiles (cards, row) or a list. */
function PlaylistsBlockBody({ block }: { block: HomeBlock }) {
  const query = trpc.playlists.list.useQuery();
  const grid = useAutoFillColumns(CARD_MIN_WIDTH_PX[block.size], 16);
  const singleColumn = grid.columns <= 1;
  const asRow = block.layout === "row";
  const asCards = block.layout === "cards" && !singleColumn;
  const playlists = (query.data ?? []).slice(
    0,
    asRow
      ? undefined
      : block.layout === "cards"
        ? singleColumn
          ? block.rows * 2
          : grid.columns * block.rows
        : block.rows,
  );
  if (query.isPending) {
    return (
      <p className="py-4 text-sm text-[hsl(var(--muted-foreground))]">
        Loading…
      </p>
    );
  }
  if (playlists.length === 0) {
    return (
      <p className="rounded-[var(--radius-card)] border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] py-8 text-center text-sm text-[hsl(var(--muted-foreground))]">
        No playlists yet.
      </p>
    );
  }

  const collage = (p: (typeof playlists)[number], compact: boolean) => (
    <div
      className={cn(
        "relative aspect-video shrink-0 overflow-hidden rounded-xl bg-[hsl(var(--muted))]",
        compact ? "w-[12.75rem] sm:w-60" : "w-full",
      )}
    >
      {p.previewVideoIds.length > 0 ? (
        <div className="grid h-full w-full grid-cols-2 grid-rows-2 gap-px">
          {[0, 1, 2, 3].map((slot) => {
            const videoId = p.previewVideoIds[slot];
            return videoId ? (
              <VideoThumbnailImg
                key={videoId}
                videoId={videoId}
                className="h-full w-full object-cover"
                loading="lazy"
              />
            ) : (
              <span
                key={`empty-${slot}`}
                className="block h-full w-full bg-[hsl(var(--muted))]"
              />
            );
          })}
        </div>
      ) : (
        <div className="flex h-full w-full items-center justify-center text-[hsl(var(--muted-foreground))]">
          <PlaylistIcon className="h-8 w-8" />
        </div>
      )}
      <span className="absolute bottom-1 right-1 z-10 rounded-md bg-black/78 px-1.5 py-px font-mono text-[10px] font-semibold text-white">
        {p.itemCount} {p.itemCount === 1 ? "video" : "videos"}
      </span>
    </div>
  );

  const tile = (p: (typeof playlists)[number]) => (
    <Link href={`/playlists/${p.id}`} className="block">
      {collage(p, false)}
      <p className="mt-2 line-clamp-1 text-[15px] font-semibold leading-snug tracking-tight transition group-hover:text-[hsl(var(--primary))]">
        {p.name}
      </p>
    </Link>
  );

  if (asRow) {
    const width = CARD_MIN_WIDTH_PX[block.size];
    return (
      <ul
        ref={grid.ref}
        className="-mx-1 flex w-full min-w-0 max-w-full snap-x gap-4 overflow-x-auto px-1 pb-2"
      >
        {playlists.map((p) => (
          <li
            key={p.id}
            className="group shrink-0 snap-start"
            style={{ width }}
          >
            {tile(p)}
          </li>
        ))}
        <li className="shrink-0 snap-start" style={{ width: width / 2 }}>
          <SeeAllTile href="/playlists" />
        </li>
      </ul>
    );
  }
  if (asCards) {
    return (
      <ul
        ref={grid.ref}
        className="grid gap-x-4 gap-y-6"
        style={{
          gridTemplateColumns: `repeat(auto-fill, minmax(min(100%, ${CARD_MIN_WIDTH_PX[block.size]}px), 1fr))`,
        }}
      >
        {playlists.map((p) => (
          <li key={p.id} className="group">
            {tile(p)}
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul ref={grid.ref} className="space-y-1">
      {playlists.map((p) => (
        <li key={p.id}>
          <Link
            href={`/playlists/${p.id}`}
            className="group flex items-center gap-3 rounded-[var(--radius-card)] p-2 transition hover:bg-[hsl(var(--muted)_/_0.45)]"
          >
            {collage(p, true)}
            <p className="m-0 line-clamp-2 min-w-0 flex-1 text-[15px] font-semibold leading-snug tracking-tight transition group-hover:text-[hsl(var(--primary))]">
              {p.name}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function BlockBody({ block }: { block: HomeBlock }) {
  switch (block.type) {
    case "subscriptions":
    case "favorites":
    case "tag":
      return <SubscriptionsBlockBody block={block} />;
    case "recommended":
      return <RecommendedBlockBody block={block} />;
    case "explore":
      return <ExploreBlockBody block={block} />;
    case "history":
      return <HistoryBlockBody block={block} />;
    case "queue":
      return <QueueBlockBody block={block} />;
    case "saved":
      return <SavedBlockBody block={block} />;
    case "playlists":
      return <PlaylistsBlockBody block={block} />;
    case "playlist":
      return isYtPlaylistBlock(block) ? (
        <YtPlaylistBlockBody block={block} />
      ) : (
        <PlaylistBlockBody block={block} />
      );
  }
}

/* ------------------------------ block chrome ----------------------------- */

function BlockHeading({ block }: { block: HomeBlock }) {
  const isYt = isYtPlaylistBlock(block);
  const localName = trpc.playlists.list
    .useQuery(undefined, {
      enabled: block.type === "playlist" && !isYt,
    })
    .data?.find((p) => p.id === block.playlistId)?.name;
  // Same query (and cache entry) as the block body.
  const ytName =
    useYtPlaylistPages(isYt ? block.ytPlaylistId : undefined).data?.pages[0]
      ?.title || undefined;
  const label = homeBlockTitle(block, isYt ? ytName : localName);
  return (
    <Link
      href={homeBlockHref(block)}
      className="group/h inline-flex min-w-0 items-center text-[hsl(var(--primary))]"
    >
      <h2 className="m-0 text-2xl font-extrabold leading-tight tracking-tight transition group-hover/h:opacity-80">
        {label}
      </h2>
    </Link>
  );
}

/**
 * Read-only recap of a subscriptions block's tag filter, shown under the
 * header — only the tags explicitly included (✓) or excluded (✕), never the
 * full tag list, so a scoped block announces what it's scoped to at a glance.
 */
function SubscriptionTagsSummary({ block }: { block: HomeBlock }) {
  const { includeTags, excludeTags } = blockTagLists(block);
  if (!includeTags && !excludeTags) return null;
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {(includeTags ?? []).map((tag) => (
        <span
          key={`inc-${tag}`}
          className="inline-flex items-center gap-1 rounded-full border border-transparent bg-[hsl(var(--primary))] px-2.5 py-0.5 text-xs font-medium text-[hsl(var(--primary-foreground))]"
        >
          <span aria-hidden>✓</span>#{tag}
        </span>
      ))}
      {(excludeTags ?? []).map((tag) => (
        <span
          key={`exc-${tag}`}
          className="inline-flex items-center gap-1 rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.5)] px-2.5 py-0.5 text-xs font-medium text-[hsl(var(--muted-foreground))] line-through"
        >
          <span aria-hidden>✕</span>#{tag}
        </span>
      ))}
    </div>
  );
}

/**
 * Heading override for a tag or playlist block. Saved on blur / Enter rather than per
 * keystroke, since every patch persists the whole home layout.
 */
function BlockTitleField({
  block,
  onPatch,
}: {
  block: HomeBlock;
  onPatch: (patch: Partial<HomeBlock>) => void;
}) {
  const [value, setValue] = useState(block.title ?? "");
  useEffect(() => setValue(block.title ?? ""), [block.title]);
  const commit = () => {
    const next = value.trim().slice(0, 60);
    if (next !== (block.title ?? "")) onPatch({ title: next || undefined });
  };
  return (
    <label className="block px-2.5 pb-2 pt-1.5">
      <span className="pb-1 text-xs font-medium text-[hsl(var(--muted-foreground))]">
        Title
      </span>
      <input
        type="text"
        value={value}
        maxLength={60}
        placeholder={homeBlockTitle({ ...block, title: undefined })}
        className="mt-1 w-full rounded-lg border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-2.5 py-1.5 text-sm"
        onChange={(e) => setValue(e.currentTarget.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === "Enter") e.currentTarget.blur();
        }}
      />
    </label>
  );
}

/**
 * Per-block options behind a dot menu (edit mode) — options live in the
 * shared sectionPrefs "base", so the section's own page stays in sync.
 */
function BlockOptionsBody({
  block,
  onPatch,
  active,
}: {
  block: HomeBlock;
  onPatch: (patch: Partial<HomeBlock>) => void;
  /** Gates the tags query so closed menus/sheets don't fetch. */
  active: boolean;
}) {
  const defs = SECTION_OPTIONS[block.type] ?? [];
  const withTags = hasTagFilter(block.type);
  const allTags = trpc.channelTags.listAll.useQuery(undefined, {
    enabled: active && withTags,
  });

  const cycleTag = (tag: string) => {
    const key = `${TAG_OPTION_PREFIX}${tag}`;
    const state = blockTagState(block, tag);
    const next = { ...block.options };
    if (state === "off") next[key] = true;
    else if (state === "include") next[key] = false;
    else delete next[key];
    onPatch({ options: next });
  };

  const setAllTags = (state: "off" | "exclude") => {
    const next = { ...block.options };
    for (const key of Object.keys(next)) {
      if (key.startsWith(TAG_OPTION_PREFIX)) delete next[key];
    }
    if (state === "exclude") {
      for (const { tag } of allTags.data ?? []) {
        next[`${TAG_OPTION_PREFIX}${tag}`] = false;
      }
    }
    onPatch({ options: next });
  };

  return (
    <>
      {block.type === "tag" || block.type === "playlist" ? (
        <BlockTitleField block={block} onPatch={onPatch} />
      ) : null}
      {defs.map((def) => (
        <label
          key={def.key}
          className="flex cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 transition hover:bg-[hsl(var(--muted)_/_0.65)]"
        >
          <input
            type="checkbox"
            className="h-4 w-4 accent-[hsl(var(--primary))]"
            checked={homeBlockOption(block, def.key)}
            onChange={(e) =>
              onPatch({
                options: {
                  ...block.options,
                  [def.key]: e.currentTarget.checked,
                },
              })
            }
          />
          {def.label}
        </label>
      ))}
      {withTags && (allTags.data ?? []).length > 0 ? (
        <div
          className={cn(
            "px-2.5 py-2",
            defs.length > 0 &&
              "mt-1 border-t border-[hsl(var(--border))] pt-2.5",
          )}
        >
          <SubscriptionTagFilter
            tags={allTags.data ?? []}
            stateFor={(tag) => blockTagState(block, tag)}
            onCycle={cycleTag}
            onShowAll={() => setAllTags("off")}
            onHideAll={() => setAllTags("exclude")}
          />
        </div>
      ) : null}
    </>
  );
}

function BlockOptionsMenu({
  block,
  onPatch,
}: {
  block: HomeBlock;
  onPatch: (patch: Partial<HomeBlock>) => void;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const defs = SECTION_OPTIONS[block.type] ?? [];
  const withTags = hasTagFilter(block.type);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  if (defs.length === 0 && !withTags) return null;

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="flex h-7 w-7 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
        title="Block options"
        aria-label="Block options"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <MoreIcon className="h-4 w-4" />
      </button>
      {open ? (
        <div
          role="menu"
          className="absolute right-0 top-full z-40 mt-1 w-72 max-w-[85vw] rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-1.5 text-sm shadow-lg"
        >
          <BlockOptionsBody block={block} onPatch={onPatch} active={open} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * Mobile replacement for the inline block edit controls: the size/layout/rows
 * pills plus the options popover don't fit a phone-width header row, so a
 * single trigger opens everything in a bottom sheet (same pattern as the
 * account sheet).
 */
function BlockEditSheet({
  block,
  onPatch,
  onRemove,
}: {
  block: HomeBlock;
  onPatch: (patch: Partial<HomeBlock>) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);

  const pillRow = (
    label: string,
    content: React.ReactNode,
  ): React.ReactNode => (
    <div>
      <div className="pb-1.5 text-xs font-medium text-[hsl(var(--muted-foreground))]">
        {label}
      </div>
      <div className="flex w-fit overflow-hidden rounded-full border border-[hsl(var(--border))] text-xs font-medium">
        {content}
      </div>
    </div>
  );

  return (
    <div className="sm:hidden">
      <button
        type="button"
        className="flex h-7 w-7 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
        title="Edit block"
        aria-label="Edit block"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        <MoreIcon className="h-4 w-4" />
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="Edit block">
        <div className="px-4 pb-1 pt-2 text-sm font-semibold">
          {homeBlockTitle(block)}
        </div>

        <div className="space-y-3 px-4 py-2">
          {pillRow(
            "Item size",
            HOME_BLOCK_SIZES.map((size) => (
              <button
                key={size}
                type="button"
                aria-pressed={block.size === size}
                className={cn(
                  "px-3 py-1.5 transition",
                  block.size === size
                    ? "bg-[hsl(var(--primary))] text-white"
                    : "text-[hsl(var(--muted-foreground))]",
                )}
                onClick={() => onPatch({ size })}
              >
                {HOME_BLOCK_SIZE_LABEL[size]}
              </button>
            )),
          )}
          {pillRow(
            "Layout",
            HOME_BLOCK_LAYOUTS.map((layout) => (
              <button
                key={layout}
                type="button"
                aria-pressed={block.layout === layout}
                className={cn(
                  "px-3 py-1.5 transition",
                  block.layout === layout
                    ? "bg-[hsl(var(--primary))] text-white"
                    : "text-[hsl(var(--muted-foreground))]",
                )}
                onClick={() => onPatch({ layout })}
              >
                {HOME_BLOCK_LAYOUT_LABEL[layout]}
              </button>
            )),
          )}
          {/* A Row runs to the end of its source: no count. */}
          {block.layout !== "row" &&
            pillRow(
              "Rows",
              HOME_BLOCK_ROWS.map((n) => (
                <button
                  key={n}
                  type="button"
                  aria-pressed={block.rows === n}
                  className={cn(
                    "px-3 py-1.5 transition",
                    block.rows === n
                      ? "bg-[hsl(var(--primary))] text-white"
                      : "text-[hsl(var(--muted-foreground))]",
                  )}
                  onClick={() => onPatch({ rows: n })}
                >
                  {n}
                </button>
              )),
            )}
          {/* Scroll inside for more (wider screens; phones show the rows). */}
          {block.layout !== "row" &&
            pillRow(
              "Scroll",
              [false, true].map((on) => (
                <button
                  key={String(on)}
                  type="button"
                  aria-pressed={(block.scroll === true) === on}
                  className={cn(
                    "px-3 py-1.5 transition",
                    (block.scroll === true) === on
                      ? "bg-[hsl(var(--primary))] text-white"
                      : "text-[hsl(var(--muted-foreground))]",
                  )}
                  onClick={() => onPatch({ scroll: on || undefined })}
                >
                  {on ? "On" : "Off"}
                </button>
              )),
            )}
        </div>

        <div className="mx-2.5 border-t border-[hsl(var(--border))] py-1.5">
          <BlockOptionsBody block={block} onPatch={onPatch} active={open} />
        </div>

        <div className="mx-2.5 border-t border-[hsl(var(--border))] pt-1.5">
          <button
            type="button"
            className="w-full rounded-lg px-2.5 py-2.5 text-left text-sm font-medium text-red-500 transition hover:bg-[hsl(var(--muted)_/_0.65)]"
            onClick={() => {
              setOpen(false);
              onRemove();
            }}
          >
            Remove block
          </button>
        </div>
      </Sheet>
    </div>
  );
}

/* ----------------------------- add-block menu ---------------------------- */

const ADDABLE_TYPES: Exclude<HomeBlockType, "playlist" | "tag">[] = [
  "subscriptions",
  "favorites",
  "recommended",
  "explore",
  "history",
  "queue",
  "saved",
  "playlists",
];

/** Add-block menu entry: paste a YouTube playlist link (or id). */
function YtPlaylistField({ onAdd }: { onAdd: (ytPlaylistId: string) => void }) {
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const submit = () => {
    const id = parseYtPlaylistId(value);
    if (!id) {
      setInvalid(true);
      return;
    }
    setValue("");
    setInvalid(false);
    onAdd(id);
  };
  return (
    <form
      className="border-t border-[hsl(var(--border))] px-3 pb-2 pt-2"
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
    >
      <label
        htmlFor="add-yt-playlist"
        className="block pb-1 font-mono text-[10px] font-semibold uppercase tracking-widest text-[hsl(var(--muted-foreground))]"
      >
        YouTube playlist
      </label>
      <div className="flex gap-1.5">
        <input
          id="add-yt-playlist"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          value={value}
          placeholder="Playlist link or ID"
          aria-invalid={invalid || undefined}
          className={cn(
            "min-w-0 flex-1 rounded-lg border bg-[hsl(var(--card))] px-2 py-1 text-sm",
            invalid ? "border-red-500" : "border-[hsl(var(--border))]",
          )}
          onChange={(e) => {
            setValue(e.currentTarget.value);
            setInvalid(false);
          }}
        />
        <Button type="submit" size="sm" disabled={!value.trim()}>
          Add
        </Button>
      </div>
      {invalid ? (
        <p className="m-0 pt-1 text-xs text-red-500">
          That doesn't look like a playlist link.
        </p>
      ) : null}
    </form>
  );
}

function AddBlockMenu({ onAdd }: { onAdd: (block: HomeBlock) => void }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const playlists = trpc.playlists.list.useQuery(undefined, { enabled: open });
  const tags = trpc.channelTags.listAll.useQuery(undefined, { enabled: open });

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const add = (type: HomeBlockType, playlistId?: number, tag?: string) => {
    onAdd({
      id: newHomeBlockId(),
      type,
      playlistId,
      options: tag ? { [`${TAG_OPTION_PREFIX}${tag}`]: true } : undefined,
      limit: type === "playlists" ? 4 : 8,
      rows: type === "playlists" ? 1 : 2,
      layout: "cards",
      size: "md",
    });
    setOpen(false);
  };

  return (
    <div ref={rootRef} className="relative">
      <Button
        type="button"
        size="sm"
        variant="outline"
        className="rounded-full"
        onClick={() => setOpen((o) => !o)}
      >
        Add block
      </Button>
      {open ? (
        <div
          role="menu"
          className="absolute bottom-full left-1/2 z-40 mb-2 max-h-80 w-60 -translate-x-1/2 overflow-y-auto rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] py-1 text-sm shadow-lg"
        >
          {ADDABLE_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              role="menuitem"
              className="flex w-full items-center px-3 py-2 text-left transition hover:bg-[hsl(var(--muted)_/_0.65)]"
              onClick={() => add(type)}
            >
              {HOME_BLOCK_LABEL[type]}
            </button>
          ))}
          {(tags.data ?? []).length > 0 ? (
            <>
              <p className="border-t border-[hsl(var(--border))] px-3 pb-1 pt-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-[hsl(var(--muted-foreground))]">
                Channels tagged
              </p>
              {(tags.data ?? []).map(({ tag, count }) => (
                <button
                  key={tag}
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-[hsl(var(--muted)_/_0.65)]"
                  onClick={() => add("tag", undefined, tag)}
                >
                  <span className="min-w-0 flex-1 truncate">#{tag}</span>
                  <span className="text-xs text-[hsl(var(--muted-foreground))]">
                    {count}
                  </span>
                </button>
              ))}
            </>
          ) : null}
          <YtPlaylistField
            onAdd={(ytPlaylistId) => {
              onAdd(newYtPlaylistBlock(ytPlaylistId));
              setOpen(false);
            }}
          />
          {(playlists.data ?? []).length > 0 ? (
            <>
              <p className="border-t border-[hsl(var(--border))] px-3 pb-1 pt-2 font-mono text-[10px] font-semibold uppercase tracking-widest text-[hsl(var(--muted-foreground))]">
                Specific playlist
              </p>
              {(playlists.data ?? []).map((p) => (
                <button
                  key={p.id}
                  type="button"
                  role="menuitem"
                  className="flex w-full items-center gap-2 px-3 py-2 text-left transition hover:bg-[hsl(var(--muted)_/_0.65)]"
                  onClick={() => add("playlist", p.id)}
                >
                  <PlaylistIcon className="h-4 w-4 shrink-0 text-[hsl(var(--muted-foreground))]" />
                  <span className="min-w-0 flex-1 truncate">{p.name}</span>
                </button>
              ))}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

/* --------------------------------- page ---------------------------------- */

/**
 * The modular home page: user-configured blocks mirroring the sidebar
 * sections, reorderable in edit mode with per-block layout and size.
 * Configuration persists in the settings profile (homeBlocks).
 */
export function HomeBlocksClient({
  initialBlocks,
}: {
  /** Server-resolved block config, so the first render (and its queries) match
   *  the SSR-prefetched/hydrated data instead of flashing DEFAULT_HOME_BLOCKS. */
  initialBlocks?: HomeBlock[];
}) {
  const utils = trpc.useUtils();
  const settings = trpc.settings.get.useQuery();
  const update = trpc.settings.update.useMutation({
    onSettled: () => utils.settings.get.invalidate(),
  });

  const [blocks, setBlocks] = useState<HomeBlock[]>(
    initialBlocks ?? DEFAULT_HOME_BLOCKS,
  );
  const [editing, setEditing] = useState(false);
  // If the server supplied blocks, they already match settings — don't let the
  // effect below overwrite them (it would re-run queries).
  const hydratedRef = useRef(Boolean(initialBlocks));
  useEffect(() => {
    if (settings.data?.homeBlocks && !hydratedRef.current) {
      hydratedRef.current = true;
      setBlocks(settings.data.homeBlocks);
    }
  }, [settings.data?.homeBlocks]);

  const persist = useCallback(
    (next: HomeBlock[]) => {
      setBlocks(next);
      update.mutate({ homeBlocks: next });
    },
    [update],
  );

  /** Swaps a block with its neighbour above (-1) or below (+1). */
  const moveBlock = (index: number, by: -1 | 1) => {
    const to = index + by;
    if (to < 0 || to >= blocks.length) return;
    const next = [...blocks];
    [next[index], next[to]] = [next[to], next[index]];
    persist(next);
  };

  const patchBlock = (id: string, patch: Partial<HomeBlock>) =>
    persist(blocks.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  // Pull-to-refresh: refetch every block's query. Caches are kept warm by the
  // background warmer, so this surfaces the latest without a hard reload.
  const [isRefreshing, setIsRefreshing] = useState(false);
  const doRefresh = useCallback(async () => {
    if (isRefreshing) return;
    setIsRefreshing(true);
    try {
      await utils.invalidate();
    } finally {
      setIsRefreshing(false);
    }
  }, [isRefreshing, utils]);
  const { pull, handlers } = usePullToRefresh({
    onRefresh: doRefresh,
    disabled: isRefreshing,
  });

  return (
    <div className="space-y-8" {...handlers}>
      {isRefreshing ? (
        <div className="flex items-center justify-center gap-2 py-1 text-xs text-[hsl(var(--muted-foreground))]">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-3.5 w-3.5 animate-spin"
            aria-hidden
          >
            <title>Refreshing</title>
            <path
              d="M21 12a9 9 0 1 1-6.219-8.56"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
          Refreshing…
        </div>
      ) : (
        <PullToRefreshHint pull={pull} />
      )}
      <h1 className="sr-only">Home</h1>

      {blocks.length === 0 ? (
        <p className="rounded-[var(--radius-card)] border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] py-14 text-center text-sm text-[hsl(var(--muted-foreground))]">
          Your home is empty — hit <strong>Edit home</strong> below and add a
          block.
        </p>
      ) : null}

      <ul className="min-w-0 max-w-full select-none space-y-5">
        {blocks.map((block, i) => {
          const label = homeBlockTitle(block);
          return (
            <li
              key={block.id}
              // A panel per block, so where one ends and the next starts is
              // plain; a folded block is a slim bar.
              className={cn(
                "min-w-0 max-w-full space-y-3 rounded-[18px] border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-3 pt-3 pb-4 shadow-sm shadow-black/[0.03] sm:px-5 sm:pt-4 sm:pb-5",
                block.collapsed && "pb-3 sm:pb-4",
              )}
            >
              <div className="flex flex-wrap items-center gap-2">
                {editing ? (
                  <div className="flex items-center">
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))] disabled:pointer-events-none disabled:opacity-30"
                      disabled={i === 0}
                      onClick={() => moveBlock(i, -1)}
                      title="Move up"
                      aria-label={`Move ${label} up`}
                    >
                      <ChevronDownIcon className="h-4 w-4 rotate-180" />
                    </button>
                    <button
                      type="button"
                      className="flex h-7 w-7 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))] disabled:pointer-events-none disabled:opacity-30"
                      disabled={i === blocks.length - 1}
                      onClick={() => moveBlock(i, 1)}
                      title="Move down"
                      aria-label={`Move ${label} down`}
                    >
                      <ChevronDownIcon className="h-4 w-4" />
                    </button>
                  </div>
                ) : null}
                {/* Fold: not while editing (the move arrows sit there). */}
                {editing ? null : (
                  <button
                    type="button"
                    className="-ml-1.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
                    aria-expanded={!block.collapsed}
                    aria-label={`${block.collapsed ? "Expand" : "Collapse"} ${label}`}
                    title={block.collapsed ? "Expand" : "Collapse"}
                    onClick={() =>
                      patchBlock(block.id, {
                        collapsed: block.collapsed ? undefined : true,
                      })
                    }
                  >
                    <ChevronDownIcon
                      className={cn(
                        "h-5 w-5 transition-transform",
                        block.collapsed && "-rotate-90",
                      )}
                    />
                  </button>
                )}
                <BlockHeading block={block} />
                <span className="ml-auto" />
                {editing ? (
                  <>
                    <div className="hidden items-center gap-2 sm:flex">
                      {/* item size */}
                      <div className="flex overflow-hidden rounded-full border border-[hsl(var(--border))] text-xs font-medium">
                        {HOME_BLOCK_SIZES.map((size) => (
                          <button
                            key={size}
                            type="button"
                            aria-pressed={block.size === size}
                            title={`Item size ${HOME_BLOCK_SIZE_LABEL[size]}`}
                            className={cn(
                              "px-2.5 py-1 transition",
                              block.size === size
                                ? "bg-[hsl(var(--primary))] text-white"
                                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]",
                            )}
                            onClick={() => patchBlock(block.id, { size })}
                          >
                            {HOME_BLOCK_SIZE_LABEL[size]}
                          </button>
                        ))}
                      </div>
                      {/* cards / row / list */}
                      <div className="flex overflow-hidden rounded-full border border-[hsl(var(--border))] text-xs font-medium">
                        {HOME_BLOCK_LAYOUTS.map((layout) => (
                          <button
                            key={layout}
                            type="button"
                            aria-pressed={block.layout === layout}
                            className={cn(
                              "px-3 py-1 transition",
                              block.layout === layout
                                ? "bg-[hsl(var(--primary))] text-white"
                                : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]",
                            )}
                            onClick={() => patchBlock(block.id, { layout })}
                          >
                            {HOME_BLOCK_LAYOUT_LABEL[layout]}
                          </button>
                        ))}
                      </div>
                      {block.layout === "row" ? null : (
                        <select
                          className="rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-2.5 py-1 text-xs"
                          value={block.rows}
                          aria-label="Number of rows"
                          onChange={(e) =>
                            patchBlock(block.id, {
                              rows: Number(e.currentTarget.value),
                            })
                          }
                        >
                          {HOME_BLOCK_ROWS.map((n) => (
                            <option key={n} value={n}>
                              {n} {n === 1 ? "row" : "rows"}
                            </option>
                          ))}
                        </select>
                      )}
                      {block.layout === "row" ? null : (
                        <button
                          type="button"
                          aria-pressed={block.scroll === true}
                          title="Keep the rows' height and scroll inside the block for more"
                          className={cn(
                            "rounded-full border border-[hsl(var(--border))] px-3 py-1 text-xs font-medium transition",
                            block.scroll
                              ? "border-transparent bg-[hsl(var(--primary))] text-white"
                              : "text-[hsl(var(--muted-foreground))] hover:text-[hsl(var(--foreground))]",
                          )}
                          onClick={() =>
                            patchBlock(block.id, {
                              scroll: block.scroll ? undefined : true,
                            })
                          }
                        >
                          Scroll
                        </button>
                      )}
                      <BlockOptionsMenu
                        block={block}
                        onPatch={(patch) => patchBlock(block.id, patch)}
                      />
                      <button
                        type="button"
                        className="flex h-7 w-7 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
                        title="Remove block"
                        aria-label="Remove block"
                        onClick={() =>
                          persist(blocks.filter((b) => b.id !== block.id))
                        }
                      >
                        <XIcon className="h-4 w-4" />
                      </button>
                    </div>
                    <BlockEditSheet
                      block={block}
                      onPatch={(patch) => patchBlock(block.id, patch)}
                      onRemove={() =>
                        persist(blocks.filter((b) => b.id !== block.id))
                      }
                    />
                  </>
                ) : null}
              </div>
              {block.collapsed ? null : (
                <>
                  {block.type === "subscriptions" ||
                  (block.type === "tag" && block.title?.trim()) ? (
                    <SubscriptionTagsSummary block={block} />
                  ) : null}
                  <BlockBody block={block} />
                </>
              )}
            </li>
          );
        })}
      </ul>

      {/* Edit at the end, centered; while editing, Add block and Done
          float at the bottom of the screen so leaving is never a scroll
          away. New blocks go at the end, by the button. */}
      <div
        className={cn("flex justify-center", editing && "sticky bottom-4 z-30")}
      >
        <div
          className={cn(
            "flex items-center gap-2",
            editing &&
              "rounded-full border border-[hsl(var(--border))] bg-[hsl(var(--card)_/_0.9)] p-1.5 shadow-lg backdrop-blur-md",
          )}
        >
          {editing ? (
            <AddBlockMenu onAdd={(b) => persist([...blocks, b])} />
          ) : null}
          <Button
            type="button"
            size="sm"
            variant={editing ? "default" : "outline"}
            className="rounded-full"
            onClick={() => setEditing((e) => !e)}
          >
            {editing ? "Done" : "Edit home"}
          </Button>
        </div>
      </div>
    </div>
  );
}
