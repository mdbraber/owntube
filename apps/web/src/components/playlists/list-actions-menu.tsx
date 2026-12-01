"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  type RssFeedKind,
  useCopyRssUrl,
} from "@/components/feeds/copy-rss-url";
import { PlaylistFormModal } from "@/components/playlists/playlist-form-modal";
import { useActionToast } from "@/components/videos/action-toast";
import { MoreIcon } from "@/components/videos/video-action-icons";
import {
  listOfLinks,
  sharedPlaylistPath,
  youtubePlaylistLink,
} from "@/lib/list-share";
import { trpc } from "@/trpc/react";

export type ListVideo = {
  videoId: string;
  title: string;
  channelId?: string | null;
};

/** Which list the menu is for; decides what "OwnTube link" and saving mean. */
export type ListSource =
  /** The signed-in user's queue: an OwnTube link saves it as a playlist first. */
  | { kind: "queue" }
  /** One of the user's own playlists. */
  | { kind: "playlist"; playlistId: number; shareToken: string | null }
  /** A playlist someone shared by link (this page). */
  | { kind: "shared"; name: string; canSave: boolean };

type MenuItem = { key: string; label: string; onSelect: () => void };

const MENU_WIDTH = 240;

function queuePlaylistName(): string {
  const date = new Date().toLocaleDateString(undefined, {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  return `Queue — ${date}`;
}

/**
 * ⋯ menu for a list of videos (queue, playlist, shared playlist): share it as
 * a YouTube playlist link, as an OwnTube link, or as a plain list of links;
 * save it to the library as a playlist; and, for an own playlist, stop
 * sharing it or copy its RSS feed.
 */
export function ListActionsMenu({
  videos,
  source,
  rssFeed,
  buttonClassName,
}: {
  videos: ListVideo[];
  source: ListSource;
  rssFeed?: { kind: RssFeedKind; refId: string };
  buttonClassName?: string;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [menuPos, setMenuPos] = useState<{
    left: number;
    top?: number;
    bottom?: number;
  } | null>(null);
  const open = menuPos !== null;
  const [saveDialog, setSaveDialog] = useState<null | { share: boolean }>(null);
  const { showToast } = useActionToast();
  const copyRssUrl = useCopyRssUrl();
  const utils = trpc.useUtils();
  const setSharing = trpc.playlists.setSharing.useMutation({
    onSettled: () => utils.playlists.detail.invalidate(),
  });

  useEffect(() => {
    if (!open) return;
    const close = () => setMenuPos(null);
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        !buttonRef.current?.contains(target) &&
        !menuRef.current?.contains(target)
      )
        close();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    // A fixed menu doesn't follow the trigger: close rather than drift.
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      showToast(done);
    } catch {
      // Safari only lets a page copy right after a click; after a server
      // round-trip (sharing, saving) offer the copy as a button instead.
      showToast("Link ready", {
        undo: () => void navigator.clipboard.writeText(text).catch(() => {}),
        undoLabel: "Copy",
      });
    }
  };

  const ownTubeUrl = (token: string) =>
    `${window.location.origin}${sharedPlaylistPath(token)}`;

  const copyYouTubeLink = () => {
    const link = youtubePlaylistLink(videos.map((v) => v.videoId));
    void copy(
      link.url,
      link.included < link.total
        ? `YouTube link copied — YouTube takes the first ${link.included} of ${link.total} videos`
        : "YouTube playlist link copied",
    );
  };

  const copyOwnTubeLink = async () => {
    if (source.kind === "shared") {
      void copy(window.location.href, "Link copied");
      return;
    }
    if (source.kind === "queue") {
      // The queue changes as it plays; what is shared is a playlist of it now.
      setSaveDialog({ share: true });
      return;
    }
    try {
      const { shareToken } = await setSharing.mutateAsync({
        playlistId: source.playlistId,
        enabled: true,
      });
      if (!shareToken) throw new Error("not shared");
      void copy(
        ownTubeUrl(shareToken),
        source.shareToken
          ? "OwnTube link copied"
          : "Link sharing is on — OwnTube link copied",
      );
    } catch {
      showToast("Could not share the playlist");
    }
  };

  const items: MenuItem[] = [];
  if (videos.length > 0) {
    items.push(
      {
        key: "youtube",
        label: "Copy YouTube playlist link",
        onSelect: copyYouTubeLink,
      },
      {
        key: "owntube",
        label:
          source.kind === "queue"
            ? "Share as OwnTube playlist…"
            : "Copy OwnTube link",
        onSelect: () => void copyOwnTubeLink(),
      },
      {
        key: "links",
        label: "Copy list of links",
        onSelect: () =>
          void copy(
            listOfLinks(videos),
            `${videos.length} ${videos.length === 1 ? "link" : "links"} copied`,
          ),
      },
    );
    if (
      source.kind === "queue" ||
      (source.kind === "shared" && source.canSave)
    ) {
      items.push({
        key: "save",
        label: "Save to library…",
        onSelect: () => setSaveDialog({ share: false }),
      });
    }
  }
  if (source.kind === "playlist" && source.shareToken) {
    items.push({
      key: "unshare",
      label: "Stop sharing link",
      onSelect: () =>
        setSharing.mutate(
          { playlistId: source.playlistId, enabled: false },
          {
            onSuccess: () =>
              showToast("Link sharing is off — the old link no longer works"),
          },
        ),
    });
  }
  if (rssFeed) {
    for (const variant of ["audio", "video"] as const) {
      items.push({
        key: `rss-${variant}`,
        label: `Copy RSS URL (${variant})`,
        onSelect: () => void copyRssUrl(rssFeed.kind, rssFeed.refId, variant),
      });
    }
  }

  const toggle = () => {
    if (open || !buttonRef.current) {
      setMenuPos(null);
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    const left = Math.min(
      Math.max(8, rect.right - MENU_WIDTH),
      window.innerWidth - MENU_WIDTH - 8,
    );
    const estimatedHeight = items.length * 34 + 8;
    const below = window.innerHeight - rect.bottom;
    setMenuPos(
      below < estimatedHeight && rect.top > below
        ? { left, bottom: window.innerHeight - rect.top + 4 }
        : { left, top: rect.bottom + 4 },
    );
  };

  if (items.length === 0) return null;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-label="More options"
        title="More options"
        onClick={toggle}
        className={
          buttonClassName ??
          "flex h-8 w-8 items-center justify-center rounded-full text-[hsl(var(--muted-foreground))] transition hover:bg-[hsl(var(--muted))] hover:text-[hsl(var(--foreground))]"
        }
      >
        <MoreIcon className="h-5 w-5" />
      </button>
      {menuPos
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={{ ...menuPos, width: MENU_WIDTH }}
              className="fixed z-50 rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-1 text-sm font-normal shadow-lg"
            >
              {items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  className="w-full rounded-lg px-2 py-1.5 text-left text-[hsl(var(--foreground))] transition hover:bg-[hsl(var(--muted)_/_0.65)]"
                  onClick={() => {
                    setMenuPos(null);
                    item.onSelect();
                  }}
                >
                  {item.label}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
      {source.kind !== "playlist" ? (
        <PlaylistFormModal
          open={saveDialog !== null}
          onClose={() => setSaveDialog(null)}
          fromVideos={{
            videos: videos.map((v) => ({
              videoId: v.videoId,
              channelId: v.channelId,
            })),
            defaultName:
              source.kind === "shared" ? source.name : queuePlaylistName(),
            share: saveDialog?.share,
            onSaved: saveDialog?.share
              ? (saved) => {
                  if (saved.shareToken) {
                    void copy(
                      ownTubeUrl(saved.shareToken),
                      "Saved as a playlist — OwnTube link copied",
                    );
                  }
                }
              : undefined,
          }}
        />
      ) : null}
    </>
  );
}
