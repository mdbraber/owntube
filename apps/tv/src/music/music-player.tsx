import type { WebMusicItem } from "@web/server/music/catalog";
import { useEvent } from "expo";
import { useVideoPlayer, type VideoPlayer } from "expo-video";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { getToken } from "@/lib/auth-token";
import { baseUrl } from "@/lib/config";
import { viaInstance } from "@/lib/format";
import { trpcClient } from "@/lib/trpc";

/**
 * OwnTube Music's player on the TV: one audio player for the whole app (it
 * keeps playing while the screens change), a queue of its own, and the
 * system's now-playing controls. Songs play as audio alone (the gateway's
 * `audio.m4a`); the video is a separate screen (Now playing → Video).
 */

export type Track = WebMusicItem;
export type Repeat = "off" | "all" | "one";

export type TvMusicPlayer = {
  queue: Track[];
  index: number;
  current: Track | null;
  label: string;
  playing: boolean;
  repeat: Repeat;
  shuffle: boolean;
  error: string | null;
  player: VideoPlayer;
  /** Plays `tracks` from `start` (shuffled: in a random order). */
  playTracks: (
    tracks: readonly Track[],
    start: number,
    label: string,
    opts?: { shuffle?: boolean },
  ) => void;
  playAt: (index: number) => void;
  toggle: () => void;
  next: () => void;
  previous: () => void;
  setRepeat: (r: Repeat) => void;
  toggleShuffle: () => void;
  pause: () => void;
};

const Ctx = createContext<TvMusicPlayer | null>(null);

export function useTvMusic(): TvMusicPlayer {
  const v = useContext(Ctx);
  if (!v) throw new Error("useTvMusic outside TvMusicProvider");
  return v;
}

/** The position, polled (expo-video's time events aren't reliable here). */
export function usePosition(
  player: VideoPlayer,
  /** The song's length from YouTube Music: AVPlayer misreads it for this audio. */
  known?: number,
): {
  position: number;
  duration: number;
} {
  const [t, setT] = useState({ position: 0, duration: 0 });
  useEffect(() => {
    const tick = () =>
      setT({
        position: player.currentTime,
        duration: known || player.duration || 0,
      });
    tick();
    const id = setInterval(tick, 500);
    return () => clearInterval(id);
  }, [player, known]);
  return t;
}

const RESTART_AFTER_SEC = 3;
const PLAYED_AFTER_SEC = 30;

function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

export function TvMusicProvider({ children }: { children: ReactNode }) {
  const [queue, setQueue] = useState<Track[]>([]);
  const [index, setIndex] = useState(0);
  const [label, setLabel] = useState("");
  const [repeat, setRepeat] = useState<Repeat>("off");
  const [shuffle, setShuffle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const unshuffled = useRef<Track[] | null>(null);
  /** Bumped to load the same song again (played anew from a list). */
  const [loadKey, setLoadKey] = useState(0);
  const state = useRef({ queue, index, repeat });
  state.current = { queue, index, repeat };

  const player = useVideoPlayer(null, (p) => {
    p.loop = false;
    p.showNowPlayingNotification = true;
    p.staysActiveInBackground = true;
  });
  const { isPlaying } = useEvent(player, "playingChange", {
    isPlaying: player.playing,
  });

  const current = queue[index] ?? null;
  const currentRef = useRef(current);
  currentRef.current = current;
  const currentId = current?.id;

  // Load the current track's audio when it changes (by id: reordering the
  // queue around it, as shuffle does, must not restart it).
  const loadedFor = useRef<string | null>(null);
  const loadToken = useRef(0);
  // biome-ignore lint/correctness/useExhaustiveDependencies: keyed on the id; the item comes from the ref.
  useEffect(() => {
    const current = currentRef.current;
    if (!current) return;
    const token = ++loadToken.current;
    loadedFor.current = current.id;
    setError(null);
    void Promise.all([
      trpcClient.music.stream.query({ videoId: current.id }),
      getToken(),
    ])
      .then(([stream, auth]) => {
        if (token !== loadToken.current) return;
        if (!stream.audio) throw new Error("no audio");
        player.replace({
          uri: `${baseUrl()}${stream.audio}`,
          headers: auth ? { Authorization: `Bearer ${auth}` } : {},
          metadata: {
            title: current.title,
            artist: current.artists.map((a) => a.name).join(", "),
            artwork: current.thumbnailUrl
              ? viaInstance(current.thumbnailUrl)
              : undefined,
          },
        });
        player.play();
      })
      .catch(() => setError("This song won't play right now."));
  }, [currentId, player, loadKey]);

  const go = useCallback((i: number) => {
    const { queue } = state.current;
    if (i < 0 || i >= queue.length) return;
    setIndex(i);
  }, []);

  const next = useCallback(() => {
    const { index, queue, repeat } = state.current;
    if (index + 1 < queue.length) go(index + 1);
    else if (repeat === "all" && queue.length > 0) {
      if (queue.length === 1) {
        player.currentTime = 0;
        player.play();
      } else go(0);
    }
  }, [go, player]);

  const previous = useCallback(() => {
    const { index } = state.current;
    if (player.currentTime > RESTART_AFTER_SEC || index === 0)
      player.currentTime = 0;
    else go(index - 1);
  }, [go, player]);

  useEffect(() => {
    const sub = player.addListener("playToEnd", () => {
      if (state.current.repeat === "one") {
        player.currentTime = 0;
        player.play();
      } else next();
    });
    return () => sub.remove();
  }, [player, next]);

  // Recently played, once a song has played a while.
  const recorded = useRef<string | null>(null);
  useEffect(() => {
    if (!current) return;
    const id = setInterval(() => {
      if (
        recorded.current !== current.id &&
        player.playing &&
        player.currentTime >= PLAYED_AFTER_SEC
      ) {
        recorded.current = current.id;
        void trpcClient.musicLibrary.recordPlay
          .mutate({ item: current })
          .catch(() => {});
      }
    }, 5000);
    return () => clearInterval(id);
  }, [current, player]);

  const playTracks = useCallback(
    (
      tracks: readonly Track[],
      start: number,
      name: string,
      opts: { shuffle?: boolean } = {},
    ) => {
      const list = tracks.slice(0, 500);
      if (list.length === 0) return;
      setLabel(name);
      if (opts.shuffle) {
        unshuffled.current = list;
        setShuffle(true);
        setQueue(shuffled(list));
        setIndex(0);
        return;
      }
      unshuffled.current = null;
      setShuffle(false);
      setQueue(list);
      setIndex(Math.min(Math.max(0, start), list.length - 1));
      // The same song again: from the start.
      if (list[start]?.id === loadedFor.current) setLoadKey((k) => k + 1);
    },
    [],
  );

  const toggleShuffle = useCallback(() => {
    const { queue, index } = state.current;
    const playing = queue[index];
    if (!playing) return;
    if (unshuffled.current) {
      const original = unshuffled.current;
      unshuffled.current = null;
      setQueue(original);
      setIndex(
        Math.max(
          0,
          original.findIndex((t) => t.id === playing.id),
        ),
      );
      setShuffle(false);
      return;
    }
    unshuffled.current = queue;
    setQueue([playing, ...shuffled(queue.filter((_, j) => j !== index))]);
    setIndex(0);
    setShuffle(true);
  }, []);

  const value = useMemo<TvMusicPlayer>(
    () => ({
      queue,
      index,
      current,
      label,
      playing: isPlaying,
      repeat,
      shuffle,
      error,
      player,
      playTracks,
      playAt: go,
      toggle: () => (player.playing ? player.pause() : player.play()),
      next,
      previous,
      setRepeat,
      toggleShuffle,
      pause: () => player.pause(),
    }),
    [
      queue,
      index,
      current,
      label,
      isPlaying,
      repeat,
      shuffle,
      error,
      player,
      playTracks,
      go,
      next,
      previous,
      toggleShuffle,
    ],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
