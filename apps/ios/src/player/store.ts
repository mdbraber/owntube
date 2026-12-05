import {
  LIVE_IDLE_CHECK_MS,
  shouldStopIdleLive,
} from "@web/lib/live-idle-stop";
import type { NativePlayRequest } from "@web/lib/native-app";
import {
  parseChaptersFromDescription,
  type VideoChapter,
} from "@web/lib/video-chapters";
import type { VideoDetail } from "@web/server/catalog/types";
import { createVideoPlayer, type VideoPlayer } from "expo-video";
import { useSyncExternalStore } from "react";
import { SERVER_URL } from "@/lib/config";
import { setResumeAction } from "@/lib/home-screen-actions";
import { getToken } from "@/lib/session";
import { trpc } from "@/lib/trpc";
import { loadSegments, onTime } from "@/player/sponsor";
import {
  type PlaybackLogError,
  playbackErrorsSince,
} from "../../modules/playback-log";

/**
 * The app's one video player. It lives here, not in a screen, so playback
 * goes on when the player screen closes: in the mini player above the tab
 * bar, in Picture-in-Picture, and with the screen locked.
 */
export type NowPlaying = {
  video: NativePlayRequest;
  /** What failed to play, once every source has. */
  error?: string;
  /**
   * What plays next, in order: the queue, then related videos. At the end of
   * a video the queue plays on, and related videos do with `autoplayNext`.
   */
  upNext: UpNextItem[];
  /** The account's "Autoplay next": related videos play on at the end. */
  autoplayNext: boolean;
  /**
   * A live stream stopped for idleness ("Still watching?", see
   * live-idle-stop.ts): its source is unloaded until resumeAfterIdle.
   */
  idleStopped?: boolean;
  /** From the description, for the progress bar (empty until the detail). */
  chapters: VideoChapter[];
  /**
   * Started from the queue (or played on through it): only then does the
   * player show the queue, as YouTube does.
   */
  fromQueue: boolean;
};

/**
 * How the player shows, YouTube-style: the full panel (video and its page),
 * the mini player floating above the tab bar, or the video alone on black
 * (swiped up from the panel).
 */
export type PlayerMode = "expanded" | "mini" | "immersive";

let mode: PlayerMode = "expanded";
const modeListeners = new Set<() => void>();

export function setPlayerMode(next: PlayerMode) {
  if (mode === next) return;
  mode = next;
  for (const listener of modeListeners) listener();
}

export function getPlayerMode(): PlayerMode {
  return mode;
}

export function usePlayerMode(): PlayerMode {
  return useSyncExternalStore(
    (listener) => {
      modeListeners.add(listener);
      return () => modeListeners.delete(listener);
    },
    () => mode,
  );
}

export type UpNextItem = {
  videoId: string;
  title: string;
  channelName?: string;
  thumbnailUrl?: string;
  durationSeconds?: number;
  /** From the queue: playing it takes it off the queue, as on the web. */
  fromQueue: boolean;
};

let state: NowPlaying | null = null;
const listeners = new Set<() => void>();

function setState(next: NowPlaying | null) {
  state = next;
  for (const listener of listeners) listener();
}

export function useNowPlaying(): NowPlaying | null {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

let player: VideoPlayer | null = null;

/** The shared player, created on first use. */
export function getPlayer(): VideoPlayer {
  if (player) return player;
  const created = createVideoPlayer(null);
  created.staysActiveInBackground = true;
  created.showNowPlayingNotification = true;
  created.allowsExternalPlayback = true;
  // Often enough for a smooth progress bar and SponsorBlock skips on time.
  created.timeUpdateEventInterval = 0.25;
  created.addListener("timeUpdate", ({ currentTime }) =>
    onTime(created, currentTime),
  );
  created.addListener("statusChange", ({ status, error }) => {
    if (status === "readyToPlay") onReady();
    if (status === "error") void onLoadError(error?.message);
  });
  created.addListener("playingChange", ({ isPlaying }) => {
    progress.playing = isPlaying;
    // Someone pressed pause or play (in the app, on the lock screen, in
    // Picture-in-Picture): a pause while the stream is ready, not a stall,
    // and the play that follows it. Stalls come with status "loading".
    if (!isPlaying && created.status === "readyToPlay") {
      pausedWhileReady = true;
      noteInteraction();
    } else if (isPlaying && pausedWhileReady) {
      pausedWhileReady = false;
      noteInteraction();
    }
  });
  created.addListener("playToEnd", () => {
    resumeSettled = true;
    void saveProgress();
    // The queue always plays on; related videos only with Autoplay next on.
    const next = state?.upNext[0];
    if (next && (next.fromQueue || state?.autoplayNext)) {
      // The open panel (or the mini player) moves on to it in place.
      playNext(next, { present: false });
    }
  });
  player = created;
  return created;
}

// --- Sources -----------------------------------------------------------------

/** The sources still to try for the current video, best first. */
let pending: string[] = [];
/** The current video's detail while it loads (it brings the sources). */
let detailLoading: Promise<unknown> | null = null;

/** The video id `pending` belongs to; a newer play request replaces it. */
let loadingId: string | null = null;
let seekTo: number | undefined;
let autoplay = true;
/**
 * The video whose source the player has (once `load` ran for it), and the
 * one it has ready. Until then the player still holds the previous video, so
 * its position says nothing about this one.
 */
let loadedFor: string | null = null;
let readyFor: string | null = null;
/** The source last handed to the player, and when (Unix ms). */
let loadedUri: string | null = null;
let loadStartedAt = 0;
/** Reloads of the current video after a network timeout (one is allowed). */
let networkRetries = 0;
/** The load (its start time) whose failure was reported: once is enough. */
let reportedFor = 0;

const absolute = (url: string) => new URL(url, SERVER_URL).toString();

/**
 * A video's source: the gateway's signed HLS playlist, which AVPlayer plays
 * natively (VOD, live and post-live DVR alike); the gateway picks the
 * transport behind it.
 *
 * EXPO_PUBLIC_VIDEO_FAMILIES (e.g. `avc`) limits its ladder to codec
 * families, for builds that run where AV1 can't be decoded: the iOS
 * simulator. Devices leave it unset and get every family.
 */
function sourcesOf(detail: VideoDetail): string[] {
  if (!detail.playback) return [];
  const families = process.env.EXPO_PUBLIC_VIDEO_FAMILIES;
  const hls = absolute(detail.playback.hls);
  return [families ? `${hls}&family=${encodeURIComponent(families)}` : hls];
}

/**
 * How long a source may take to become playable. AVPlayer can wait on a
 * stalled stream indefinitely without failing, which would never reach the
 * fallbacks. Generous, so a slow connection (cellular) isn't mistaken for a
 * dead stream.
 */
const READY_TIMEOUT_MS = 30_000;
let readyTimer: ReturnType<typeof setTimeout> | null = null;

function clearReadyTimer() {
  if (readyTimer) clearTimeout(readyTimer);
  readyTimer = null;
}

function load(uri: string) {
  const video = state?.video;
  if (!video) return;
  clearReadyTimer();
  const forVideo = video.videoId;
  loadedFor = forVideo;
  readyFor = null;
  loadedUri = uri;
  loadStartedAt = Date.now();
  readyTimer = setTimeout(() => {
    readyTimer = null;
    if (loadingId === forVideo && getPlayer().status !== "readyToPlay") {
      void onLoadError("The video took too long to load.");
    }
  }, READY_TIMEOUT_MS);
  // replaceAsync: `replace` loads the asset on the main thread on iOS.
  void getPlayer().replaceAsync({
    uri,
    contentType: uri.includes(".m3u8") ? "hls" : "auto",
    metadata: {
      title: video.title,
      artist: video.channelName,
      artwork: video.poster,
    },
  });
}

function onReady() {
  clearReadyTimer();
  readyFor = loadedFor;
  // It plays after all: an error from an earlier attempt (the one a retry
  // replaced, failing as it is torn down) no longer applies.
  if (state?.error && state.video.videoId === loadedFor) {
    setState({ ...state, error: undefined });
  }
  const current = getPlayer();
  if (seekTo !== undefined) {
    current.currentTime = seekTo;
    seekTo = undefined;
  }
  if (autoplay) current.play();
  autoplay = false;
}

/**
 * A request that timed out or lost its connection: on a weak or relayed link
 * (cellular through a VPN) a second try often goes through. AVPlayer's own
 * error is CoreMedia's -16839, "Unable to get playlist before long download
 * timer"; where it waits on, our ready timer ("took too long") ends it.
 */
const TRANSIENT =
  /-16839|long download timer|-1001|timed out|-1005|connection was lost|took too long/i;

function isTransient(message: string | undefined, log: PlaybackLogError[]) {
  return (
    TRANSIENT.test(message ?? "") ||
    log.some(
      (e) =>
        e.status === -16839 ||
        e.status === -1001 ||
        e.status === -1005 ||
        TRANSIENT.test(e.comment ?? ""),
    )
  );
}

/** A URI without its host or query (signatures), for an error message. */
function shortUri(uri: string): string {
  try {
    return new URL(uri).pathname;
  } catch {
    return uri.split("?")[0] ?? uri;
  }
}

/** An error-log entry's text without CoreMedia's wrapper. */
function shortComment(e: PlaybackLogError): string {
  const comment = e.comment ?? "";
  const inner = comment.match(/error -?\d+ - (.+?)\)?$/)?.[1] ?? comment;
  return `${e.status} ${inner}`.trim();
}

/**
 * The message, plus what AVPlayer logged since the source was loaded: which
 * request failed and how, with repeats folded into one line. Its final error
 * rarely says which playlist or segment it was.
 */
function withDetails(message: string): string {
  const seconds = ((Date.now() - loadStartedAt) / 1000).toFixed(1);
  const retried = networkRetries ? `, ${networkRetries + 1} tries` : "";
  const lines = new Map<string, number[]>();
  for (const e of playbackErrorsSince(loadStartedAt)) {
    const what = `${e.uri ? `${shortUri(e.uri)}: ` : ""}${shortComment(e)}`;
    const at = (e.at - loadStartedAt) / 1000;
    lines.set(what, [...(lines.get(what) ?? []), at]);
  }
  const logged = [...lines].slice(-3).map(([what, at]) => {
    const when =
      at.length > 1
        ? `${at.length}× from ${at[0]?.toFixed(1)} s`
        : `at ${at[0]?.toFixed(1)} s`;
    return `${what} (${when})`;
  });
  return [`${message} [${seconds} s${retried}]`, ...logged].join("\n");
}

/** A playlist's URIs: its plain lines and its tags' URI="…" attributes. */
function playlistUris(text: string): string[] {
  const uris = new Set<string>();
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (!trimmed.startsWith("#")) uris.add(trimmed);
    else
      for (const m of trimmed.matchAll(/URI="([^"]+)"/g)) uris.add(m[1] ?? "");
  }
  return [...uris].filter((u) => u.includes(".m3u8"));
}

const PROBE_TIMEOUT_MS = 15_000;

/** GETs a URL and says how long it took, or that it gave up. */
async function timedGet(url: string): Promise<{ text?: string; took: string }> {
  const started = Date.now();
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), PROBE_TIMEOUT_MS);
  try {
    const response = await fetch(url, { signal: abort.signal });
    const text = await response.text();
    const took = `${((Date.now() - started) / 1000).toFixed(1)} s`;
    return response.ok
      ? { text, took }
      : { took: `HTTP ${response.status}, ${took}` };
  } catch {
    const took = ((Date.now() - started) / 1000).toFixed(1);
    return {
      took: abort.signal.aborted
        ? `no answer in ${took} s`
        : `failed after ${took} s`,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * After a failure: fetches the source's master and its media playlists the
 * way AVPlayer does (same network path), and says how long each took. Tells a
 * slow link from a slow server, and which playlist it was.
 */
async function probeSource(uri: string): Promise<string> {
  const master = await timedGet(uri);
  const parts = [`master ${master.took}`];
  if (master.text) {
    const playlists = playlistUris(master.text).slice(0, 4);
    const results = await Promise.all(
      playlists.map((p) => timedGet(new URL(p, uri).toString())),
    );
    playlists.forEach((p, i) => {
      const name = (p.split("/").pop() ?? p).replace(/\.m3u8.*$/, "");
      parts.push(`${name} ${results[i]?.took}`);
    });
  }
  return `Probe: ${parts.join(" · ")}`;
}

async function onLoadError(message?: string) {
  const videoId = loadingId;
  const log = playbackErrorsSince(loadStartedAt);
  if (
    videoId &&
    loadedFor === videoId &&
    loadedUri &&
    networkRetries < 1 &&
    isTransient(message, log)
  ) {
    networkRetries += 1;
    seekTo = Math.max(seekTo ?? 0, getPlayer().currentTime);
    autoplay = true;
    load(loadedUri);
    return;
  }
  // The ready timer and the item can both report the same load.
  if (reportedFor === loadStartedAt) return;
  reportedFor = loadStartedAt;
  const failedUri = loadedUri;
  await tryNextSource(withDetails(message || "This video can't be played."));
  // Every source failed: probe the last one and add what it found.
  if (
    !failedUri ||
    !videoId ||
    state?.video.videoId !== videoId ||
    !state.error
  )
    return;
  const found = await probeSource(failedUri).catch(() => null);
  if (found && state?.video.videoId === videoId && state.error) {
    setState({ ...state, error: `${state.error}\n${found}` });
  }
}

async function tryNextSource(message?: string) {
  const videoId = loadingId;
  // The sources come with the video's detail; wait for it rather than give up.
  if (!pending.length && detailLoading) await detailLoading;
  if (videoId !== loadingId) return;
  const next = pending.shift();
  if (next) {
    // Resume where a failed source of this video was, not at the start.
    // The first source starts where it should: the player's position is
    // still the previous video's.
    if (loadedFor === videoId) {
      seekTo = Math.max(seekTo ?? 0, getPlayer().currentTime);
    }
    autoplay = true;
    load(next);
    return;
  }
  if (videoId && state?.video.videoId === videoId) {
    setState({
      ...state,
      error: message || "This video can't be played.",
    });
  }
}

/** What a Cast receiver needs to play the current video. */
export type CastSource = {
  url: string;
  contentType: string;
  live: boolean;
  durationSeconds?: number;
};

/**
 * The current video for a Cast receiver (Google's default media receiver):
 * the gateway's DASH for a video, which the receiver plays with Shaka; its
 * HLS for live, which has no DASH. Absolute and signed, as for AVPlayer.
 */
export function castSource(): CastSource | null {
  const detail = progress.detail;
  if (!detail?.playback || detail.videoId !== state?.video.videoId) return null;
  const live = Boolean(detail.isLive);
  if (!live && detail.playback.dash) {
    return {
      url: absolute(detail.playback.dash),
      contentType: "application/dash+xml",
      live,
      durationSeconds: detail.durationSeconds,
    };
  }
  return {
    url: absolute(detail.playback.hls),
    contentType: "application/x-mpegurl",
    live,
    durationSeconds: live ? undefined : detail.durationSeconds,
  };
}

/** What's known about a video when it's opened (a link knows little). */
export type OpenVideo = {
  videoId: string;
  /** A start time the user chose (a link's `t`). */
  startSeconds?: number;
  title?: string;
  channelName?: string;
  poster?: string;
  durationSeconds?: number;
  isLive?: boolean;
};

/**
 * The page's resume position was applied, or isn't wanted: the opener chose
 * a start (a link's `t`), or the video already ended.
 */
let resumeSettled = false;

/**
 * Opens a video in the player panel, YouTube-style: the panel slides up over
 * whatever you were browsing (nothing is added to Back), and swiping it down
 * leaves the video playing in the mini player. The same video opens the panel
 * again; another one replaces what's playing.
 *
 * Plays the video's signed HLS from its detail, which AVPlayer plays natively.
 */
export function openVideo(
  video: OpenVideo,
  {
    present = true,
    fromQueue = false,
  }: { present?: boolean; fromQueue?: boolean } = {},
) {
  if (
    state?.video.videoId === video.videoId &&
    !state.error &&
    !state.idleStopped
  ) {
    if (present) setPlayerMode("expanded");
    return;
  }

  void saveProgress();
  const request: NativePlayRequest = {
    videoId: video.videoId,
    title: video.title ?? "",
    channelName: video.channelName,
    poster: video.poster,
    startSeconds: video.startSeconds,
    durationSeconds: video.durationSeconds,
    isLive: video.isLive,
    autoplay: true,
  };
  setState({
    video: request,
    upNext: [],
    autoplayNext: false,
    chapters: [],
    fromQueue,
  });
  noteInteraction();
  loadingId = video.videoId;
  networkRetries = 0;
  resumeSettled = video.startSeconds !== undefined;
  seekTo = video.startSeconds && !video.isLive ? video.startSeconds : undefined;
  autoplay = true;
  progress.reset(request);
  pending = [];
  getPlayer().pause();
  if (present) setPlayerMode("expanded");

  const detail: Promise<VideoDetail | null> = trpc.video.detail
    .query({ videoId: video.videoId })
    .then((value) => {
      if (loadingId !== video.videoId) return null;
      progress.detail = value;
      mergeVideo(video.videoId, {
        title: value.title,
        channelName: value.channelName,
        poster: value.thumbnailUrl && absolute(value.thumbnailUrl),
        durationSeconds: value.durationSeconds,
        isLive: value.isLive,
      });
      pending.push(...sourcesOf(value));
      if (state?.video.videoId === video.videoId) {
        setState({
          ...state,
          chapters: parseChaptersFromDescription(
            value.description,
            value.durationSeconds,
          ),
        });
      }
      if (!value.isLive) {
        void loadSegments(video.videoId, value.durationSeconds);
      }
      void loadUpNext(video.videoId);
      return value;
    })
    .catch(() => null);
  detailLoading = detail.finally(() => {
    if (loadingId === video.videoId) detailLoading = null;
  });

  // The signed playlist comes with the video's detail (which also gives Now
  // Playing its title and artwork).
  void detail.then(() => {
    if (loadingId === video.videoId) void tryNextSource();
  });
  if (state) setResumeAction(state.video);
}

/** Fills in what the opener didn't know about the current video. */
function mergeVideo(videoId: string, known: Partial<NativePlayRequest>) {
  if (!state || state.video.videoId !== videoId) return;
  const video = { ...state.video };
  for (const [key, value] of Object.entries(known)) {
    const field = key as keyof NativePlayRequest;
    if (value !== undefined && !video[field]) {
      (video as Record<string, unknown>)[field] = value;
    }
  }
  setState({ ...state, video });
  progress.video = video;
  setResumeAction(video);
}

/**
 * The watch page in the panel reports its video (`play` message): its
 * metadata, and where to resume from history. A resume position applies only
 * near the start, so it never yanks a video the user is already watching.
 */
export function applyPageHints(video: NativePlayRequest) {
  if (state?.video.videoId !== video.videoId) return;
  mergeVideo(video.videoId, video);
  if (resumeSettled || video.isLive) return;
  resumeSettled = true;
  const resumeAt = video.startSeconds ?? 0;
  if (resumeAt < 5) return;
  const current = getPlayer();
  if (readyFor === video.videoId && current.status === "readyToPlay") {
    if (current.currentTime < 3) current.currentTime = resumeAt;
  } else {
    seekTo = resumeAt;
  }
}

/**
 * A page outside the panel asked to play (a watch page loaded in a tab): open
 * it in the panel, with what the page knows.
 */
export function playVideo(video: NativePlayRequest) {
  openVideo(video);
  applyPageHints(video);
}

/** Plays an Up next item (tapped, or at the end of the current video). */
export function playNext(
  item: UpNextItem,
  options: { present?: boolean } = {},
) {
  if (item.fromQueue) {
    void trpc.queue.remove.mutate({ videoId: item.videoId }).catch(() => {});
  }
  openVideo(
    {
      videoId: item.videoId,
      title: item.title,
      channelName: item.channelName,
      poster: item.thumbnailUrl,
      durationSeconds: item.durationSeconds,
    },
    { ...options, fromQueue: item.fromQueue },
  );
}

let refreshTimer: ReturnType<typeof setTimeout> | null = null;

/**
 * The queue changed (the page added or removed a video, or reordered it):
 * reload Up next. Debounced, as every open page reports the change.
 */
export function refreshUpNext() {
  const videoId = state?.video.videoId;
  if (!videoId) return;
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => {
    refreshTimer = null;
    if (state?.video.videoId === videoId) void loadUpNext(videoId);
  }, 400);
}

/**
 * Fills in Up next: the queue (signed in), then related videos. "Autoplay
 * next" comes from the account's settings (signed out: on, the web default).
 */
async function loadUpNext(videoId: string) {
  const signedIn = Boolean(await getToken());
  const [queue, settings, related] = await Promise.all([
    signedIn
      ? trpc.queue.listDetailed.query().catch(() => [])
      : Promise.resolve([]),
    signedIn
      ? trpc.settings.get.query().catch(() => null)
      : Promise.resolve(null),
    trpc.video.related.query({ videoId }).catch(() => null),
  ]);
  const current = state;
  if (current?.video.videoId !== videoId) return;
  const seen = new Set([videoId]);
  const upNext: UpNextItem[] = [];
  const add = (item: UpNextItem) => {
    if (seen.has(item.videoId)) return;
    seen.add(item.videoId);
    upNext.push(item);
  };
  for (const item of queue) {
    add({
      videoId: item.videoId,
      title: item.videoTitle,
      channelName: item.channelName ?? undefined,
      thumbnailUrl: item.thumbnailUrl && absolute(item.thumbnailUrl),
      durationSeconds: item.durationSeconds,
      fromQueue: true,
    });
  }
  for (const video of related?.videos ?? []) {
    add({
      videoId: video.videoId,
      title: video.title,
      channelName: video.channelName,
      thumbnailUrl: video.thumbnailUrl && absolute(video.thumbnailUrl),
      durationSeconds: video.durationSeconds,
      fromQueue: false,
    });
  }
  setState({
    ...current,
    upNext,
    autoplayNext: settings?.autoplayNext ?? true,
  });
}

/** Loads the current video again from its first source (after an error). */
export function retryPlayback() {
  const video = state?.video;
  if (!video) return;
  const position = getPlayer().currentTime;
  setState(null);
  openVideo(
    {
      ...video,
      startSeconds: position > 0 ? position : video.startSeconds,
    },
    { present: false },
  );
}

// --- "Still watching?" (live only) -------------------------------------------

let lastInteractionAt = Date.now();
/** Whether the last pause came while the stream was ready (see playingChange). */
let pausedWhileReady = false;

/** Someone touched the player panel or mini player, or used its controls. */
export function noteInteraction() {
  lastInteractionAt = Date.now();
}

/**
 * A live stream left hours without interaction, also in the background or in
 * Picture-in-Picture, is unloaded rather than paused: AVPlayer keeps
 * reloading a live playlist while paused, and every reload is a request to
 * YouTube. The panel and mini player then offer to carry on.
 */
function stopIfIdleLive() {
  if (!state || state.idleStopped || state.error) return;
  const isLive = state.video.isLive === true;
  if (!shouldStopIdleLive(lastInteractionAt, Date.now(), isLive)) return;
  clearReadyTimer();
  loadingId = null;
  pending = [];
  getPlayer().pause();
  void getPlayer().replaceAsync(null);
  setState({ ...state, idleStopped: true });
}

setInterval(stopIfIdleLive, LIVE_IDLE_CHECK_MS);

/** "Still watching?" answered: loads the live stream again, at the live edge. */
export function resumeAfterIdle() {
  const video = state?.idleStopped ? state.video : null;
  if (!video) return;
  openVideo({ ...video, startSeconds: undefined }, { present: false });
}

/**
 * The player's Autoplay switch: the account's "Autoplay next" (as on the
 * web), changed for the current video at once and saved when signed in.
 */
export function setAutoplayNext(autoplayNext: boolean) {
  if (!state) return;
  setState({ ...state, autoplayNext });
  void getToken().then((token) => {
    if (token)
      void trpc.settings.update.mutate({ autoplayNext }).catch(() => {});
  });
}

/** Stops playback and leaves the mini player. */
export function stopPlayback() {
  clearReadyTimer();
  void saveProgress();
  getPlayer().pause();
  void getPlayer().replaceAsync(null);
  loadingId = null;
  pending = [];
  progress.reset(null);
  setState(null);
  setPlayerMode("expanded");
}

// --- Watch progress ----------------------------------------------------------

/** Matches the web and TV trackers. */
const SAVE_INTERVAL_MS = 20_000;
const COMPLETION_RATIO = 0.9;
const MIN_TRACKED_SECONDS = 5;
const MAX_TRACKED_SECONDS = 86_400;

const clamp = (value: number) =>
  Math.min(MAX_TRACKED_SECONDS, Math.max(0, Math.floor(value)));

/**
 * Records watch progress to history as the TV app does
 * (apps/tv/src/lib/record-watch-progress.ts): position for Continue watching,
 * time actually played as the recommender's signal. Needs the app's session.
 */
const progress = {
  video: null as NativePlayRequest | null,
  detail: null as VideoDetail | null,
  playing: false,
  playedMs: 0,
  lastTick: Date.now(),
  reset(video: NativePlayRequest | null) {
    this.video = video;
    this.detail = null;
    this.playing = false;
    this.playedMs = 0;
    this.lastTick = Date.now();
  },
  accumulate() {
    const now = Date.now();
    if (this.playing) this.playedMs += now - this.lastTick;
    this.lastTick = now;
  },
};

async function saveProgress() {
  progress.accumulate();
  const { video, detail } = progress;
  if (!video || video.isLive || !detail?.channelId) return;
  const playedSeconds = clamp(progress.playedMs / 1000);
  if (playedSeconds < MIN_TRACKED_SECONDS) return;
  if (!(await getToken())) return;
  const positionSeconds = clamp(getPlayer().currentTime);
  const durationSeconds = clamp(
    detail.durationSeconds ?? video.durationSeconds ?? 0,
  );
  await trpc.history.upsertEvent
    .mutate({
      videoId: video.videoId,
      channelId: detail.channelId,
      durationWatched: playedSeconds,
      positionSeconds,
      completed:
        durationSeconds > 0 &&
        positionSeconds >= durationSeconds * COMPLETION_RATIO,
      videoDurationSeconds: durationSeconds,
      isShort: false,
      videoTitle: video.title,
      channelName: video.channelName ?? detail.channelName,
    })
    .catch(() => {});
}

setInterval(() => {
  if (progress.playing) void saveProgress();
}, SAVE_INTERVAL_MS);

/** Saves progress now: the app is going to the background. */
export function flushProgress() {
  void saveProgress();
}
