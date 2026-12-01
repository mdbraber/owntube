"use client";

import type { WebMusicItem } from "@/server/music/catalog";

/**
 * Inside the OwnTube Music iOS app (`OwnTubeMusic/` in the user agent), songs
 * play in the app's native player, which keeps going with the screen locked
 * and shows on the lock screen. This stands in for the <audio> element: what
 * the web player does to it goes to the app, and the app's state comes back
 * as the same events. The app also gets the whole queue, so it moves on to
 * the next song by itself in the background and says so ("advanced").
 */

export const MUSIC_APP_UA_TOKEN = "OwnTubeMusic/";

type Bridge = { postMessage: (data: string) => void };

function bridge(): Bridge | null {
  if (typeof window === "undefined") return null;
  return (
    (window as unknown as { ReactNativeWebView?: Bridge }).ReactNativeWebView ??
    null
  );
}

export function inMusicApp(): boolean {
  return (
    typeof navigator !== "undefined" &&
    navigator.userAgent.includes(MUSIC_APP_UA_TOKEN) &&
    bridge() !== null
  );
}

/** A queue item as the app needs it (absolute artwork, names only). */
export type NativeTrack = {
  id: string;
  title: string;
  artist: string;
  artwork?: string;
};

export type NativeMusicCommand =
  | {
      type: "music";
      cmd: "load";
      url: string;
      track: NativeTrack;
      index: number;
      play: boolean;
    }
  | { type: "music"; cmd: "play" | "pause" }
  | { type: "music"; cmd: "seek"; seconds: number }
  | {
      type: "music";
      cmd: "queue";
      queue: NativeTrack[];
      index: number;
      repeat: "off" | "all" | "one";
    };

/** What the app reports, through `window.dispatchEvent("ot:music-native")`. */
export type NativeMusicState = {
  playing: boolean;
  buffering: boolean;
  position: number;
  duration: number;
  error?: boolean;
  /** Set when the app moved on to another song by itself. */
  advanced?: number;
};

export const NATIVE_MUSIC_EVENT = "ot:music-native";

export function nativeTrack(t: WebMusicItem): NativeTrack {
  return {
    id: t.id,
    title: t.title,
    artist: t.artists.map((a) => a.name).join(", "),
    ...(t.thumbnailUrl
      ? { artwork: new URL(t.thumbnailUrl, window.location.href).href }
      : {}),
  };
}

export function postMusic(command: NativeMusicCommand): void {
  bridge()?.postMessage(JSON.stringify(command));
}

/**
 * The subset of HTMLAudioElement the player uses. `src` takes the stream
 * URL; the track it belongs to is set just before (`setTrack`).
 */
export class NativeAudio extends EventTarget {
  paused = true;
  duration = Number.NaN;
  #currentTime = 0;
  #track: { track: NativeTrack; index: number } | null = null;
  /** Called with the queue index when the app moved on by itself. */
  onAdvanced: ((index: number) => void) | null = null;

  constructor() {
    super();
    window.addEventListener(NATIVE_MUSIC_EVENT, (e) =>
      this.#update((e as CustomEvent<NativeMusicState>).detail),
    );
  }

  setTrack(track: NativeTrack, index: number) {
    this.#track = { track, index };
  }

  set src(url: string) {
    if (!this.#track) return;
    this.#currentTime = 0;
    postMusic({
      type: "music",
      cmd: "load",
      url: new URL(url, window.location.href).href,
      track: this.#track.track,
      index: this.#track.index,
      play: false,
    });
  }

  get currentTime(): number {
    return this.#currentTime;
  }
  set currentTime(seconds: number) {
    this.#currentTime = seconds;
    postMusic({ type: "music", cmd: "seek", seconds });
  }

  play(): Promise<void> {
    postMusic({ type: "music", cmd: "play" });
    return Promise.resolve();
  }
  pause(): void {
    postMusic({ type: "music", cmd: "pause" });
  }

  #update(s: NativeMusicState) {
    if (s.advanced !== undefined) this.onAdvanced?.(s.advanced);
    const wasPaused = this.paused;
    this.paused = !s.playing;
    this.#currentTime = s.position;
    if (s.duration > 0 && s.duration !== this.duration) {
      this.duration = s.duration;
      this.dispatchEvent(new Event("durationchange"));
    }
    if (wasPaused !== this.paused)
      this.dispatchEvent(new Event(this.paused ? "pause" : "play"));
    if (!this.paused && !s.buffering) this.dispatchEvent(new Event("playing"));
    if (s.buffering) this.dispatchEvent(new Event("waiting"));
    if (s.error) this.dispatchEvent(new Event("error"));
    this.dispatchEvent(new Event("timeupdate"));
  }
}
