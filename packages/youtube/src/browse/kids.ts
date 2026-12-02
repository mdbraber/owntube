import type {
  ChannelRef,
  ChannelSummary,
  Image,
  KidsAge,
  KidsCategory,
  KidsChannelPage,
  KidsHome,
  KidsItems,
  KidsPlaylist,
  VideoSummary,
} from "@owntube/contracts/model";
import type { Innertube } from "youtubei.js";
import { toImages } from "./images.ts";
import { parseClock, parseCount } from "./text.ts";

/**
 * YouTube Kids' catalogue, read as its web app (`WEB_KIDS`) sees it signed
 * out. Responses are read raw: they are all compact video, channel and playlist
 * renderers, which youtubei.js's Kids parser only partly knows.
 *
 * Playback is not here: the Kids client's player answers "UNPLAYABLE" to a
 * signed-out visitor, and the videos are ordinary videos the gateway already
 * plays.
 */
/**
 * Whom YouTube Kids picks for: the age level, and optionally the language
 * (`hl`, "nl") and country (`gl`, "NL"). Without them the gateway's own
 * apply: English, and the country YouTube sees the gateway in.
 */
export type KidsAudience = { age: KidsAge; hl?: string; gl?: string };

export class KidsCatalog {
  readonly #yt: () => Promise<Innertube>;

  constructor(options: { yt: () => Promise<Innertube> }) {
    this.#yt = options.yt;
  }

  /**
   * The home screen: its categories, and one category's videos (YouTube Kids
   * picks one when none is given). A category's own page lists only itself.
   */
  async home(who: KidsAudience, category?: string): Promise<KidsHome> {
    const data = await this.#call(who, "/browse", {
      browseId: "FEkids_home",
      ...(category ? { params: category } : {}),
    });
    const screen = (data.contents as Raw | undefined)?.kidsHomeScreenRenderer as
      | Raw
      | undefined;
    const anchors = asArray(screen?.anchors).map(
      (a) => (a as Raw).anchoredSectionRenderer as Raw | undefined,
    );
    const categories: KidsCategory[] = [];
    let open: Raw | undefined;
    for (const anchor of anchors) {
      if (!anchor) continue;
      const params = (
        (anchor.navigationEndpoint as Raw | undefined)?.browseEndpoint as
          | Raw
          | undefined
      )?.params;
      const assets = anchor.categoryAssets as Raw | undefined;
      const key = str(assets?.assetKey) ?? str(anchor.title)?.toLowerCase();
      if (typeof params !== "string" || !key) continue;
      const color = str(assets?.backgroundColor) ?? colorOf(data, params);
      categories.push({
        key,
        title: str(anchor.title) ?? key,
        ...(color ? { color } : {}),
        params: decodeURIComponent(params),
      });
      // Only the open category carries its content.
      if (anchor.content && !open) {
        open = anchor;
      }
    }
    categories.sort((a, b) => rank(a.key) - rank(b.key));
    const items = collect(open?.content, { counts: englishCounts(who) });
    const openKey = open
      ? (str((open.categoryAssets as Raw | undefined)?.assetKey) ??
        str(open.title)?.toLowerCase())
      : undefined;
    return { categories, ...(openKey ? { category: openKey } : {}), ...items };
  }

  async search(
    who: KidsAudience,
    query: string,
    continuation?: string,
  ): Promise<KidsItems> {
    const data = continuation
      ? await this.#call(who, "/search", { continuation })
      : await this.#call(who, "/search", { query });
    return collect(data, { counts: englishCounts(who) });
  }

  /** A channel's videos, as YouTube Kids shows them (only those approved for children). */
  async channel(
    who: KidsAudience,
    channelId: string,
    continuation?: string,
  ): Promise<KidsChannelPage> {
    const data = continuation
      ? await this.#call(who, "/browse", { continuation })
      : await this.#call(who, "/browse", { browseId: channelId });
    const header = (data.header as Raw | undefined)?.c4TabbedHeaderRenderer as
      | Raw
      | undefined;
    const subscribers = englishCounts(who)
      ? parseCount(text(header?.subscriberCountText))
      : undefined;
    const items = collect(data.contents ?? data.continuationContents, {
      counts: englishCounts(who),
    });
    return {
      channel: {
        channelId,
        name: text(header?.title) ?? str(header?.title) ?? "",
        avatars: images(header?.avatar),
        banners: images(header?.tvBanner ?? header?.banner),
        ...(subscribers ? { subscribers } : {}),
      },
      ...items,
    };
  }

  /** What YouTube Kids suggests after a video. */
  async related(who: KidsAudience, videoId: string): Promise<KidsItems> {
    const data = await this.#call(who, "/next", { videoId });
    const results = (
      (data.contents as Raw | undefined)?.twoColumnWatchNextResults as
        | Raw
        | undefined
    )?.secondaryResults;
    const items = collect(results, { counts: englishCounts(who) });
    // The list's own "load more" is for YouTube Kids' app, not ours.
    const { continuation: _, ...rest } = items;
    return rest;
  }

  async #call(who: KidsAudience, endpoint: string, args: Raw): Promise<Raw> {
    const yt = await this.#yt();
    const response = await yt.actions.execute(endpoint, {
      ...args,
      client: "YTKIDS",
      [KIDS_CORPUS_FIELD]: CORPUS[who.age],
      ...(who.hl ? { [KIDS_HL_FIELD]: who.hl } : {}),
      ...(who.gl ? { [KIDS_GL_FIELD]: who.gl } : {}),
    });
    return response.data as Raw;
  }
}

/**
 * Counts ("270,664 views", "1.08M subscribers") are read as English: in
 * another language ("270.664 weergaven") they would come out wrong, so they
 * are left out then (the Kids pages don't show them).
 */
function englishCounts(who: KidsAudience): boolean {
  return !who.hl || who.hl === "en" || who.hl.startsWith("en-");
}

/** YouTube Kids' own order; it lists the open category first. */
const CATEGORY_ORDER = ["shows", "music", "learning", "explore", "gaming"];
function rank(key: string): number {
  const i = CATEGORY_ORDER.indexOf(key);
  return i < 0 ? CATEGORY_ORDER.length : i;
}

/** youtubei.js puts its own Kids content settings in every Kids request. */
const CORPUS: Record<KidsAge, string> = {
  preschool: "KIDS_CORPUS_PREFERENCE_PRESCHOOL",
  younger: "KIDS_CORPUS_PREFERENCE_YOUNGER",
  older: "KIDS_CORPUS_PREFERENCE_TWEEN",
};
const KIDS_CORPUS_FIELD = "owntubeKidsCorpus";
const KIDS_HL_FIELD = "owntubeKidsHl";
const KIDS_GL_FIELD = "owntubeKidsGl";

/**
 * Wraps the fetch youtubei.js sends requests with, so a Kids request can pick
 * its age level, language and country: youtubei.js writes `corpusPreference`
 * ("younger"), `hl` and `gl` itself, and passes any other body field through.
 * Those fields are moved into the context.
 */
export function withKidsAge(fetchFn: typeof fetch): typeof fetch {
  return (input, init) => {
    const body = init?.body;
    if (typeof body !== "string" || !body.includes(KIDS_CORPUS_FIELD))
      return fetchFn(input, init);
    try {
      const json = JSON.parse(body) as Raw;
      const corpus = json[KIDS_CORPUS_FIELD];
      const hl = json[KIDS_HL_FIELD];
      const gl = json[KIDS_GL_FIELD];
      delete json[KIDS_CORPUS_FIELD];
      delete json[KIDS_HL_FIELD];
      delete json[KIDS_GL_FIELD];
      const client = (json.context as Raw | undefined)?.client as
        | Raw
        | undefined;
      const settings = (client?.kidsAppInfo as Raw | undefined)
        ?.contentSettings as Raw | undefined;
      if (settings && typeof corpus === "string")
        settings.corpusPreference = corpus;
      // YouTube Kids picks its videos (and names its categories) by these.
      if (client && typeof hl === "string") client.hl = hl;
      if (client && typeof gl === "string") client.gl = gl;
      return fetchFn(input, { ...init, body: JSON.stringify(json) });
    } catch {
      return fetchFn(input, init);
    }
  };
}

type Raw = Record<string, unknown>;

function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown): string | undefined {
  return typeof value === "string" && value ? value : undefined;
}

/** `{runs: [{text}]}` or `{simpleText}` → its text. */
function text(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const v = value as Raw;
  if (typeof v.simpleText === "string") return v.simpleText;
  const runs = asArray(v.runs)
    .map((r) => (r as Raw).text)
    .filter((t): t is string => typeof t === "string");
  return runs.length > 0 ? runs.join("") : undefined;
}

function images(value: unknown): Image[] {
  const list = asArray((value as Raw | undefined)?.thumbnails).filter(
    (t): t is { url: string; width?: number; height?: number } =>
      typeof (t as Raw).url === "string",
  );
  return toImages(list);
}

/** The colour of a category tab in the header, for anchors that leave it out. */
function colorOf(data: Raw, params: string): string | undefined {
  const tabs = asArray(
    (
      (data.header as Raw | undefined)?.kidsCategoriesHeaderRenderer as
        | Raw
        | undefined
    )?.categoryTabs,
  );
  for (const tab of tabs) {
    const r = (tab as Raw).kidsCategoryTabRenderer as Raw | undefined;
    const p = (
      (r?.endpoint as Raw | undefined)?.browseEndpoint as Raw | undefined
    )?.params;
    if (p === params)
      return str((r?.categoryAssets as Raw | undefined)?.backgroundColor);
  }
  return undefined;
}

function browseIdOf(endpoint: unknown): string | undefined {
  return str(
    ((endpoint as Raw | undefined)?.browseEndpoint as Raw | undefined)
      ?.browseId,
  );
}

/** The first run of a byline that links to a channel. */
function channelOf(byline: unknown): ChannelRef | undefined {
  for (const run of asArray((byline as Raw | undefined)?.runs)) {
    const r = run as Raw;
    const channelId = browseIdOf(r.navigationEndpoint);
    if (channelId?.startsWith("UC") && typeof r.text === "string")
      return { channelId, name: r.text, avatars: [] };
  }
  return undefined;
}

function videoOf(r: Raw, counts = true): VideoSummary | undefined {
  const videoId = str(r.videoId);
  if (!videoId) return undefined;
  const channel = channelOf(r.longBylineText ?? r.shortBylineText);
  const durationSec = parseClock(text(r.lengthText));
  const views = counts ? parseCount(text(r.viewCountText)) : undefined;
  const published = text(r.publishedTimeText);
  return {
    videoId,
    title: text(r.title) ?? "",
    ...(channel
      ? {
          channel: {
            ...channel,
            avatars: images(r.channelThumbnail),
          },
        }
      : {}),
    thumbnails: images(r.thumbnail),
    ...(durationSec ? { durationSec } : {}),
    ...(views ? { views } : {}),
    ...(published ? { published: { text: published } } : {}),
    live: "none",
    isShort: false,
  };
}

function channelSummaryOf(r: Raw, counts = true): ChannelSummary | undefined {
  const channelId =
    str(r.channelId) ?? browseIdOf(r.navigationEndpoint) ?? undefined;
  if (!channelId) return undefined;
  // YouTube Kids puts the subscriber count in `videoCountText` and the handle in `subscriberCountText`.
  const handle = text(r.subscriberCountText);
  const subscribers = counts ? parseCount(text(r.videoCountText)) : undefined;
  return {
    channelId,
    name: text(r.displayName) ?? text(r.title) ?? "",
    avatars: images(r.thumbnail),
    ...(handle?.startsWith("@") ? { handle } : {}),
    ...(subscribers ? { subscribers } : {}),
  };
}

function playlistOf(r: Raw): KidsPlaylist | undefined {
  const playlistId = str(r.playlistId);
  if (!playlistId) return undefined;
  const firstVideoId = str(
    (
      (r.navigationEndpoint as Raw | undefined)?.watchEndpoint as
        | Raw
        | undefined
    )?.videoId,
  );
  const count = Number.parseInt(text(r.videoCountShortText) ?? "", 10);
  const channel = channelOf(r.shortBylineText ?? r.longBylineText);
  return {
    playlistId,
    title: text(r.title) ?? "",
    thumbnails: images(r.thumbnail),
    ...(Number.isFinite(count) ? { videoCount: count } : {}),
    ...(channel ? { channel } : {}),
    ...(firstVideoId ? { firstVideoId } : {}),
  };
}

/**
 * Every video, channel and playlist under `root`, in document order, and the
 * last "load more" token (the list's own).
 */
export function collect(
  root: unknown,
  opts: { counts?: boolean } = {},
): KidsItems {
  const counts = opts.counts ?? true;
  const out: KidsItems = { videos: [], channels: [], playlists: [] };
  const seen = new Set<string>();
  const add = <T>(list: T[], key: string, value: T | undefined) => {
    if (!value || seen.has(key)) return;
    seen.add(key);
    list.push(value);
  };
  const walk = (node: unknown) => {
    if (Array.isArray(node)) {
      for (const child of node) walk(child);
      return;
    }
    if (!node || typeof node !== "object") return;
    const n = node as Raw;
    for (const [key, value] of Object.entries(n)) {
      if (!value || typeof value !== "object") continue;
      const v = value as Raw;
      if (key === "compactVideoRenderer") {
        const video = videoOf(v, counts);
        add(out.videos, `v:${video?.videoId}`, video);
      } else if (key === "compactChannelRenderer") {
        const channel = channelSummaryOf(v, counts);
        add(out.channels, `c:${channel?.channelId}`, channel);
      } else if (key === "compactPlaylistRenderer") {
        const playlist = playlistOf(v);
        add(out.playlists, `p:${playlist?.playlistId}`, playlist);
      } else if (key === "nextContinuationData") {
        const token = str(v.continuation);
        if (token) out.continuation = token;
      } else if (key === "continuationCommand") {
        const token = str(v.token);
        if (token) out.continuation = token;
      } else if (
        key !== "thumbnail" &&
        key !== "menu" &&
        key !== "trackingParams" &&
        key !== "responseContext"
      ) {
        walk(value);
      }
    }
  };
  walk(root);
  return out;
}
