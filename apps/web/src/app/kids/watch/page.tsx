import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";
import { KidsBlockButton } from "@/components/kids/kids-block-button";
import { KidsShell } from "@/components/kids/kids-shell";
import {
  KidsItemsGrid,
  KidsMessage,
  kidsChannelHref,
} from "@/components/kids/kids-tiles";
import { WatchPlayerMount } from "@/components/watch/watch-player-mount";
import { kidsWatchHref } from "@/lib/kids-routes";
import { logger } from "@/lib/logger";
import { isNativeAppUserAgent } from "@/lib/native-app";
import {
  playerPayloadFromDetail,
  previewStreamFromDetail,
} from "@/lib/watch-playback";
import { readWatchParams } from "@/lib/youtube-url";
import { auth } from "@/server/auth";
import { fetchVideoDetail } from "@/server/catalog";
import { videoDetailInputSchema } from "@/server/catalog/types";
import { getDb } from "@/server/db/client";
import {
  fetchKidsRelated,
  type KidsView,
  type WebKidsItems,
} from "@/server/kids/catalog";
import { getKidsSettings, isKidsVideo } from "@/server/kids/settings";
import { getUserSettings } from "@/server/settings/profile";

export const metadata: Metadata = { title: "Kids" };
export const dynamic = "force-dynamic";

/**
 * Kids mode's player: the video, its channel, and what YouTube Kids suggests
 * next (which plays next, too). Only videos YouTube Kids listed play here,
 * and none from a channel the parent blocked.
 */
export default async function KidsWatchPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const params = new URLSearchParams();
  for (const [k, v] of Object.entries(sp)) {
    const first = Array.isArray(v) ? v[0] : v;
    if (first !== undefined) params.set(k, first);
  }
  const { videoId } = readWatchParams(params);
  if (!videoId) notFound();

  const db = getDb();
  const session = await auth();
  const userId = Number.parseInt(session?.user?.id ?? "", 10);
  const signedIn = Number.isFinite(userId);
  const kids = signedIn ? getKidsSettings(db, userId) : null;
  const blocked = new Set(kids?.blockedChannels.map((c) => c.channelId) ?? []);
  const view: KidsView = {
    db,
    age: kids?.age ?? "younger",
    blocked: [...blocked],
    ...(kids?.language ? { hl: kids.language } : {}),
    ...(kids?.country ? { gl: kids.country } : {}),
  };

  if (!isKidsVideo(db, videoId)) {
    return (
      <KidsShell>
        <KidsMessage title="Not in Kids">
          This video isn&apos;t one YouTube Kids shows.{" "}
          <Link href="/kids" className="underline">
            Back home
          </Link>
        </KidsMessage>
      </KidsShell>
    );
  }

  const [detail, related] = await Promise.all([
    fetchVideoDetail(videoDetailInputSchema.parse({ videoId })).catch(
      (error: unknown) => {
        logger.warn("kids watch: video detail failed", {
          videoId,
          error: error instanceof Error ? error.message : String(error),
        });
        return null;
      },
    ),
    fetchKidsRelated(view, videoId).catch(
      (): WebKidsItems => ({ videos: [], channels: [], playlists: [] }),
    ),
  ]);
  const payload = detail ? playerPayloadFromDetail(detail) : null;
  if (!detail || !payload || detail.isLive || detail.isUpcoming) {
    return (
      <KidsShell>
        <KidsMessage title="Oops!">
          This video won&apos;t play right now.{" "}
          <Link href="/kids" className="underline">
            Back home
          </Link>
        </KidsMessage>
      </KidsShell>
    );
  }
  if (detail.channelId && blocked.has(detail.channelId)) {
    return (
      <KidsShell>
        <KidsMessage title="Not in Kids">
          <Link href="/kids" className="underline">
            Back home
          </Link>
        </KidsMessage>
      </KidsShell>
    );
  }

  const settings = signedIn ? getUserSettings(db, userId) : null;
  const next = related.videos[0];
  const h = await headers();

  return (
    <KidsShell>
      <div className="mx-auto max-w-6xl">
        <div className="overflow-hidden rounded-[32px] border-[6px] border-white bg-black shadow-[0_10px_0_rgb(0_0_0/0.12)] [&>*]:!mx-0 [&>*]:!w-full [&>*]:!rounded-none">
          <WatchPlayerMount
            key={detail.videoId}
            isAuthed={signedIn}
            nativeApp={isNativeAppUserAgent(h.get("user-agent"))}
            channelName={detail.channelName}
            videoId={detail.videoId}
            payload={payload}
            originalAudioLanguage={detail.originalLanguage}
            title={detail.title}
            poster={detail.thumbnailUrl ?? undefined}
            durationSeconds={detail.durationSeconds}
            storyboard={detail.storyboard}
            scrubPreviewStreamSrc={previewStreamFromDetail(detail) ?? undefined}
            defaultPlaybackQuality={settings?.defaultPlaybackQuality ?? "1080p"}
            autoplayOnWatch
            autoplayNextDefault
            upNext={
              next
                ? { href: kidsWatchHref(next.videoId), title: next.title }
                : null
            }
          />
        </div>
        <div className="mt-5 flex flex-wrap items-center gap-4">
          {detail.channelId ? (
            <Link
              href={kidsChannelHref(detail.channelId)}
              className="flex items-center gap-3 rounded-full bg-white py-1.5 pr-5 pl-1.5 shadow-[0_4px_0_rgb(0_0_0/0.1)]"
            >
              {detail.channelAvatarUrl ? (
                // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
                <img
                  src={detail.channelAvatarUrl}
                  alt=""
                  className="h-11 w-11 rounded-full object-cover"
                />
              ) : null}
              <span className="font-black text-slate-900">
                {detail.channelName}
              </span>
            </Link>
          ) : null}
          <h1 className="min-w-0 flex-1 font-black text-slate-900 text-xl leading-snug sm:text-2xl">
            {detail.title}
          </h1>
          {signedIn && kids?.hasPin && detail.channelId ? (
            <KidsBlockButton
              channelId={detail.channelId}
              channelName={detail.channelName ?? "this channel"}
            />
          ) : null}
        </div>
        {related.videos.length > 0 ? (
          <section className="mt-10">
            <h2 className="mb-5 font-black text-2xl text-slate-900">
              Watch next
            </h2>
            <KidsItemsGrid videos={related.videos} />
          </section>
        ) : null}
      </div>
    </KidsShell>
  );
}
