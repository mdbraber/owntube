import type {
  MusicArtistPage,
  MusicArtistRef,
  MusicCollection,
  MusicItem,
  MusicKind,
  MusicLyrics,
  MusicMoods,
  MusicSearchResult,
  MusicShelf,
  MusicShelves,
  MusicUpNext,
} from "@owntube/contracts/model";
import { type Innertube, YTNodes } from "youtubei.js";
import { toImages } from "./images.ts";

/**
 * YouTube Music's catalogue (youtubei.js's `music` client), mapped into
 * `@owntube/contracts`. Pages are read as YouTube Music serves them to a
 * signed-out visitor: no library, likes or personal recommendations.
 */
export class MusicCatalog {
  readonly #yt: () => Promise<Innertube>;

  constructor(options: { yt: () => Promise<Innertube> }) {
    this.#yt = options.yt;
  }

  /** The home page, with its first continuation (YouTube serves three shelves at a time). */
  async home(): Promise<MusicShelves> {
    const music = (await this.#yt()).music;
    const first = await music.getHomeFeed();
    const shelves = shelvesOf(first.sections);
    if (first.has_continuation) {
      const more = await first.getContinuation().catch(() => undefined);
      if (more) shelves.push(...shelvesOf(more.sections));
    }
    return { shelves };
  }

  /** New releases, trending and new music videos (Moods & genres are left out). */
  async explore(): Promise<MusicShelves> {
    const explore = await (await this.#yt()).music.getExplore();
    return { shelves: shelvesOf(explore.sections) };
  }

  /** Moods & genres, grouped as YouTube Music groups them. */
  async moods(): Promise<MusicMoods> {
    const yt = await this.#yt();
    const page = await yt.actions.execute("/browse", {
      browseId: "FEmusic_moods_and_genres",
      client: "YTMUSIC",
      parse: true,
    });
    const groups: MusicMoods["groups"] = [];
    for (const section of sectionsOf(page)) {
      const items = asArray(section.items ?? section.contents);
      const moods = items.flatMap((button) => {
        if (kindOf(button) !== "MusicNavigationButton") return [];
        const params = (
          button.endpoint as { payload?: { params?: string } } | undefined
        )?.payload?.params;
        const title = text(button.button_text);
        return params && title ? [{ title, params }] : [];
      });
      const header = section.header as Node | undefined;
      const title = text(header?.title) ?? "";
      if (moods.length > 0) groups.push({ title, moods });
    }
    return { groups };
  }

  /** A mood's or genre's page: shelves of playlists. */
  async mood(params: string): Promise<MusicShelves> {
    const yt = await this.#yt();
    const page = await yt.actions.execute("/browse", {
      browseId: "FEmusic_moods_and_genres_category",
      params,
      client: "YTMUSIC",
      parse: true,
    });
    return { shelves: shelvesOf(sectionsOf(page)) };
  }

  async search(query: string): Promise<MusicSearchResult> {
    const result = await (await this.#yt()).music.search(query);
    const out: MusicSearchResult = {
      songs: [],
      videos: [],
      albums: [],
      artists: [],
      playlists: [],
    };
    const seen = new Set<string>();
    const add = (item: MusicItem | undefined) => {
      if (!item || seen.has(`${item.kind}:${item.id}`)) return;
      seen.add(`${item.kind}:${item.id}`);
      const list = {
        song: out.songs,
        video: out.videos,
        album: out.albums,
        artist: out.artists,
        playlist: out.playlists,
      }[item.kind];
      list.push(item);
    };
    for (const section of (result.contents ?? []) as unknown as Node[]) {
      if (kindOf(section) === "MusicCardShelf") {
        const top = topResultOf(section);
        if (top) {
          out.top = top;
          seen.add(`${top.kind}:${top.id}`);
        }
      }
      for (const node of asArray(section.contents)) add(itemOf(node));
    }
    return out;
  }

  async artist(channelId: string): Promise<MusicArtistPage> {
    const page = await (await this.#yt()).music.getArtist(channelId);
    const header = page.header as unknown as Node | undefined;
    const description = text(header?.description);
    const artistRef = { name: text(header?.title) ?? "", channelId };
    // An artist's own shelves leave the artist off its albums and singles.
    const shelves = shelvesOf(page.sections).map((shelf) => ({
      ...shelf,
      items: shelf.items.map((item) =>
        item.artists.length > 0 || item.kind === "artist"
          ? item
          : { ...item, artists: [artistRef] },
      ),
    }));
    return {
      artist: {
        channelId,
        name: artistRef.name,
        ...(description ? { description } : {}),
        thumbnails: imagesOf(header?.thumbnail),
      },
      shelves,
    };
  }

  async album(albumId: string): Promise<MusicCollection> {
    const page = await (await this.#yt()).music.getAlbum(albumId);
    const header = collectionHeader(page.header as unknown as Node | undefined);
    const playlistId = page.url
      ? (new URL(page.url).searchParams.get("list") ?? undefined)
      : undefined;
    // Album tracks carry neither the album's artist nor its cover.
    const tracks = asArray(page.contents as unknown)
      .map(itemOf)
      .filter((t): t is MusicItem => t?.kind === "song" || t?.kind === "video")
      .map((t) => ({
        ...t,
        kind: "song" as const,
        artists: t.artists.length > 0 ? t.artists : header.artists,
        album: t.album ?? { id: albumId, name: header.title },
        thumbnails: t.thumbnails.length > 0 ? t.thumbnails : header.thumbnails,
      }));
    return {
      kind: "album",
      id: albumId,
      ...header,
      ...(playlistId ? { playlistId } : {}),
      tracks,
    };
  }

  async playlist(playlistId: string): Promise<MusicCollection> {
    const first = await (await this.#yt()).music.getPlaylist(playlistId);
    const header = collectionHeader(
      first.header as unknown as Node | undefined,
    );
    // YouTube serves about 100 tracks a page; follow on, up to PLAYLIST_MAX.
    const tracks: MusicItem[] = [];
    let page: typeof first | undefined = first;
    for (let n = 0; page && n < PLAYLIST_PAGES; n++) {
      tracks.push(
        ...asArray(page.items as unknown)
          .map(itemOf)
          .filter(
            (t): t is MusicItem => t?.kind === "song" || t?.kind === "video",
          ),
      );
      if (tracks.length >= PLAYLIST_MAX || !page.has_continuation) break;
      page = await page.getContinuation().catch(() => undefined);
    }
    tracks.splice(PLAYLIST_MAX);
    return {
      kind: "playlist",
      id: playlistId,
      ...header,
      playlistId,
      tracks,
    };
  }

  /** YouTube Music's radio for a track ("automix"), the track itself first. */
  async upNext(videoId: string): Promise<MusicUpNext> {
    const panel = await (await this.#yt()).music.getUpNext(videoId, true);
    const tracks: MusicItem[] = [];
    const seen = new Set<string>();
    for (const raw of asArray(panel.contents as unknown)) {
      // A track YouTube offers in two versions (song, video) comes wrapped; the first is the one it plays.
      const node =
        kindOf(raw) === "PlaylistPanelVideoWrapper"
          ? (raw.primary as Node | undefined)
          : raw;
      const track = node ? panelTrackOf(node) : undefined;
      if (track && !seen.has(track.id)) {
        seen.add(track.id);
        tracks.push(track);
      }
    }
    return { tracks };
  }

  async lyrics(videoId: string): Promise<MusicLyrics> {
    // youtubei.js throws when a track has no lyrics tab.
    const shelf = await (await this.#yt()).music
      .getLyrics(videoId)
      .catch(() => undefined);
    const body = text((shelf as unknown as Node | undefined)?.description);
    if (!body) return { lyrics: null };
    const source = text((shelf as unknown as Node).footer)?.replace(
      /^Source:\s*/i,
      "",
    );
    return { lyrics: { text: body, ...(source ? { source } : {}) } };
  }
}

/** Most tracks a playlist page lists, and most pages read for it. */
const PLAYLIST_MAX = 500;
const PLAYLIST_PAGES = 6;

/** youtubei.js's parsed nodes, read structurally. */
type Node = Record<string, unknown> & { constructor?: { name?: string } };

function kindOf(node: unknown): string | undefined {
  return (node as Node | undefined)?.constructor?.name;
}

function asArray(value: unknown): Node[] {
  return Array.isArray(value) ? (value as Node[]) : [];
}

/** A youtubei.js Text, or a plain string; nothing when empty or YouTube's "N/A". */
function text(value: unknown): string | undefined {
  if (value === undefined || value === null) return undefined;
  const s = (
    typeof value === "string"
      ? value
      : typeof (value as { toString?: unknown }).toString === "function"
        ? String(value)
        : ""
  ).trim();
  return s && s !== "N/A" && s !== "[object Object]" ? s : undefined;
}

/** A thumbnail list, whether youtubei.js gives it bare or as a `MusicThumbnail`. */
function imagesOf(value: unknown): MusicItem["thumbnails"] {
  const list = Array.isArray(value)
    ? value
    : (value as { contents?: unknown } | undefined)?.contents;
  return toImages(
    Array.isArray(list)
      ? (list as Array<{ url: string; width?: number; height?: number }>)
      : undefined,
  );
}

function artistsOf(node: Node): MusicArtistRef[] {
  const list = [node.artists, node.authors].find(
    (l) => Array.isArray(l) && l.length > 0,
  ) as Array<{ name?: string; channel_id?: string }> | undefined;
  const author = node.author as
    | { name?: string; channel_id?: string }
    | undefined;
  const refs = list ?? (author?.name ? [author] : []);
  return refs
    .filter((a) => a.name && a.name !== "N/A")
    .map((a) => ({
      name: a.name as string,
      ...(a.channel_id ? { channelId: a.channel_id } : {}),
    }));
}

const KINDS: Record<string, MusicKind> = {
  song: "song",
  video: "video",
  album: "album",
  artist: "artist",
  playlist: "playlist",
  library_artist: "artist",
};

/** The browse page a navigation endpoint opens. */
function pageTypeOf(endpoint: unknown): string | undefined {
  return (
    endpoint as
      | {
          payload?: {
            browseEndpointContextSupportedConfigs?: {
              browseEndpointContextMusicConfig?: { pageType?: string };
            };
          };
        }
      | undefined
  )?.payload?.browseEndpointContextSupportedConfigs
    ?.browseEndpointContextMusicConfig?.pageType;
}

/** A shelf's item (`MusicTwoRowItem` or `MusicResponsiveListItem`); nothing for kinds OwnTube does not show. */
function itemOf(node: Node | undefined): MusicItem | undefined {
  if (!node) return undefined;
  const k = kindOf(node);
  if (k !== "MusicTwoRowItem" && k !== "MusicResponsiveListItem")
    return undefined;
  let kind = KINDS[String(node.item_type)];
  // Singles and EPs list as albums; a few playlists only say so in their endpoint.
  const pageType = pageTypeOf(node.endpoint);
  if (!kind && pageType === "MUSIC_PAGE_TYPE_ALBUM") kind = "album";
  if (!kind && pageType === "MUSIC_PAGE_TYPE_PLAYLIST") kind = "playlist";
  if (!kind) return undefined;
  let id = typeof node.id === "string" ? node.id : undefined;
  if (!id) return undefined;
  // A playlist's browse id is its playlist id behind "VL".
  if (kind === "playlist" && id.startsWith("VL")) id = id.slice(2);
  const title =
    text(node.title) ??
    text(node.name) ??
    text((node.flex_columns as Node[] | undefined)?.[0]?.title) ??
    "";
  const subtitle =
    text(node.subtitle) ??
    text((node.flex_columns as Node[] | undefined)?.[1]?.title);
  const album = node.album as { id?: string; name?: string } | undefined;
  const duration = (node.duration as { seconds?: number } | undefined)?.seconds;
  const year = text(node.year);
  return {
    kind,
    id,
    title,
    ...(subtitle ? { subtitle } : {}),
    artists: kind === "artist" ? [] : artistsOf(node),
    ...(album?.id && album.name
      ? { album: { id: album.id, name: album.name } }
      : {}),
    ...(typeof duration === "number" && duration > 0
      ? { durationSec: Math.round(duration) }
      : {}),
    ...(year ? { year } : {}),
    thumbnails: imagesOf(node.thumbnail),
  };
}

/** A radio track (`PlaylistPanelVideo`). */
function panelTrackOf(node: Node): MusicItem | undefined {
  if (kindOf(node) !== "PlaylistPanelVideo") return undefined;
  const id = typeof node.video_id === "string" ? node.video_id : undefined;
  if (!id) return undefined;
  const album = node.album as { id?: string; name?: string } | undefined;
  const duration = (node.duration as { seconds?: number } | undefined)?.seconds;
  return {
    kind: "song",
    id,
    title: text(node.title) ?? "",
    artists: artistsOf(node),
    ...(album?.id && album.name
      ? { album: { id: album.id, name: album.name } }
      : {}),
    ...(typeof duration === "number" && duration > 0
      ? { durationSec: Math.round(duration) }
      : {}),
    thumbnails: imagesOf(node.thumbnail),
  };
}

/** A parsed browse response's sections, in page order (its first section list). */
function sectionsOf(page: unknown): Node[] {
  const memo = (
    page as { contents_memo?: { getType: (t: unknown) => unknown[] } }
  ).contents_memo;
  const list = memo?.getType(YTNodes.SectionList)[0] as Node | undefined;
  return asArray(list?.contents);
}

/** The shelves of a page, each with the items OwnTube can show (empty shelves dropped). */
function shelvesOf(sections: unknown): MusicShelf[] {
  const out: MusicShelf[] = [];
  for (const section of asArray(sections)) {
    const k = kindOf(section);
    if (k !== "MusicCarouselShelf" && k !== "MusicShelf" && k !== "Grid")
      continue;
    const header = section.header as Node | undefined;
    const title = text(header?.title) ?? text(section.title) ?? "";
    const items = asArray(section.contents ?? section.items)
      .map(itemOf)
      .filter((i): i is MusicItem => Boolean(i));
    if (items.length > 0) out.push({ title, items });
  }
  return out;
}

/** The search page's top result card: an artist, album or song. */
function topResultOf(card: Node): MusicItem | undefined {
  const endpoint = card.on_tap as
    | { payload?: Record<string, unknown> }
    | undefined;
  const payload = endpoint?.payload ?? {};
  const title = text(card.title) ?? "";
  const subtitle = text(card.subtitle);
  const thumbnails = imagesOf(card.thumbnail);
  const browseId =
    typeof payload.browseId === "string" ? payload.browseId : undefined;
  const videoId =
    typeof payload.videoId === "string" ? payload.videoId : undefined;
  const pageType = pageTypeOf(endpoint);
  const base = { title, ...(subtitle ? { subtitle } : {}), thumbnails };
  if (browseId && pageType === "MUSIC_PAGE_TYPE_ARTIST")
    return { kind: "artist", id: browseId, artists: [], ...base };
  if (browseId && pageType === "MUSIC_PAGE_TYPE_ALBUM")
    return { kind: "album", id: browseId, artists: [], ...base };
  if (browseId && pageType === "MUSIC_PAGE_TYPE_PLAYLIST")
    return {
      kind: "playlist",
      id: browseId.replace(/^VL/, ""),
      artists: [],
      ...base,
    };
  if (videoId) return { kind: "song", id: videoId, artists: [], ...base };
  return undefined;
}

/** An album's or playlist's header (`MusicResponsiveHeader`, or the older detail headers). */
function collectionHeader(header: Node | undefined): Pick<
  MusicCollection,
  "title" | "artists" | "thumbnails"
> & {
  subtitle?: string;
  secondSubtitle?: string;
  description?: string;
} {
  const strap = header?.strapline_text_one as Node | undefined;
  const strapName = text(strap);
  const strapRun = (strap?.runs as Node[] | undefined)?.[0];
  const strapId = (
    strapRun?.endpoint as { payload?: { browseId?: string } } | undefined
  )?.payload?.browseId;
  const author = header?.author as
    | { name?: string; channel_id?: string }
    | undefined;
  const artists: MusicArtistRef[] = strapName
    ? [
        {
          name: strapName,
          ...(strapId?.startsWith("UC") ? { channelId: strapId } : {}),
        },
      ]
    : author?.name
      ? [
          {
            name: author.name,
            ...(author.channel_id ? { channelId: author.channel_id } : {}),
          },
        ]
      : [];
  const subtitle = text(header?.subtitle);
  const secondSubtitle = text(header?.second_subtitle);
  const descriptionNode = header?.description as Node | undefined;
  const description =
    text(descriptionNode?.description) ??
    (typeof header?.description === "string"
      ? text(header.description)
      : undefined);
  return {
    title: text(header?.title) ?? "",
    ...(subtitle ? { subtitle } : {}),
    ...(secondSubtitle ? { secondSubtitle } : {}),
    ...(description ? { description } : {}),
    artists,
    thumbnails: imagesOf(header?.thumbnail),
  };
}
