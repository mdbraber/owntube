import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { UpstreamUnavailableError } from "@/server/errors/upstream-unavailable";
import { UpstreamVideoUnavailableError } from "@/server/errors/upstream-video-unavailable";
import { signedPlayback } from "@/server/gateway/playback";
import {
  fetchMusicAlbum,
  fetchMusicArtist,
  fetchMusicFeed,
  fetchMusicHome,
  fetchMusicLyrics,
  fetchMusicMood,
  fetchMusicMoods,
  fetchMusicPlaylist,
  fetchMusicSearch,
  fetchMusicUpNext,
} from "@/server/music/catalog";
import {
  LIBRARY_KINDS,
  listSaved,
  recentPlays,
  recordPlay,
  removeItem,
  savedKeys,
  saveItem,
  webMusicItemSchema,
} from "@/server/music/library";
import {
  protectedProcedure,
  publicProcedure,
  router,
} from "@/server/trpc/init";

/** The gateway's failures as tRPC errors. */
async function guarded<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (e) {
    if (e instanceof UpstreamVideoUnavailableError)
      throw new TRPCError({ code: "BAD_REQUEST", message: e.message });
    if (e instanceof UpstreamUnavailableError)
      throw new TRPCError({ code: "BAD_GATEWAY", message: e.message });
    throw e;
  }
}

const videoId = z.string().regex(/^[A-Za-z0-9_-]{11}$/);

/** YouTube Music, as a signed-out visitor sees it. */
export const musicRouter = router({
  home: publicProcedure.query(() => guarded(fetchMusicHome)),
  /** The Music app's Home and Explore, each on its own. */
  feed: publicProcedure
    .input(z.object({ section: z.enum(["home", "explore"]) }))
    .query(({ input }) => guarded(() => fetchMusicFeed(input.section))),
  moods: publicProcedure.query(() => guarded(fetchMusicMoods)),
  mood: publicProcedure
    .input(z.object({ params: z.string().regex(/^[A-Za-z0-9_-]{4,200}$/) }))
    .query(({ input }) => guarded(() => fetchMusicMood(input.params))),
  search: publicProcedure
    .input(z.object({ q: z.string().trim().min(1).max(200) }))
    .query(({ input }) => guarded(() => fetchMusicSearch(input.q))),
  artist: publicProcedure
    .input(z.object({ channelId: z.string().regex(/^UC[A-Za-z0-9_-]{22}$/) }))
    .query(({ input }) => guarded(() => fetchMusicArtist(input.channelId))),
  album: publicProcedure
    .input(
      z.object({ albumId: z.string().regex(/^MPREb_[A-Za-z0-9_-]{5,40}$/) }),
    )
    .query(({ input }) => guarded(() => fetchMusicAlbum(input.albumId))),
  playlist: publicProcedure
    .input(z.object({ playlistId: z.string().regex(/^[A-Za-z0-9_-]{2,64}$/) }))
    .query(({ input }) => guarded(() => fetchMusicPlaylist(input.playlistId))),
  upNext: publicProcedure
    .input(z.object({ videoId }))
    .query(({ input }) => guarded(() => fetchMusicUpNext(input.videoId))),
  lyrics: publicProcedure
    .input(z.object({ videoId }))
    .query(({ input }) => guarded(() => fetchMusicLyrics(input.videoId))),
  /**
   * Where to play a song: signed gateway URLs for its audio alone (the Music
   * app's player) and its HLS (the video). Signing asks nothing of YouTube.
   */
  stream: publicProcedure
    .input(z.object({ videoId }))
    .query(async ({ input }) => {
      const p = await signedPlayback(input.videoId, { live: false });
      return { audio: p.audio ?? null, hls: p.hls, expiresAt: p.expiresAt };
    }),
});

const libraryKind = z.enum(LIBRARY_KINDS);
const itemRef = z.object({
  kind: z.enum(["song", "video", "album", "artist", "playlist"]),
  id: z.string().min(1).max(200),
});

/** The Music app's library: liked songs, saved albums, playlists and artists, plays. */
export const musicLibraryRouter = router({
  list: protectedProcedure
    .input(
      z.object({
        kind: libraryKind,
        limit: z.number().int().min(1).max(500).optional(),
      }),
    )
    .query(({ ctx, input }) =>
      listSaved(ctx.db, ctx.userId, input.kind, input.limit),
    ),
  /** Which of `items` are saved (`kind:id`, songs and videos as "song"). */
  saved: protectedProcedure
    .input(z.object({ items: z.array(itemRef).max(500) }))
    .query(({ ctx, input }) => savedKeys(ctx.db, ctx.userId, input.items)),
  save: protectedProcedure
    .input(z.object({ item: webMusicItemSchema }))
    .mutation(({ ctx, input }) => {
      saveItem(ctx.db, ctx.userId, input.item);
      return { ok: true };
    }),
  remove: protectedProcedure.input(itemRef).mutation(({ ctx, input }) => {
    removeItem(ctx.db, ctx.userId, input);
    return { ok: true };
  }),
  recordPlay: protectedProcedure
    .input(z.object({ item: webMusicItemSchema }))
    .mutation(({ ctx, input }) => {
      recordPlay(ctx.db, ctx.userId, input.item);
      return { ok: true };
    }),
  recent: protectedProcedure
    .input(
      z
        .object({ limit: z.number().int().min(1).max(200).optional() })
        .optional(),
    )
    .query(({ ctx, input }) => recentPlays(ctx.db, ctx.userId, input?.limit)),
});
