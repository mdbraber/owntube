import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { UpstreamUnavailableError } from "@/server/errors/upstream-unavailable";
import { UpstreamVideoUnavailableError } from "@/server/errors/upstream-video-unavailable";
import {
  fetchMusicAlbum,
  fetchMusicArtist,
  fetchMusicHome,
  fetchMusicLyrics,
  fetchMusicMood,
  fetchMusicMoods,
  fetchMusicPlaylist,
  fetchMusicSearch,
  fetchMusicUpNext,
} from "@/server/music/catalog";
import { publicProcedure, router } from "@/server/trpc/init";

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
});
