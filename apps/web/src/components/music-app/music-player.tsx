"use client";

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
import {
  inMusicApp,
  NativeAudio,
  nativeTrack,
  postMusic,
} from "@/components/music-app/native-audio";
import type { WebMusicItem } from "@/server/music/catalog";
import { trpc } from "@/trpc/react";

/**
 * The Music app's player: one <audio> element for the whole app (it lives in
 * the /music layout, so moving between pages never stops the music), a queue
 * of its own (not OwnTube's watch queue), and the system's media controls
 * (lock screen, headphones, keyboard media keys) through the Media Session
 * API. Songs play as audio (the gateway's `audio.m4a`), always; "Video" in
 * Now playing adds the song's video, muted and kept in step with the audio.
 */

export type Track = WebMusicItem;

/** What the player drives: the <audio> element, or the iOS app's player (native-audio.ts). */
export type AudioLike = Pick<
  HTMLAudioElement,
  | "paused"
  | "currentTime"
  | "duration"
  | "play"
  | "pause"
  | "addEventListener"
  | "removeEventListener"
> & { src: string };
export type Repeat = "off" | "all" | "one";

type State = {
  queue: Track[];
  index: number;
  playing: boolean;
  buffering: boolean;
  position: number;
  duration: number;
  repeat: Repeat;
  shuffle: boolean;
  /** Now playing is open (full screen on phones, a panel on desktop). */
  expanded: boolean;
  error: string | null;
};

type Actions = {
  /** Plays `tracks` from `start`; the list becomes the queue (shuffled: from a random one). */
  playTracks: (
    tracks: readonly Track[],
    start?: number,
    opts?: { shuffle?: boolean },
  ) => void;
  /** YouTube Music's radio for a track: the track, then what it would play next. */
  playRadio: (track: Track) => Promise<void>;
  playAt: (index: number) => void;
  toggle: () => void;
  next: () => void;
  previous: () => void;
  seek: (seconds: number) => void;
  setRepeat: (repeat: Repeat) => void;
  toggleShuffle: () => void;
  playNext: (track: Track) => void;
  addToQueue: (track: Track) => void;
  removeAt: (index: number) => void;
  setExpanded: (open: boolean) => void;
  /** What plays the audio, for Now playing's video to follow. */
  audio: () => AudioLike | null;
  /** Video mode: the song's video shows, following the audio, which plays on. */
  setVideoMode: (on: boolean) => void;
  videoMode: boolean;
};

export type MusicPlayer = State & Actions & { current: Track | null };

const MusicPlayerContext = createContext<MusicPlayer | null>(null);

export function useMusicPlayer(): MusicPlayer {
  const value = useContext(MusicPlayerContext);
  if (!value) throw new Error("useMusicPlayer outside MusicPlayerProvider");
  return value;
}

/** Outside the Music app (the watch page's lyrics, say) there is no player. */
export function useMaybeMusicPlayer(): MusicPlayer | null {
  return useContext(MusicPlayerContext);
}

const STORAGE_KEY = "ot:music-player";
const QUEUE_MAX = 500;
/** A song counts as played (Library → Recently played) after this long. */
const PLAYED_AFTER_SEC = 30;
/** Previous restarts the song when it has played longer than this. */
const RESTART_AFTER_SEC = 3;

type Saved = { queue: Track[]; index: number; repeat: Repeat };

function readSaved(): Saved | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Saved;
    return Array.isArray(parsed.queue) ? parsed : null;
  } catch {
    return null;
  }
}

function shuffled<T>(list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

export function MusicPlayerProvider({ children }: { children: ReactNode }) {
  const utils = trpc.useUtils();
  const authed = trpc.auth.session.useQuery().data?.authed ?? false;
  const recordPlay = trpc.musicLibrary.recordPlay.useMutation({
    onSuccess: () => void utils.musicLibrary.recent.invalidate(),
  });
  /** The <audio> element, or the iOS Music app's player (set once, on mount). */
  const audioRef = useRef<AudioLike | null>(null);
  const elementRef = useRef<HTMLAudioElement | null>(null);
  const [native] = useState(() =>
    typeof window === "undefined" ? false : inMusicApp(),
  );
  const [engineReady, setEngineReady] = useState(false);
  const [state, setState] = useState<State>({
    queue: [],
    index: 0,
    playing: false,
    buffering: false,
    position: 0,
    duration: 0,
    repeat: "off",
    shuffle: false,
    expanded: false,
    error: null,
  });
  const [videoMode, setVideoModeState] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  /** The queue before shuffling, to restore its order. */
  const unshuffled = useRef<Track[] | null>(null);
  /** Set when a track is chosen; cleared once it has loaded and should play. */
  const autoplay = useRef(false);
  const loadedId = useRef<string | null>(null);
  const recorded = useRef<string | null>(null);

  const current = state.queue[state.index] ?? null;

  useEffect(() => {
    if (native) {
      const shim = new NativeAudio();
      // The app moved on by itself (in the background): follow, without reloading.
      shim.onAdvanced = (index) => {
        const t = stateRef.current.queue[index];
        if (t) loadedId.current = t.id;
        recorded.current = null;
        setState((s) => ({ ...s, index, position: 0 }));
      };
      audioRef.current = shim as unknown as AudioLike;
    } else {
      audioRef.current = elementRef.current;
    }
    setEngineReady(true);
  }, [native]);

  // The app keeps the whole queue, to play on with the screen locked.
  useEffect(() => {
    if (!native || !engineReady) return;
    postMusic({
      type: "music",
      cmd: "queue",
      queue: state.queue.map(nativeTrack),
      index: state.index,
      repeat: state.repeat,
    });
  }, [native, engineReady, state.queue, state.index, state.repeat]);

  // The last queue comes back after a reload, paused.
  useEffect(() => {
    const saved = readSaved();
    if (saved && saved.queue.length > 0)
      setState((s) => ({
        ...s,
        queue: saved.queue.slice(0, QUEUE_MAX),
        index: Math.min(saved.index, saved.queue.length - 1),
        repeat: saved.repeat ?? "off",
      }));
  }, []);
  useEffect(() => {
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          queue: state.queue,
          index: state.index,
          repeat: state.repeat,
        } satisfies Saved),
      );
    } catch {}
  }, [state.queue, state.index, state.repeat]);

  // Load the current track's audio when it changes.
  // biome-ignore lint/correctness/useExhaustiveDependencies: engineReady: the audio ref is set once it is.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio || !current || loadedId.current === current.id) return;
    loadedId.current = current.id;
    recorded.current = null;
    const id = current.id;
    setState((s) => ({
      ...s,
      position: 0,
      duration: current.durationSec ?? 0,
      error: null,
    }));
    void utils.music.stream
      .fetch({ videoId: id }, { staleTime: 30 * 60_000 })
      .then((stream) => {
        if (loadedId.current !== id || !audioRef.current) return;
        if (!stream.audio) throw new Error("no audio");
        if (audioRef.current instanceof NativeAudio)
          audioRef.current.setTrack(
            nativeTrack(current),
            stateRef.current.index,
          );
        audioRef.current.src = stream.audio;
        if (autoplay.current) {
          autoplay.current = false;
          void audioRef.current.play().catch(() => {});
        }
      })
      .catch(() =>
        setState((s) => ({ ...s, error: "This song won't play right now." })),
      );
  }, [current, utils, engineReady]);

  const go = useCallback((index: number, play = true) => {
    const { queue } = stateRef.current;
    if (index < 0 || index >= queue.length) return;
    autoplay.current = play;
    if (queue[index]?.id === loadedId.current && audioRef.current) {
      audioRef.current.currentTime = 0;
      if (play) void audioRef.current.play().catch(() => {});
    }
    setState((s) => ({ ...s, index }));
  }, []);

  const next = useCallback(() => {
    const { index, queue, repeat } = stateRef.current;
    if (index + 1 < queue.length) go(index + 1);
    else if (repeat === "all" && queue.length > 0) go(0);
  }, [go]);

  const previous = useCallback(() => {
    const audio = audioRef.current;
    const { index } = stateRef.current;
    if (audio && audio.currentTime > RESTART_AFTER_SEC) audio.currentTime = 0;
    else if (index > 0) go(index - 1);
    else if (audio) audio.currentTime = 0;
  }, [go]);

  const toggle = useCallback(() => {
    const audio = audioRef.current;
    if (!audio || !stateRef.current.queue.length) return;
    if (audio.paused) void audio.play().catch(() => {});
    else audio.pause();
  }, []);

  const playTracks = useCallback(
    (tracks: readonly Track[], start = 0, opts: { shuffle?: boolean } = {}) => {
      const list = tracks.slice(0, QUEUE_MAX);
      if (list.length === 0) return;
      loadedId.current = null;
      autoplay.current = true;
      if (opts.shuffle) {
        unshuffled.current = list;
        setState((s) => ({
          ...s,
          queue: shuffled(list),
          index: 0,
          shuffle: true,
        }));
        return;
      }
      unshuffled.current = null;
      setState((s) => ({
        ...s,
        queue: list,
        index: Math.min(Math.max(0, start), list.length - 1),
        shuffle: false,
      }));
    },
    [],
  );

  const playRadio = useCallback(
    async (track: Track) => {
      const up = await utils.music.upNext
        .fetch({ videoId: track.id })
        .catch(() => ({ tracks: [] as Track[] }));
      const tracks = up.tracks.some((t) => t.id === track.id)
        ? up.tracks
        : [track, ...up.tracks];
      playTracks(
        tracks,
        Math.max(
          0,
          tracks.findIndex((t) => t.id === track.id),
        ),
      );
    },
    [playTracks, utils],
  );

  const insert = useCallback((track: Track, at: "next" | "end") => {
    setState((s) => {
      if (s.queue.length === 0) {
        autoplay.current = true;
        return { ...s, queue: [track], index: 0 };
      }
      const queue = [...s.queue];
      queue.splice(at === "next" ? s.index + 1 : queue.length, 0, track);
      return { ...s, queue: queue.slice(0, QUEUE_MAX) };
    });
  }, []);

  const removeAt = useCallback((i: number) => {
    setState((s) => {
      if (i === s.index || i < 0 || i >= s.queue.length) return s;
      const queue = s.queue.filter((_, j) => j !== i);
      return { ...s, queue, index: i < s.index ? s.index - 1 : s.index };
    });
  }, []);

  const toggleShuffle = useCallback(() => {
    setState((s) => {
      const playing = s.queue[s.index];
      if (!playing) return s;
      if (s.shuffle && unshuffled.current) {
        const queue = unshuffled.current;
        unshuffled.current = null;
        return {
          ...s,
          shuffle: false,
          queue,
          index: Math.max(
            0,
            queue.findIndex((t) => t.id === playing.id),
          ),
        };
      }
      unshuffled.current = s.queue;
      const rest = shuffled(s.queue.filter((_, j) => j !== s.index));
      return { ...s, shuffle: true, queue: [playing, ...rest], index: 0 };
    });
  }, []);

  // The <audio> element's events drive the state.
  // biome-ignore lint/correctness/useExhaustiveDependencies: engineReady: the audio ref is set once it is.
  useEffect(() => {
    const audio = audioRef.current;
    if (!audio) return;
    // The song's own length when YouTube Music gives one: AVPlayer (the iOS
    // app) misreads it for this audio, and it is known before loading.
    const update = () =>
      setState((s) => ({
        ...s,
        playing: !audio.paused,
        position: audio.currentTime,
        duration:
          s.queue[s.index]?.durationSec ||
          (Number.isFinite(audio.duration) ? audio.duration : s.duration),
      }));
    const onWaiting = () => setState((s) => ({ ...s, buffering: true }));
    const onPlaying = () => {
      setState((s) => ({ ...s, buffering: false }));
      update();
    };
    const onEnded = () => {
      const { repeat } = stateRef.current;
      if (repeat === "one") {
        audio.currentTime = 0;
        void audio.play().catch(() => {});
      } else next();
    };
    const onError = () =>
      setState((s) => ({
        ...s,
        buffering: false,
        error: "This song won't play right now.",
      }));
    const events: Array<[string, () => void]> = [
      ["play", update],
      ["pause", update],
      ["timeupdate", update],
      ["durationchange", update],
      ["waiting", onWaiting],
      ["playing", onPlaying],
      ["ended", onEnded],
      ["error", onError],
    ];
    for (const [e, f] of events) audio.addEventListener(e, f);
    return () => {
      for (const [e, f] of events) audio.removeEventListener(e, f);
    };
  }, [next, engineReady]);

  // Recently played: once a song has played for a while.
  useEffect(() => {
    if (
      authed &&
      current &&
      state.playing &&
      state.position >= PLAYED_AFTER_SEC &&
      recorded.current !== current.id
    ) {
      recorded.current = current.id;
      recordPlay.mutate({ item: current }, { onError: () => {} });
    }
  }, [authed, current, state.playing, state.position, recordPlay]);

  // The system's media controls: lock screen, headphones, media keys.
  useEffect(() => {
    // The iOS app shows the lock screen controls itself.
    if (native || !("mediaSession" in navigator) || !current) return;
    const artwork = current.thumbnailUrl
      ? [
          {
            src: new URL(current.thumbnailUrl, window.location.href).href,
            sizes: "544x544",
          },
        ]
      : [];
    navigator.mediaSession.metadata = new MediaMetadata({
      title: current.title,
      artist: current.artists.map((a) => a.name).join(", "),
      album: current.album?.name ?? "",
      artwork,
    });
    const handlers: Array<[MediaSessionAction, MediaSessionActionHandler]> = [
      ["play", () => void audioRef.current?.play()],
      ["pause", () => audioRef.current?.pause()],
      ["nexttrack", next],
      ["previoustrack", previous],
      [
        "seekto",
        (d) => {
          if (audioRef.current && d.seekTime !== undefined)
            audioRef.current.currentTime = d.seekTime;
        },
      ],
    ];
    for (const [action, handler] of handlers) {
      try {
        navigator.mediaSession.setActionHandler(action, handler);
      } catch {}
    }
  }, [native, current, next, previous]);

  // The audio plays on either way: video mode adds the song's video in step
  // with it (now-playing.tsx), so switching never interrupts the sound.
  const setVideoMode = useCallback((on: boolean) => {
    setVideoModeState(on);
  }, []);

  const value = useMemo<MusicPlayer>(
    () => ({
      ...state,
      current,
      playTracks,
      playRadio,
      playAt: (i) => go(i),
      toggle,
      next,
      previous,
      seek: (sec) => {
        if (audioRef.current) audioRef.current.currentTime = sec;
      },
      setRepeat: (repeat) => setState((s) => ({ ...s, repeat })),
      toggleShuffle,
      playNext: (t) => insert(t, "next"),
      addToQueue: (t) => insert(t, "end"),
      removeAt,
      setExpanded: (expanded) => setState((s) => ({ ...s, expanded })),
      audio: () => audioRef.current,
      setVideoMode,
      videoMode,
    }),
    [
      state,
      current,
      playTracks,
      playRadio,
      go,
      toggle,
      next,
      previous,
      toggleShuffle,
      insert,
      removeAt,
      setVideoMode,
      videoMode,
    ],
  );

  return (
    <MusicPlayerContext.Provider value={value}>
      {native ? null : (
        // biome-ignore lint/a11y/useMediaCaption: music; lyrics are in Now playing.
        <audio ref={elementRef} preload="auto" className="hidden" />
      )}
      {children}
    </MusicPlayerContext.Provider>
  );
}
