import type {
  MusicCollection,
  MusicItem,
  MusicShelf,
} from "@owntube/contracts/model";
import { call } from "@/server/catalog";
import { gateway } from "@/server/gateway/client";
import { largestImage } from "@/server/gateway/map";

/**
 * YouTube Music for the web UI, read from the gateway (which caches). Like
 * the rest of the catalogue, each item keeps one image: the largest.
 */

export type WebMusicItem = Omit<MusicItem, "thumbnails"> & {
  thumbnailUrl?: string;
};
export type WebMusicShelf = { title: string; items: WebMusicItem[] };
export type WebMusicCollection = Omit<
  MusicCollection,
  "thumbnails" | "tracks"
> & { thumbnailUrl?: string; tracks: WebMusicItem[] };

function item({ thumbnails, ...rest }: MusicItem): WebMusicItem {
  return { ...rest, thumbnailUrl: largestImage(thumbnails) };
}

function shelf(s: MusicShelf): WebMusicShelf {
  return { title: s.title, items: s.items.map(item) };
}

function collection({
  thumbnails,
  tracks,
  ...rest
}: MusicCollection): WebMusicCollection {
  return {
    ...rest,
    thumbnailUrl: largestImage(thumbnails),
    tracks: tracks.map(item),
  };
}

/** Home and Explore together: personal-free home shelves, then new releases and trending. */
export async function fetchMusicHome(): Promise<{ shelves: WebMusicShelf[] }> {
  const [home, explore] = await Promise.all([
    call(() => gateway().music.home()),
    call(() => gateway().music.explore()).catch(() => ({ shelves: [] })),
  ]);
  return { shelves: [...home.shelves, ...explore.shelves].map(shelf) };
}

/** One feed on its own: YouTube Music's home, or Explore (new releases, charts). */
export async function fetchMusicFeed(
  section: "home" | "explore",
): Promise<{ shelves: WebMusicShelf[] }> {
  const r = await call(() =>
    section === "home" ? gateway().music.home() : gateway().music.explore(),
  );
  return { shelves: r.shelves.map(shelf) };
}

export async function fetchMusicMoods() {
  return call(() => gateway().music.moods());
}

export async function fetchMusicMood(params: string) {
  const r = await call(() => gateway().music.mood(params));
  return { shelves: r.shelves.map(shelf) };
}

export async function fetchMusicSearch(q: string) {
  const r = await call(() => gateway().music.search(q));
  return {
    top: r.top ? item(r.top) : null,
    songs: r.songs.map(item),
    videos: r.videos.map(item),
    albums: r.albums.map(item),
    artists: r.artists.map(item),
    playlists: r.playlists.map(item),
  };
}

export async function fetchMusicArtist(channelId: string) {
  const r = await call(() => gateway().music.artist(channelId));
  return {
    artist: {
      channelId: r.artist.channelId,
      name: r.artist.name,
      description: r.artist.description ?? null,
      imageUrl: largestImage(r.artist.thumbnails) ?? null,
    },
    shelves: r.shelves.map(shelf),
  };
}

export async function fetchMusicAlbum(albumId: string) {
  return collection(await call(() => gateway().music.album(albumId)));
}

export async function fetchMusicPlaylist(playlistId: string) {
  return collection(await call(() => gateway().music.playlist(playlistId)));
}

export async function fetchMusicUpNext(videoId: string) {
  const r = await call(() => gateway().music.upNext(videoId));
  return { tracks: r.tracks.map(item) };
}

export async function fetchMusicLyrics(videoId: string) {
  return (await call(() => gateway().music.lyrics(videoId))).lyrics;
}
