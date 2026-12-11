"use client";

import {
  type ReactNode,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet } from "@/components/ui/sheet";
import { useVideoActions } from "@/components/videos/use-video-actions";
import { QuickActionChips } from "@/components/videos/video-action-chips";
import { CheckIcon, MoreIcon } from "@/components/videos/video-action-icons";
import {
  VideoActionGlyph,
  type VideoActionId,
  type VideoActionSurface,
  videoActionGroupsForSurface,
} from "@/components/videos/video-action-registry";
import { VideoThumbnailImg } from "@/components/videos/video-thumbnail-img";
import { DEFAULT_QUICK_ACTIONS, type QuickAction } from "@/lib/quick-actions";
import { formatRecommendationReason } from "@/lib/recommendation-reason";
import { cn } from "@/lib/utils";
import type { RecommendationReason } from "@/server/catalog/types";
import { trpc } from "@/trpc/react";

/** Surface-specific leading entry (e.g. "Remove from history" on rows). */
export type VideoActionsMenuTopItem = {
  key: string;
  label: string;
  icon?: ReactNode;
  onSelect: () => void;
};

type VideoActionsMenuProps = {
  videoId: string;
  title: string;
  channelId?: string;
  channelName?: string;
  /** Thumbnail for the bottom sheet header. */
  thumbnailUrl?: string;
  surface?: VideoActionSurface;
  /** When set, the menu opens with a non-interactive "why recommended" line. */
  recommendationReason?: RecommendationReason;
  topItems?: VideoActionsMenuTopItem[];
  className?: string;
  /** Skip the hover-reveal treatment (watch page, standalone rows). */
  alwaysVisible?: boolean;
  /**
   * Actions the host surface already presents as its own controls (watch-page
   * pills, a row's remove ✕) — omitted from the menu so nothing repeats.
   */
  visibleActions?: readonly VideoActionId[];
};

/** Surfaces whose thumbnails render the overlay quick actions (first 3). */
const CARD_SURFACES: ReadonlySet<VideoActionSurface> = new Set([
  "feed",
  "subscriptions",
  "channel",
  "related",
  "queue",
  "history",
  "saved",
  "playlist",
]);

/**
 * True when the device can hover — thumbnail quick actions exist there. False
 * until mounted, so touch devices never render the overlay.
 */
export function useHoverCapable(): boolean {
  const [capable, setCapable] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(hover: hover)");
    setCapable(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setCapable(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return capable;
}

type MenuView = "main" | "playlist";

/**
 * True when the menu should present as a bottom sheet: a touch-only device at
 * phone width. Larger touch screens (iPad) have room for the popover — the
 * kebab stays always-visible there, only the presentation differs.
 */
function useSheetPresentation(): boolean {
  const [sheet, setSheet] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(hover: none) and (max-width: 767px)");
    setSheet(mq.matches);
    const onChange = (e: MediaQueryListEvent) => setSheet(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);
  return sheet;
}

function menuItemClass(active = false) {
  return cn(
    "flex w-full items-center gap-2.5 px-3 py-2 text-left text-sm transition disabled:opacity-50",
    active
      ? "text-[hsl(var(--primary))]"
      : "text-[hsl(var(--foreground))] hover:bg-[hsl(var(--muted)_/_0.65)]",
  );
}

/**
 * "Add to playlist" second step — a checklist (a video can join or leave
 * several playlists in one visit) with an inline create field. Rendered
 * in-place inside whichever surface hosts it (popover view swap, sheet page,
 * shorts rail panel); never a second stacked overlay.
 */
export function PlaylistPicker({
  actions,
  onBack,
  includeSaved = false,
  title = "Add to playlist",
}: {
  actions: ReturnType<typeof useVideoActions>;
  onBack: () => void;
  /** Pin a "Saved" row on top — Saved is basically a playlist. */
  includeSaved?: boolean;
  title?: string;
}) {
  const [createMode, setCreateMode] = useState(false);
  const [name, setName] = useState("");

  const submitCreate = () => {
    if (!name.trim()) return;
    void actions.createPlaylistAndAdd(name).then(() => {
      setName("");
      setCreateMode(false);
    });
  };

  return (
    <div>
      <div className="flex items-center gap-1 border-b border-[hsl(var(--border))] pb-1.5">
        <button
          type="button"
          className="rounded-md px-2 py-1 text-base leading-none text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
          aria-label="Back"
          onClick={() => {
            if (createMode) setCreateMode(false);
            else onBack();
          }}
        >
          ‹
        </button>
        <span className="text-sm font-semibold">{title}</span>
      </div>
      {!createMode ? (
        <>
          <ul className="max-h-56 overflow-y-auto py-1">
            {includeSaved ? (
              <li>
                <button
                  type="button"
                  className={cn(
                    menuItemClass(),
                    "border-b border-[hsl(var(--border))]",
                  )}
                  disabled={actions.pending}
                  aria-pressed={actions.state.saved}
                  onClick={() => actions.toggleSave()}
                >
                  <span
                    className={cn(
                      "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                      actions.state.saved
                        ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary))] text-white"
                        : "border-[hsl(var(--border))]",
                    )}
                    aria-hidden
                  >
                    {actions.state.saved ? (
                      <CheckIcon className="h-3 w-3" />
                    ) : null}
                  </span>
                  <span className="min-w-0 flex-1 truncate font-medium">
                    Saved
                  </span>
                </button>
              </li>
            ) : null}
            {actions.playlists.isLoading ? (
              <li className="px-3 py-2 text-xs text-[hsl(var(--muted-foreground))]">
                Loading…
              </li>
            ) : null}
            {actions.playlists.data?.map((p) => {
              const isIn = actions.playlistIds.has(p.id);
              return (
                <li key={p.id}>
                  <button
                    type="button"
                    className={menuItemClass()}
                    disabled={actions.pending}
                    aria-pressed={isIn}
                    onClick={() => void actions.togglePlaylist(p.id, p.name)}
                  >
                    <span
                      className={cn(
                        "flex h-4 w-4 shrink-0 items-center justify-center rounded border",
                        isIn
                          ? "border-[hsl(var(--primary))] bg-[hsl(var(--primary))] text-white"
                          : "border-[hsl(var(--border))]",
                      )}
                      aria-hidden
                    >
                      {isIn ? <CheckIcon className="h-3 w-3" /> : null}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{p.name}</span>
                    <span className="shrink-0 text-xs tabular-nums text-[hsl(var(--muted-foreground))]">
                      {p.itemCount}
                    </span>
                  </button>
                </li>
              );
            })}
            {!actions.playlists.isLoading &&
            (actions.playlists.data?.length ?? 0) === 0 ? (
              <li className="px-3 py-2 text-xs text-[hsl(var(--muted-foreground))]">
                No playlists yet
              </li>
            ) : null}
          </ul>
          <button
            type="button"
            className={cn(
              menuItemClass(),
              "border-t border-[hsl(var(--border))] font-medium",
            )}
            onClick={() => setCreateMode(true)}
          >
            New playlist…
          </button>
        </>
      ) : (
        <div className="space-y-2 p-2">
          <Input
            value={name}
            onChange={(e) => setName(e.currentTarget.value)}
            placeholder="Playlist name"
            maxLength={120}
            autoFocus
            onKeyDown={(e) => {
              if (e.key === "Enter") submitCreate();
            }}
          />
          <Button
            type="button"
            className="w-full"
            size="sm"
            disabled={!name.trim() || actions.pending}
            onClick={submitCreate}
          >
            Create and add
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * The complete, context-aware action menu for a video — the single overflow
 * surface everywhere: a popover on pointer devices, a bottom sheet with
 * thumbnail header + quick-action chips on touch. Items come from the shared
 * action registry, trimmed per `surface`; "Add to playlist" navigates within
 * the surface (view swap / page push), never a second overlay.
 */
type PopoverPosition = {
  left: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
};

const POPOVER_WIDTH = 240; // w-60
const POPOVER_GAP = 4;
const VIEWPORT_MARGIN = 8;
/** Below the button unless less room than this there and more above. */
const POPOVER_MIN_BELOW = 320;

/**
 * Where the popover goes for a button at `rect`: right edges aligned, kept
 * on screen, below the button or above it when there's more room there.
 */
export function popoverPosition(
  rect: Pick<DOMRect, "top" | "bottom" | "right">,
  viewport = { width: window.innerWidth, height: window.innerHeight },
): PopoverPosition {
  const left = Math.min(
    Math.max(VIEWPORT_MARGIN, rect.right - POPOVER_WIDTH),
    viewport.width - POPOVER_WIDTH - VIEWPORT_MARGIN,
  );
  const below = viewport.height - rect.bottom - POPOVER_GAP - VIEWPORT_MARGIN;
  const above = rect.top - POPOVER_GAP - VIEWPORT_MARGIN;
  if (below >= POPOVER_MIN_BELOW || below >= above) {
    return { left, top: rect.bottom + POPOVER_GAP, maxHeight: below };
  }
  return {
    left,
    bottom: viewport.height - rect.top + POPOVER_GAP,
    maxHeight: above,
  };
}

export function VideoActionsMenu({
  videoId,
  title,
  channelId,
  channelName,
  thumbnailUrl,
  surface = "feed",
  recommendationReason,
  topItems,
  className,
  alwaysVisible = false,
  visibleActions,
}: VideoActionsMenuProps) {
  const menuId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // The popover is portalled to <body> at a fixed spot by the button: inside
  // a card a horizontal row (overflow-x) would clip it.
  const [menuPos, setMenuPos] = useState<PopoverPosition | null>(null);
  const [view, setView] = useState<MenuView>("main");
  const asSheet = useSheetPresentation();
  const hoverCapable = useHoverCapable();
  const authed = trpc.auth.session.useQuery().data?.authed ?? false;

  const actions = useVideoActions({
    videoId,
    channelId,
    channelName,
    title,
    surface,
    withInteractionState: open,
    loadPlaylists: open && (asSheet || view !== "main"),
  });

  const settingsQuery = trpc.settings.get.useQuery(undefined, {
    enabled: open && authed,
    retry: false,
  });
  const quickActions: readonly QuickAction[] =
    settingsQuery.data?.quickActions ?? DEFAULT_QUICK_ACTIONS;

  const close = useCallback(() => {
    setOpen(false);
    setView("main");
  }, []);

  // Outside click / Escape for the popover variant. A fixed menu doesn't
  // follow the button: close on scroll (outside the menu) or resize.
  useEffect(() => {
    if (!open || asSheet) return;
    const inside = (target: EventTarget | null) =>
      target instanceof Node &&
      (rootRef.current?.contains(target) || menuRef.current?.contains(target));
    const onPointerDown = (e: PointerEvent) => {
      if (!inside(e.target)) close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    const onScroll = (e: Event) => {
      if (!inside(e.target)) close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open, asSheet, close]);

  // Body scroll lock + Escape for the sheet variant.
  useEffect(() => {
    if (!open || !asSheet) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = prev;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, asSheet, close]);

  const runAndClose = (id: Exclude<VideoActionId, "playlist">) => {
    actions.runAction(id);
    close();
  };

  const groups = videoActionGroupsForSurface(surface);
  // Anything already visible on the surface stays out of the menu: the host's
  // own controls, the sheet's chip row, and (on hover-capable card surfaces)
  // the two thumbnail quick actions.
  const hiddenIds = new Set<VideoActionId>(visibleActions ?? []);
  const chipIds = quickActions
    .slice(0, 4)
    .filter(
      (id): id is Exclude<QuickAction, "playlist"> =>
        id !== "playlist" && !hiddenIds.has(id),
    );
  if (asSheet) {
    for (const id of chipIds) hiddenIds.add(id);
    // The like/dislike chip renders as the segmented pair with ignore in the
    // middle — don't repeat ignore in the list below it.
    if (chipIds.includes("like") && chipIds.includes("dislike")) {
      hiddenIds.add("ignore");
    }
  } else if (authed && hoverCapable && CARD_SURFACES.has(surface)) {
    // Thumbnails carry the first three quick actions.
    for (const id of quickActions.slice(0, 3)) hiddenIds.add(id);
  }
  const listGroups = groups
    .map((g) => g.filter((id) => !hiddenIds.has(id)))
    .filter((g) => g.length > 0);

  const mainList = (
    <>
      {topItems?.map((item) => (
        <button
          key={item.key}
          type="button"
          role="menuitem"
          className={menuItemClass()}
          disabled={actions.pending}
          onClick={() => {
            item.onSelect();
            close();
          }}
        >
          {item.icon ? (
            <span className="shrink-0 text-[hsl(var(--muted-foreground))]">
              {item.icon}
            </span>
          ) : null}
          <span className="min-w-0 flex-1 truncate">{item.label}</span>
        </button>
      ))}
      {topItems && topItems.length > 0 ? (
        <hr className="my-1 border-[hsl(var(--border))]" />
      ) : null}
      {listGroups.map((group, gi) => (
        // biome-ignore lint/suspicious/noArrayIndexKey: static group order
        <div key={gi}>
          {gi > 0 ? <hr className="my-1 border-[hsl(var(--border))]" /> : null}
          {group.map((id) =>
            id === "playlist" ? (
              <button
                key={id}
                type="button"
                role="menuitem"
                className={menuItemClass()}
                disabled={actions.pending}
                onClick={() => setView("playlist")}
              >
                <span className="shrink-0 text-[hsl(var(--muted-foreground))]">
                  <VideoActionGlyph id="playlist" />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {actions.labelFor("playlist")}
                </span>
                <span className="text-[hsl(var(--muted-foreground))]">›</span>
              </button>
            ) : (
              <button
                key={id}
                type="button"
                role="menuitem"
                className={menuItemClass(actions.isActive(id))}
                disabled={
                  actions.pending ||
                  (id === "block-channel" &&
                    (!channelId || actions.state.channelBlocked))
                }
                onClick={() => runAndClose(id)}
              >
                <span
                  className={cn(
                    "shrink-0",
                    actions.isActive(id)
                      ? "text-[hsl(var(--primary))]"
                      : "text-[hsl(var(--muted-foreground))]",
                  )}
                >
                  <VideoActionGlyph id={id} active={actions.isActive(id)} />
                </span>
                <span className="min-w-0 flex-1 truncate">
                  {actions.labelFor(id)}
                </span>
                {actions.isActive(id) ? (
                  <CheckIcon className="h-4 w-4 shrink-0 text-[hsl(var(--primary))]" />
                ) : null}
              </button>
            ),
          )}
        </div>
      ))}
    </>
  );

  const playlistPicker = (
    <PlaylistPicker
      actions={actions}
      onBack={() => setView("main")}
      includeSaved
      title="Save to"
    />
  );

  const reasonLine = recommendationReason ? (
    <p
      role="presentation"
      className="border-b border-[hsl(var(--border))] px-3 py-2 text-xs text-[hsl(var(--muted-foreground))]"
    >
      {formatRecommendationReason(recommendationReason)}
    </p>
  ) : null;

  return (
    <div ref={rootRef} className={cn("relative shrink-0", className)}>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className={cn(
          "h-8 w-8 rounded-full text-[hsl(var(--muted-foreground))] opacity-100 transition-opacity duration-200 hover:bg-[hsl(var(--muted)_/_0.65)] hover:text-[hsl(var(--foreground))] focus-visible:opacity-100 data-[state=open]:opacity-100",
          !alwaysVisible &&
            "[@media(hover:hover)]:opacity-0 group-hover:opacity-100",
        )}
        aria-label="Video options"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        data-state={open ? "open" : "closed"}
        onClick={(e) => {
          e.preventDefault();
          e.stopPropagation();
          if (open) {
            close();
            return;
          }
          setMenuPos(popoverPosition(e.currentTarget.getBoundingClientRect()));
          setOpen(true);
        }}
      >
        <MoreIcon className="h-5 w-5" />
      </Button>

      {open && !asSheet && menuPos
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              style={menuPos}
              className="fixed z-50 w-60 overflow-y-auto rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] py-1 text-sm shadow-lg"
              onClick={(e) => e.stopPropagation()}
              onKeyDown={(e) => e.stopPropagation()}
            >
              {view === "main" ? (
                <>
                  {reasonLine}
                  {mainList}
                </>
              ) : (
                playlistPicker
              )}
            </div>,
            document.body,
          )
        : null}

      {asSheet ? (
        <Sheet
          open={open}
          onOpenChange={(next) => (next ? setOpen(true) : close())}
          title="Video actions"
        >
          {view === "main" ? (
            <>
              <div className="flex items-center gap-3 border-b border-[hsl(var(--border))] px-4 py-3">
                <div className="relative aspect-video w-20 shrink-0 overflow-hidden rounded-lg bg-[hsl(var(--muted))]">
                  <VideoThumbnailImg
                    url={thumbnailUrl}
                    videoId={videoId}
                    className="h-full w-full object-cover"
                    loading="lazy"
                  />
                </div>
                <div className="min-w-0">
                  <p className="line-clamp-2 text-sm font-semibold leading-snug">
                    {title}
                  </p>
                  {channelName ? (
                    <p className="mt-0.5 truncate text-xs text-[hsl(var(--muted-foreground))]">
                      {channelName}
                    </p>
                  ) : null}
                </div>
              </div>
              {chipIds.length > 0 ? (
                <QuickActionChips
                  ids={chipIds}
                  actions={actions}
                  className="border-b border-[hsl(var(--border))] px-3 py-3"
                  onOpenPlaylistPicker={() => setView("playlist")}
                />
              ) : null}
              {reasonLine}
              <div className="px-1 py-1 [&_button]:py-2.5">{mainList}</div>
            </>
          ) : (
            <div className="px-2 pt-2 [&_button]:py-2.5">{playlistPicker}</div>
          )}
        </Sheet>
      ) : null}
    </div>
  );
}
