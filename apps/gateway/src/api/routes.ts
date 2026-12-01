import { timingSafeEqual } from "node:crypto";
import {
  channelTabSchema,
  continuationSchema,
  kidsAgeSchema,
  uploadDateSchema,
  type VideoDetail,
  type VideoSummary,
  videoSummarySchema,
} from "@owntube/contracts/model";
import type { Catalog } from "@owntube/youtube/catalog";
import type { KidsCatalog } from "@owntube/youtube/kids";
import type { MusicCatalog } from "@owntube/youtube/music";
import { type Context, Hono } from "hono";
import { z } from "zod";
import { type CacheMode, NotCached, TtlCache } from "./cache.ts";
import type { CacheStore } from "./store.ts";

const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const CHANNEL_ID = /^UC[A-Za-z0-9_-]{22}$/;
const PLAYLIST_ID = /^[A-Za-z0-9_-]{2,64}$/;
const MOOD_PARAMS = /^[A-Za-z0-9_-]{4,200}$/;
const ALBUM_ID = /^MPREb_[A-Za-z0-9_-]{5,40}$/;
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

const BATCH_MAX = 100;
const BATCH_CONCURRENCY = 4;
/** Background refreshes of stale list rows: fewer lanes, nobody is waiting. */
const REFRESH_CONCURRENCY = 2;
/** How long a video YouTube would not describe is left out without asking again. */
const FAILED_FOR = HOUR;

/** A video page's list-row fields. */
function summaryOf(d: VideoDetail): VideoSummary {
  return videoSummarySchema.parse(d);
}

/** `work` over `items`, at most `limit` at a time, results in order. */
async function mapLimited<T, R>(
  items: readonly T[],
  limit: number,
  work: (item: T) => Promise<R>,
): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const lane = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await work(items[i] as T);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, lane),
  );
  return out;
}

/** How long answers stay fresh, and how long a stale one may stand in when YouTube fails. */
const POLICY = {
  // A live or upcoming video changes state (goes live, ends), so it is asked again soon.
  video: {
    ttl: (v: VideoDetail) => (v.live === "none" ? 30 * MINUTE : MINUTE),
    stale: 24 * HOUR,
  },
  channel: { ttl: 30 * MINUTE, stale: 24 * HOUR },
  search: { ttl: 6 * HOUR, stale: 24 * HOUR },
  suggestions: { ttl: 24 * HOUR, stale: 7 * 24 * HOUR },
  comments: { ttl: 30 * MINUTE, stale: 24 * HOUR },
  playlist: { ttl: 30 * MINUTE, stale: 24 * HOUR },
  live: { ttl: 5 * MINUTE, stale: HOUR },
  resolve: { ttl: 7 * 24 * HOUR, stale: 30 * 24 * HOUR },
  // YouTube Music: shelves and charts move slowly; albums hardly ever.
  musicHome: { ttl: HOUR, stale: 24 * HOUR },
  musicExplore: { ttl: HOUR, stale: 24 * HOUR },
  musicSearch: { ttl: 6 * HOUR, stale: 24 * HOUR },
  musicArtist: { ttl: 6 * HOUR, stale: 7 * 24 * HOUR },
  musicAlbum: { ttl: 24 * HOUR, stale: 30 * 24 * HOUR },
  musicPlaylist: { ttl: 30 * MINUTE, stale: 24 * HOUR },
  musicUpNext: { ttl: 6 * HOUR, stale: 24 * HOUR },
  musicLyrics: { ttl: 7 * 24 * HOUR, stale: 30 * 24 * HOUR },
  musicMoods: { ttl: 24 * HOUR, stale: 30 * 24 * HOUR },
  musicMood: { ttl: 6 * HOUR, stale: 7 * 24 * HOUR },
  kidsHome: { ttl: HOUR, stale: 24 * HOUR },
  kidsSearch: { ttl: 6 * HOUR, stale: 24 * HOUR },
  kidsChannel: { ttl: HOUR, stale: 24 * HOUR },
  kidsRelated: { ttl: 6 * HOUR, stale: 24 * HOUR },
  // List rows (`/api/videos`): a title or thumbnail rarely changes, so a stale
  // row is shown at once and refreshed behind it. Small, so kept long.
  summary: {
    ttl: (v: VideoSummary) => (v.live === "none" ? 30 * MINUTE : MINUTE),
    stale: 30 * 24 * HOUR,
  },
};

/**
 * The catalogue API the web app reads (`/api/*`, JSON in the shape of
 * `@owntube/contracts`). Not public: requests carry the shared key as a
 * bearer token, and only `/media/*` is routed to the gateway from outside.
 */
export function apiRoutes(
  catalog: Catalog,
  apiKey: string,
  store?: CacheStore,
  music?: MusicCatalog,
  kids?: KidsCatalog,
): Hono {
  const app = new Hono();
  const cache = new TtlCache(store ? { store } : {});
  const expected = Buffer.from(`Bearer ${apiKey}`);

  app.use("/api/*", async (c, next) => {
    const given = Buffer.from(c.req.header("authorization") ?? "");
    if (given.length !== expected.length || !timingSafeEqual(given, expected))
      return c.json({ error: "unauthorized" }, 401);
    await next();
  });

  // `?cache=only` answers from the cache or not at all; `?cache=refresh` asks YouTube again.
  const cached = <T>(
    c: Context,
    kind: keyof typeof POLICY,
    key: string,
    load: () => Promise<T>,
  ) => {
    const asked = c.req.query("cache");
    const mode: CacheMode =
      asked === "only" || asked === "refresh" ? asked : "normal";
    // Each kind's loader answers the type its policy reads.
    const policy = POLICY[kind] as {
      ttl: number | ((v: T) => number);
      stale: number;
    };
    return cache.get(`${kind}:${key}`, policy.ttl, policy.stale, load, mode);
  };

  // List rows: `summary:<id>`, loaded from (and alongside) the video page.
  const summaryKey = (id: string) => `summary:${id}`;
  const loadSummary = (id: string, mode: CacheMode = "normal") =>
    cache.get(
      summaryKey(id),
      POLICY.summary.ttl,
      POLICY.summary.stale,
      () =>
        cache
          .get(
            `video:${id}`,
            POLICY.video.ttl,
            POLICY.video.stale,
            () => catalog.video(id),
            mode,
          )
          .then(summaryOf),
      mode,
    );
  /** A row on hand: its own entry, else one from a cached video page. */
  const onHand = (
    id: string,
  ): { value: VideoSummary; age: number } | undefined => {
    const row = cache.peek<VideoSummary>(summaryKey(id), POLICY.summary.stale);
    if (row) return row;
    const page = cache.peek<VideoDetail>(`video:${id}`, POLICY.video.stale);
    return page ? { value: summaryOf(page.value), age: page.age } : undefined;
  };

  const failed = new Map<string, number>();
  const recentlyFailed = (id: string) => {
    const at = failed.get(id);
    if (at === undefined) return false;
    if (Date.now() - at < FAILED_FOR) return true;
    failed.delete(id);
    return false;
  };

  const refreshing = new Set<string>();
  const refreshLater = (ids: readonly string[]) => {
    const todo = ids.filter((id) => !refreshing.has(id));
    for (const id of todo) refreshing.add(id);
    void mapLimited(todo, REFRESH_CONCURRENCY, (id) =>
      loadSummary(id, "refresh")
        .catch(() => undefined)
        .finally(() => refreshing.delete(id)),
    );
  };

  const answer = async (c: Context, work: () => Promise<unknown>) => {
    try {
      return c.json(await work());
    } catch (error) {
      if (error instanceof NotCached)
        return c.json({ error: "not cached" }, 404);
      return c.json(
        {
          error: "upstream",
          reason: error instanceof Error ? error.message : String(error),
        },
        502,
      );
    }
  };

  const continuation = (c: Context) => {
    const parsed = continuationSchema
      .optional()
      .safeParse(c.req.query("continuation") || undefined);
    return parsed.success ? parsed.data : undefined;
  };

  app.get("/api/video/:id", (c) => {
    const id = c.req.param("id");
    if (!VIDEO_ID.test(id)) return c.json({ error: "bad video id" }, 400);
    return answer(c, () => cached(c, "video", id, () => catalog.video(id)));
  });

  // Summaries for a list of ids (queue, history, saved, playlists), out of the
  // same per-video cache as the video page. Ids YouTube will not describe are
  // left out; the caller keeps what it stored.
  // Summaries for a list of ids (queue, history, saved, playlists). Any row
  // still on hand is served at once and refreshed in the background when
  // stale, so a long playlist does not wait on hundreds of video pages; only
  // ids never seen are loaded first. Ids YouTube will not describe are left
  // out (and not asked again for a while); the caller keeps what it stored.
  app.get("/api/videos", async (c) => {
    const ids = [
      ...new Set((c.req.query("ids") ?? "").split(",").filter(Boolean)),
    ];
    if (
      ids.length === 0 ||
      ids.length > BATCH_MAX ||
      !ids.every((id) => VIDEO_ID.test(id))
    )
      return c.json({ error: `1 to ${BATCH_MAX} video ids` }, 400);
    const asked = c.req.query("cache");
    const mode: CacheMode =
      asked === "only" || asked === "refresh" ? asked : "normal";

    const found = new Map<string, VideoSummary>();
    const missing: string[] = [];
    const stale: string[] = [];
    for (const id of ids) {
      const row = onHand(id);
      if (row && mode !== "refresh") {
        found.set(id, row.value);
        if (row.age >= POLICY.summary.ttl(row.value)) stale.push(id);
      } else if (mode === "refresh" || !recentlyFailed(id)) missing.push(id);
    }
    if (mode !== "only") {
      await mapLimited(missing, BATCH_CONCURRENCY, (id) =>
        loadSummary(id, mode).then(
          (v) => found.set(id, v),
          () => {
            if (failed.size >= 10_000) failed.clear();
            failed.set(id, Date.now());
          },
        ),
      );
      if (mode === "normal") refreshLater(stale);
    }
    return c.json({
      videos: ids.flatMap((id) => {
        const v = found.get(id);
        return v ? [v] : [];
      }),
    });
  });

  app.get("/api/video/:id/comments", (c) => {
    const id = c.req.param("id");
    const sort = c.req.query("sort") === "new" ? "new" : "top";
    if (!VIDEO_ID.test(id)) return c.json({ error: "bad video id" }, 400);
    const next = continuation(c);
    return answer(c, () =>
      cached(c, "comments", `${id}:${sort}:${next ?? ""}`, () =>
        catalog.comments(id, sort, next),
      ),
    );
  });

  app.get("/api/channel/:id", (c) => {
    const id = c.req.param("id");
    const tab = channelTabSchema.safeParse(c.req.query("tab") ?? "videos");
    if (!CHANNEL_ID.test(id) || !tab.success)
      return c.json({ error: "bad channel id or tab" }, 400);
    const next = continuation(c);
    return answer(c, () =>
      cached(c, "channel", `${id}:${tab.data}:${next ?? ""}`, () =>
        catalog.channel(id, tab.data, next),
      ),
    );
  });

  app.get("/api/search", (c) => {
    const q = z.string().trim().min(1).max(200).safeParse(c.req.query("q"));
    const date = uploadDateSchema.optional().safeParse(c.req.query("date"));
    if (!q.success || !date.success)
      return c.json({ error: "bad query or date" }, 400);
    const next = continuation(c);
    const uploadDate = date.data;
    return answer(c, () =>
      cached(c, "search", `${q.data}:${uploadDate ?? ""}:${next ?? ""}`, () =>
        catalog.search(q.data, {
          ...(uploadDate ? { uploadDate } : {}),
          ...(next ? { continuation: next } : {}),
        }),
      ),
    );
  });

  app.get("/api/suggestions", (c) => {
    const q = z.string().trim().min(1).max(200).safeParse(c.req.query("q"));
    if (!q.success) return c.json({ error: "bad query" }, 400);
    return answer(c, () =>
      cached(c, "suggestions", q.data, () => catalog.suggestions(q.data)),
    );
  });

  app.get("/api/playlist/:id", (c) => {
    const id = c.req.param("id");
    if (!PLAYLIST_ID.test(id)) return c.json({ error: "bad playlist id" }, 400);
    const next = continuation(c);
    return answer(c, () =>
      cached(c, "playlist", `${id}:${next ?? ""}`, () =>
        catalog.playlist(id, next),
      ),
    );
  });

  app.get("/api/live", (c) =>
    answer(c, () => cached(c, "live", "", () => catalog.live())),
  );

  app.get("/api/resolve", (c) => {
    const target = z
      .string()
      .trim()
      .min(2)
      .max(300)
      .safeParse(c.req.query("url"));
    if (!target.success) return c.json({ error: "bad url" }, 400);
    return answer(c, () =>
      cached(c, "resolve", target.data, async () => ({
        channelId: (await catalog.resolveChannel(target.data)) ?? null,
      })),
    );
  });

  if (music) musicRoutes(app, music, cached, answer);
  if (kids) kidsRoutes(app, kids, cached, answer);

  return app;
}

/** YouTube Music: `/api/music/*`, through the same cache as the rest of the catalogue. */
function musicRoutes(
  app: Hono,
  music: MusicCatalog,
  cached: <T>(
    c: Context,
    kind: keyof typeof POLICY,
    key: string,
    load: () => Promise<T>,
  ) => Promise<T>,
  answer: (c: Context, work: () => Promise<unknown>) => Promise<Response>,
): void {
  app.get("/api/music/home", (c) =>
    answer(c, () => cached(c, "musicHome", "", () => music.home())),
  );
  app.get("/api/music/explore", (c) =>
    answer(c, () => cached(c, "musicExplore", "", () => music.explore())),
  );
  app.get("/api/music/moods", (c) =>
    answer(c, () => cached(c, "musicMoods", "", () => music.moods())),
  );
  app.get("/api/music/mood/:params", (c) => {
    const params = c.req.param("params");
    if (!MOOD_PARAMS.test(params))
      return c.json({ error: "bad mood params" }, 400);
    return answer(c, () =>
      cached(c, "musicMood", params, () => music.mood(params)),
    );
  });
  app.get("/api/music/search", (c) => {
    const q = z.string().trim().min(1).max(200).safeParse(c.req.query("q"));
    if (!q.success) return c.json({ error: "bad query" }, 400);
    return answer(c, () =>
      cached(c, "musicSearch", q.data, () => music.search(q.data)),
    );
  });
  app.get("/api/music/artist/:id", (c) => {
    const id = c.req.param("id");
    if (!CHANNEL_ID.test(id)) return c.json({ error: "bad artist id" }, 400);
    return answer(c, () =>
      cached(c, "musicArtist", id, () => music.artist(id)),
    );
  });
  app.get("/api/music/album/:id", (c) => {
    const id = c.req.param("id");
    if (!ALBUM_ID.test(id)) return c.json({ error: "bad album id" }, 400);
    return answer(c, () => cached(c, "musicAlbum", id, () => music.album(id)));
  });
  app.get("/api/music/playlist/:id", (c) => {
    const id = c.req.param("id");
    if (!PLAYLIST_ID.test(id)) return c.json({ error: "bad playlist id" }, 400);
    return answer(c, () =>
      cached(c, "musicPlaylist", id, () => music.playlist(id)),
    );
  });
  app.get("/api/music/upnext/:id", (c) => {
    const id = c.req.param("id");
    if (!VIDEO_ID.test(id)) return c.json({ error: "bad video id" }, 400);
    return answer(c, () =>
      cached(c, "musicUpNext", id, () => music.upNext(id)),
    );
  });
  app.get("/api/music/lyrics/:id", (c) => {
    const id = c.req.param("id");
    if (!VIDEO_ID.test(id)) return c.json({ error: "bad video id" }, 400);
    return answer(c, () =>
      cached(c, "musicLyrics", id, () => music.lyrics(id)),
    );
  });
}

/**
 * YouTube Kids: `/api/kids/*`. Every route takes `?age=` (preschool, younger,
 * older): YouTube Kids picks its content by age level, so it is part of the
 * cache key.
 */
function kidsRoutes(
  app: Hono,
  kids: KidsCatalog,
  cached: <T>(
    c: Context,
    kind: keyof typeof POLICY,
    key: string,
    load: () => Promise<T>,
  ) => Promise<T>,
  answer: (c: Context, work: () => Promise<unknown>) => Promise<Response>,
): void {
  const ageOf = (c: Context) =>
    kidsAgeSchema.default("younger").safeParse(c.req.query("age"));
  const continuationOf = (c: Context) =>
    continuationSchema.optional().safeParse(c.req.query("continuation"));

  app.get("/api/kids/home", (c) => {
    const age = ageOf(c);
    const category = z
      .string()
      .regex(/^[A-Za-z0-9_%=-]{1,100}$/)
      .optional()
      .safeParse(c.req.query("category"));
    if (!age.success || !category.success)
      return c.json({ error: "bad query" }, 400);
    const home = () =>
      cached(c, "kidsHome", `${age.data}:`, () => kids.home(age.data));
    if (!category.data) return answer(c, home);
    const params = category.data;
    // A category's page names only itself: the tabs come from the home page.
    return answer(c, async () => {
      const [all, page] = await Promise.all([
        home(),
        cached(c, "kidsHome", `${age.data}:${params}`, () =>
          kids.home(age.data, params),
        ),
      ]);
      return { ...page, categories: all.categories };
    });
  });
  app.get("/api/kids/search", (c) => {
    const age = ageOf(c);
    const q = z.string().trim().min(1).max(200).safeParse(c.req.query("q"));
    const continuation = continuationOf(c);
    if (!age.success || !q.success || !continuation.success)
      return c.json({ error: "bad query" }, 400);
    return answer(c, () =>
      cached(
        c,
        "kidsSearch",
        `${age.data}:${q.data}:${continuation.data ?? ""}`,
        () => kids.search(age.data, q.data, continuation.data),
      ),
    );
  });
  app.get("/api/kids/channel/:id", (c) => {
    const id = c.req.param("id");
    const age = ageOf(c);
    const continuation = continuationOf(c);
    if (!CHANNEL_ID.test(id) || !age.success || !continuation.success)
      return c.json({ error: "bad query" }, 400);
    return answer(c, () =>
      cached(
        c,
        "kidsChannel",
        `${age.data}:${id}:${continuation.data ?? ""}`,
        () => kids.channel(age.data, id, continuation.data),
      ),
    );
  });
  app.get("/api/kids/related/:id", (c) => {
    const id = c.req.param("id");
    const age = ageOf(c);
    if (!VIDEO_ID.test(id) || !age.success)
      return c.json({ error: "bad query" }, 400);
    return answer(c, () =>
      cached(c, "kidsRelated", `${age.data}:${id}`, () =>
        kids.related(age.data, id),
      ),
    );
  });
}
