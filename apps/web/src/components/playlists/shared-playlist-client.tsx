"use client";

import { ListActionsMenu } from "@/components/playlists/list-actions-menu";
import { VideoGrid } from "@/components/videos/video-grid";
import { trpc } from "@/trpc/react";

/**
 * A playlist shared by link: name, description and the videos as the
 * standard grid. ⋯ copies the link (or a YouTube link / list of links) and,
 * for a signed-in viewer, saves a copy to their own playlists.
 */
export function SharedPlaylistClient({ token }: { token: string }) {
  const valid = /^[A-Za-z0-9_-]{16,64}$/.test(token);
  const query = trpc.playlists.shared.useQuery(
    { token },
    { enabled: valid, retry: 1 },
  );
  const authed = trpc.auth.session.useQuery().data?.authed ?? false;

  if (valid && query.isPending) {
    return (
      <p className="py-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
        Loading playlist…
      </p>
    );
  }
  const playlist = query.data;
  if (!valid || !playlist) {
    return (
      <p className="rounded-[var(--radius-card)] border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] py-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
        This link no longer works: the playlist was deleted or is no longer
        shared.
      </p>
    );
  }

  const videos = playlist.items.map((i) => ({
    videoId: i.videoId,
    title: i.videoTitle,
    channelId: i.channelId ?? undefined,
    channelName: i.channelName ?? undefined,
    channelAvatarUrl: i.channelAvatarUrl,
    thumbnailUrl: i.thumbnailUrl,
    durationSeconds: i.durationSeconds,
  }));

  return (
    <div className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-widest text-[hsl(var(--muted-foreground))]">
            Shared playlist · {videos.length}
            {videos.length === 1 ? " video" : " videos"}
          </p>
          <h1 className="m-0 text-2xl font-extrabold leading-tight tracking-tight sm:text-3xl">
            {playlist.name}
          </h1>
          {playlist.description ? (
            <p className="m-0 max-w-2xl whitespace-pre-line text-sm text-[hsl(var(--muted-foreground))]">
              {playlist.description}
            </p>
          ) : null}
        </div>
        <ListActionsMenu
          source={{ kind: "shared", name: playlist.name, canSave: authed }}
          videos={videos.map((v) => ({
            videoId: v.videoId,
            title: v.title,
            channelId: v.channelId,
          }))}
        />
      </header>

      {videos.length > 0 ? (
        <VideoGrid videos={videos} size="large" />
      ) : (
        <p className="rounded-[var(--radius-card)] border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] py-14 text-center text-sm text-[hsl(var(--muted-foreground))]">
          This playlist is empty.
        </p>
      )}
    </div>
  );
}
