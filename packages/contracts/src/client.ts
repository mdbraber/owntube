import { z } from "zod";
import {
  type ChannelTab,
  channelPageSchema,
  commentPageSchema,
  type KidsAge,
  kidsChannelPageSchema,
  kidsHomeSchema,
  kidsItemsSchema,
  musicArtistPageSchema,
  musicCollectionSchema,
  musicLyricsSchema,
  musicMoodsSchema,
  musicSearchResultSchema,
  musicShelvesSchema,
  musicUpNextSchema,
  playlistPageSchema,
  searchResultSchema,
  type UploadDate,
  videoDetailSchema,
  videoSummarySchema,
} from "./model.ts";

/**
 * Whom YouTube Kids picks for: its age level, and optionally a language
 * (`hl`, "nl") and country (`gl`, "NL"); without them the gateway's apply.
 */
export type KidsWho = { age: KidsAge; hl?: string; gl?: string };

function kidsQuery(who: KidsWho): Record<string, string | undefined> {
  return { age: who.age, hl: who.hl, gl: who.gl };
}

/** The gateway answered with an error (or not at all). */
export class GatewayError extends Error {
  readonly status: number;
  readonly body: unknown;
  constructor(status: number, body: unknown, message: string) {
    super(message);
    this.status = status;
    this.body = body;
  }
}

export interface GatewayClientOptions {
  /** e.g. `http://gateway:8080` (internal; the catalogue API is not public). */
  baseUrl: string;
  /** The shared key, sent as a bearer token. */
  apiKey: string;
  fetch?: typeof globalThis.fetch;
  timeoutMs?: number;
}

/** The web app's view of the gateway's catalogue API, every answer checked against the model. */
export function createGatewayClient(options: GatewayClientOptions) {
  const base = options.baseUrl.replace(/\/+$/, "");
  const fetch = options.fetch ?? globalThis.fetch;
  const timeoutMs = options.timeoutMs ?? 20_000;

  async function get<T>(
    path: string,
    schema: z.ZodType<T>,
    query: Record<string, string | undefined> = {},
  ): Promise<T> {
    const params = new URLSearchParams();
    for (const [k, v] of Object.entries(query))
      if (v !== undefined) params.set(k, v);
    const url = `${base}${path}${params.size ? `?${params}` : ""}`;
    const res = await fetch(url, {
      headers: {
        authorization: `Bearer ${options.apiKey}`,
        accept: "application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    const body: unknown = await res.json().catch(() => undefined);
    if (!res.ok) {
      const reason =
        (body as { reason?: string; error?: string } | undefined)?.reason ??
        (body as { error?: string } | undefined)?.error;
      throw new GatewayError(
        res.status,
        body,
        `gateway ${path}: ${res.status}${reason ? ` ${reason}` : ""}`,
      );
    }
    return schema.parse(body);
  }

  const id = encodeURIComponent;
  return {
    video: (videoId: string, o: CacheOption = {}) =>
      get(`/api/video/${id(videoId)}`, videoDetailSchema, { cache: o.cache }),
    /** List-row summaries for these ids (at most 100); ids YouTube will not describe are absent. */
    videos: async (videoIds: readonly string[], o: CacheOption = {}) =>
      (
        await get(
          "/api/videos",
          z.object({ videos: z.array(videoSummarySchema) }),
          { ids: videoIds.join(","), cache: o.cache },
        )
      ).videos,
    comments: (
      videoId: string,
      o: { sort?: "top" | "new"; continuation?: string } & CacheOption = {},
    ) =>
      get(`/api/video/${id(videoId)}/comments`, commentPageSchema, {
        sort: o.sort ?? "top",
        continuation: o.continuation,
        cache: o.cache,
      }),
    /** A comment's replies, from the comment's replies token; `continuation` pages further replies. */
    commentReplies: (
      token: string,
      o: { continuation?: string } & CacheOption = {},
    ) =>
      get("/api/comments/replies", commentPageSchema, {
        token,
        continuation: o.continuation,
        cache: o.cache,
      }),
    channel: (
      channelId: string,
      o: { tab?: ChannelTab; continuation?: string } & CacheOption = {},
    ) =>
      get(`/api/channel/${id(channelId)}`, channelPageSchema, {
        tab: o.tab ?? "videos",
        continuation: o.continuation,
        cache: o.cache,
      }),
    search: (
      q: string,
      o: {
        uploadDate?: UploadDate;
        /** Channels only, instead of mostly videos. */
        channels?: boolean;
        continuation?: string;
      } = {},
    ) =>
      get("/api/search", searchResultSchema, {
        q,
        date: o.uploadDate,
        type: o.channels ? "channel" : undefined,
        continuation: o.continuation,
      }),
    suggestions: (q: string) =>
      get("/api/suggestions", z.array(z.string()), { q }),
    playlist: (playlistId: string, o: { continuation?: string } = {}) =>
      get(`/api/playlist/${id(playlistId)}`, playlistPageSchema, {
        continuation: o.continuation,
      }),
    live: (o: CacheOption = {}) =>
      get("/api/live", z.object({ videos: z.array(videoSummarySchema) }), {
        cache: o.cache,
      }),
    resolveChannel: async (urlOrHandle: string) =>
      (
        await get(
          "/api/resolve",
          z.object({ channelId: z.string().nullable() }),
          { url: urlOrHandle },
        )
      ).channelId,
    music: {
      home: () => get("/api/music/home", musicShelvesSchema),
      explore: () => get("/api/music/explore", musicShelvesSchema),
      moods: () => get("/api/music/moods", musicMoodsSchema),
      mood: (params: string) =>
        get(`/api/music/mood/${id(params)}`, musicShelvesSchema),
      search: (q: string) =>
        get("/api/music/search", musicSearchResultSchema, { q }),
      artist: (channelId: string) =>
        get(`/api/music/artist/${id(channelId)}`, musicArtistPageSchema),
      album: (albumId: string) =>
        get(`/api/music/album/${id(albumId)}`, musicCollectionSchema),
      playlist: (playlistId: string) =>
        get(`/api/music/playlist/${id(playlistId)}`, musicCollectionSchema),
      upNext: (videoId: string) =>
        get(`/api/music/upnext/${id(videoId)}`, musicUpNextSchema),
      lyrics: (videoId: string) =>
        get(`/api/music/lyrics/${id(videoId)}`, musicLyricsSchema),
    },
    kids: {
      home: (who: KidsWho, o: { category?: string } = {}) =>
        get("/api/kids/home", kidsHomeSchema, {
          ...kidsQuery(who),
          category: o.category,
        }),
      search: (who: KidsWho, q: string, o: { continuation?: string } = {}) =>
        get("/api/kids/search", kidsItemsSchema, {
          ...kidsQuery(who),
          q,
          continuation: o.continuation,
        }),
      channel: (
        who: KidsWho,
        channelId: string,
        o: { continuation?: string } = {},
      ) =>
        get(`/api/kids/channel/${id(channelId)}`, kidsChannelPageSchema, {
          ...kidsQuery(who),
          continuation: o.continuation,
        }),
      related: (who: KidsWho, videoId: string) =>
        get(
          `/api/kids/related/${id(videoId)}`,
          kidsItemsSchema,
          kidsQuery(who),
        ),
    },
  };
}

/**
 * `only`: answer from the gateway's cache (fresh or stale) or fail with
 * `isNotCached`, never waiting on YouTube; `refresh`: ask YouTube even over a
 * fresh entry.
 */
export type CacheOption = { cache?: "only" | "refresh" };

/** The gateway had nothing cached for a `cache: "only"` request. */
export function isNotCached(error: unknown): boolean {
  return error instanceof GatewayError && error.status === 404;
}

export type GatewayClient = ReturnType<typeof createGatewayClient>;
