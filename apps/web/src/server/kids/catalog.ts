import type {
  KidsAge,
  KidsCategory,
  KidsItems,
  KidsPlaylist,
} from "@owntube/contracts/model";
import { call } from "@/server/catalog";
import type { UnifiedChannel, UnifiedVideo } from "@/server/catalog/types";
import type { AppDb } from "@/server/db/client";
import { gateway } from "@/server/gateway/client";
import {
  largestImage,
  toUnifiedChannel,
  toUnifiedVideo,
} from "@/server/gateway/map";
import { recordKidsVideos } from "@/server/kids/settings";

/**
 * YouTube Kids for the web UI, read from the gateway (which caches). Every
 * video in an answer is noted as one YouTube Kids listed (Kids mode plays only
 * those), and channels the parent blocked are left out.
 */

export type WebKidsPlaylist = {
  playlistId: string;
  title: string;
  thumbnailUrl?: string;
  videoCount?: number;
  channelName?: string;
  firstVideoId?: string;
};

export type WebKidsItems = {
  videos: UnifiedVideo[];
  channels: UnifiedChannel[];
  playlists: WebKidsPlaylist[];
  continuation?: string;
};

export type WebKidsHome = WebKidsItems & {
  categories: KidsCategory[];
  category?: string;
};

export type WebKidsChannel = WebKidsItems & {
  channel: UnifiedChannel & { bannerUrl?: string };
};

/** Who is looking: the account's age level and the channel ids it blocked. */
export type KidsView = {
  db: AppDb;
  age: KidsAge;
  blocked: string[];
  /** YouTube Kids' language and country; absent: the gateway's. */
  hl?: string;
  gl?: string;
};

/** Whom the gateway asks YouTube Kids for. */
function who(view: KidsView) {
  return {
    age: view.age,
    ...(view.hl ? { hl: view.hl } : {}),
    ...(view.gl ? { gl: view.gl } : {}),
  };
}

function playlist(p: KidsPlaylist): WebKidsPlaylist {
  return {
    playlistId: p.playlistId,
    title: p.title,
    thumbnailUrl: largestImage(p.thumbnails),
    ...(p.videoCount !== undefined ? { videoCount: p.videoCount } : {}),
    ...(p.channel ? { channelName: p.channel.name } : {}),
    ...(p.firstVideoId ? { firstVideoId: p.firstVideoId } : {}),
  };
}

function items(view: KidsView, r: KidsItems): WebKidsItems {
  const blocked = new Set(view.blocked);
  const videos = r.videos.filter(
    (v) => !(v.channel && blocked.has(v.channel.channelId)),
  );
  const playlists = r.playlists.filter(
    (p) => !(p.channel && blocked.has(p.channel.channelId)),
  );
  recordKidsVideos(view.db, [
    ...videos.map((v) => ({
      videoId: v.videoId,
      channelId: v.channel?.channelId,
    })),
    ...playlists.flatMap((p) =>
      p.firstVideoId
        ? [{ videoId: p.firstVideoId, channelId: p.channel?.channelId }]
        : [],
    ),
  ]);
  return {
    videos: videos.map(toUnifiedVideo),
    channels: r.channels
      .filter((c) => !blocked.has(c.channelId))
      .map(toUnifiedChannel),
    playlists: playlists.map(playlist),
    ...(r.continuation ? { continuation: r.continuation } : {}),
  };
}

export async function fetchKidsHome(
  view: KidsView,
  category?: string,
): Promise<WebKidsHome> {
  const r = await call(() => gateway().kids.home(who(view), { category }));
  return {
    categories: r.categories,
    ...(r.category ? { category: r.category } : {}),
    ...items(view, r),
  };
}

export async function fetchKidsSearch(
  view: KidsView,
  q: string,
  continuation?: string,
): Promise<WebKidsItems> {
  const r = await call(() =>
    gateway().kids.search(who(view), q, { continuation }),
  );
  return items(view, r);
}

export async function fetchKidsChannel(
  view: KidsView,
  channelId: string,
  continuation?: string,
): Promise<WebKidsChannel> {
  const r = await call(() =>
    gateway().kids.channel(who(view), channelId, { continuation }),
  );
  const { banners, ...channel } = r.channel;
  return {
    channel: {
      ...toUnifiedChannel(channel),
      bannerUrl: largestImage(banners),
    },
    ...items(view, r),
  };
}

export async function fetchKidsRelated(
  view: KidsView,
  videoId: string,
): Promise<WebKidsItems> {
  const r = await call(() => gateway().kids.related(who(view), videoId));
  const out = items(view, r);
  return { ...out, videos: out.videos.filter((v) => v.videoId !== videoId) };
}
