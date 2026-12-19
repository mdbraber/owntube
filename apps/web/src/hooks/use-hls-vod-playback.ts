"use client";

import type Hls from "hls.js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  recordPlayerError,
  registerStatsSource,
} from "@/components/player/player-stats";
import {
  languageFirstAudioMenuLabel,
  normalizeLanguageTag,
} from "@/lib/audio-track-label";
import { autoplayWithMutedFallback } from "@/lib/autoplay-muted";
import { hlsVodConfig } from "@/lib/hls-config";
import { isIosLikeBrowser } from "@/lib/ios-playback";
import { prefersNativeHls } from "@/lib/native-hls";
import { qualityLabel, tallest } from "@/lib/quality-label";

/**
 * Audio language renditions from the HLS master (one EXT-X-MEDIA per language
 * — see hls/generate.ts). `items` stays empty for single-language videos.
 */
export type HlsVodAudioState = {
  items: { label: string }[];
  index: number;
  setIndex: (i: number) => void;
};

/**
 * hls.js's levels for the quality menu, lowest first (hls.js's own order).
 * Empty on the native path, which has no level API.
 */
export type HlsQualityState = {
  items: { level: number; label: string }[];
  /** Level playing now (hls.js `currentLevel`), -1 before the first switch. */
  activeLevel: number;
  /** hls.js picks the level itself (ABR). */
  auto: boolean;
  /** `null` hands the choice back to ABR; a level index pins it. */
  setLevel: (level: number | null) => void;
};

/** What the hook reports: the audio picker, quality levels, and which engine is playing. */
export type HlsVodPlaybackState = HlsVodAudioState & {
  /**
   * The browser plays the manifest itself (`video.src`), so the element holds a
   * plain URL and can go to an AirPlay receiver as it is.
   */
  native: boolean;
  quality: HlsQualityState;
};

/** WebKit's non-standard `HTMLMediaElement.audioTracks` (native HLS only). */
type NativeAudioTrack = {
  enabled: boolean;
  label: string;
  language: string;
};
type NativeAudioTrackList = {
  length: number;
  [index: number]: NativeAudioTrack;
  addEventListener(type: string, cb: () => void): void;
  removeEventListener(type: string, cb: () => void): void;
};

function nativeAudioTracksOf(
  video: HTMLVideoElement,
): NativeAudioTrackList | null {
  const list = (video as HTMLVideoElement & { audioTracks?: unknown })
    .audioTracks;
  return list ? (list as NativeAudioTrackList) : null;
}

/**
 * Whether this track is the video's original audio: its language equals the
 * video page's original language (full tag or primary subtag — a manifest may
 * say `de` where the page says `de-DE`), or its label ends in "(Original)"
 * (the gateway marks the original's rendition that way).
 */
function isOriginalAudioTrack(
  track: NativeAudioTrack,
  originalLanguage: string | undefined,
): boolean {
  const trackTag = normalizeLanguageTag(track.language).toLowerCase();
  const originalTag = normalizeLanguageTag(originalLanguage).toLowerCase();
  if (trackTag && originalTag) {
    if (
      trackTag === originalTag ||
      trackTag.split("-")[0] === originalTag.split("-")[0]
    )
      return true;
  }
  return /\(original\)\s*$/i.test(track.label ?? "");
}

/**
 * Play our server-generated VOD HLS on a plain `<video>`.
 *
 * On iPhone and iPad we set `video.src` directly so playback is **native** —
 * hardware-decoded, no MSE, and castable over AirPlay (see `prefersNativeHls`).
 * MSE engines (dash.js, hls.js-on-ManagedMediaSource) also stall the video
 * track on iOS while audio keeps playing. Everywhere else we use hls.js.
 * Segments are the gateway's, on this origin, so no cross-origin proxying is
 * needed.
 *
 * Returns the audio-language state for the in-player picker, sourced from
 * hls.js's audio-track API or, on the native path, WebKit's `audioTracks`,
 * and whether the native path is the one playing.
 */
export function useHlsVodPlayback(
  videoRef: React.RefObject<HTMLVideoElement | null>,
  src: string,
  streamKey: string,
  startAtSeconds?: number,
  autoPlay = false,
  onFatalError?: () => void,
  /**
   * Throughput (bits/s) to start ABR from instead of hls.js's 500 kbit/s
   * guess: what dash.js had measured when this takes over from it.
   */
  startBandwidthBps?: number,
  /**
   * The video's original audio language (the video page's `originalLanguage`).
   * Native players (WebKit, AVPlayer) start on a dub matching the system
   * language despite DEFAULT=YES on the original, so the native path forces
   * this track on once per source; later changes are the viewer's own.
   */
  originalAudioLanguage?: string | null,
): HlsVodPlaybackState {
  const hlsRef = useRef<Hls | null>(null);
  const onFatalErrorRef = useRef(onFatalError);
  onFatalErrorRef.current = onFatalError;
  const startAtRef = useRef(startAtSeconds);
  startAtRef.current = startAtSeconds;
  const autoPlayRef = useRef(autoPlay);
  autoPlayRef.current = autoPlay;
  const [audioItems, setAudioItems] = useState<{ label: string }[]>([]);
  const [audioIndex, setAudioIndex] = useState(0);
  const [native, setNative] = useState(false);
  const startBandwidthRef = useRef(startBandwidthBps);
  startBandwidthRef.current = startBandwidthBps;
  const originalLanguageRef = useRef<string | undefined>(undefined);
  originalLanguageRef.current = originalAudioLanguage ?? undefined;
  const [qualityItems, setQualityItems] = useState<
    { level: number; label: string }[]
  >([]);
  const [activeLevel, setActiveLevel] = useState(-1);
  const [autoLevel, setAutoLevel] = useState(true);
  const setLevel = useCallback((level: number | null) => {
    const instance = hlsRef.current;
    if (!instance) return;
    // -1 is hls.js's "automatic"; a level index switches now (flushing what
    // is buffered at the old level) and stays until the next video.
    instance.currentLevel = level ?? -1;
    setAutoLevel(level == null);
  }, []);
  const setAudioImplRef = useRef<(i: number) => void>(() => {});
  const setAudioIndexImperative = useCallback((i: number) => {
    setAudioImplRef.current(i);
  }, []);

  // Start playback when autoplay turns ON after setup. Key case: a pre-warmed
  // shorts slide attaches + buffers while paused (autoplay off), then becomes
  // active (autoplay on) — but MANIFEST_PARSED / loadedmetadata already fired
  // during preload, so their one-shot play attempt is long gone and nothing
  // else would start it. This effect covers the transition (and retries on the
  // next ready event). Muted shorts start fine; the watch page only reaches
  // here when its own autoplay setting is on.
  useEffect(() => {
    if (!autoPlay) return;
    const v = videoRef.current;
    if (!v) return;
    // Auto-play until playback has started ONCE, then stop forcing it. Without
    // this the canplay/loadeddata listeners re-fire whenever the media re-reaches
    // ready — e.g. Safari re-buffering a backgrounded tab — and resume a video
    // the user deliberately paused. Retries stay armed until the first real
    // start (covers autoplay initially blocked, or a pre-warmed shorts slide).
    // A re-attach over an already-playing video (mini-player transitions,
    // host re-activation) counts as started — otherwise no 'playing' event
    // ever fires after mount and the retry stays armed forever.
    let started = !v.paused;
    const markStarted = () => {
      started = true;
    };
    const play = () => {
      if (started) return;
      // Never auto-start an ended video: play() on an ended element restarts
      // it from 0 (the "finished video replays itself" bug — canplay refires
      // around the ended transition and re-triggered this retry).
      if (v.ended) return;
      if (v.paused) void autoplayWithMutedFallback(v);
    };
    play();
    v.addEventListener("playing", markStarted);
    v.addEventListener("canplay", play);
    v.addEventListener("loadeddata", play);
    return () => {
      v.removeEventListener("playing", markStarted);
      v.removeEventListener("canplay", play);
      v.removeEventListener("loadeddata", play);
    };
  }, [autoPlay, videoRef]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: streamKey forces a fresh instance when the source swaps without changing the URL.
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !src) return;

    // Fresh source: reset the pickers until the new manifest reports.
    setAudioItems([]);
    setAudioIndex(0);
    setQualityItems([]);
    setActiveLevel(-1);
    setAutoLevel(true);

    const applyStartAndPlay = () => {
      const start = startAtRef.current;
      if (typeof start === "number" && Number.isFinite(start) && start > 0) {
        try {
          video.currentTime = start;
        } catch {
          /* not seekable yet */
        }
      }
      if (autoPlayRef.current) void autoplayWithMutedFallback(video);
    };

    // Native on iPhone and iPad (also in desktop mode), hls.js elsewhere; see
    // `prefersNativeHls`. A real Mac keeps hls.js: its media stack rejects our
    // byte-range fMP4 manifest natively (MEDIA_ERR_SRC_NOT_SUPPORTED), and it
    // casts through the separate element (use-cast-handoff). See
    // use-dash-playback for the sibling MMS/MSE notes.
    const useNative = prefersNativeHls({
      canPlayNativeHls:
        video.canPlayType("application/vnd.apple.mpegurl") !== "" ||
        video.canPlayType("application/x-mpegURL") !== "",
      hasRealMediaSource:
        typeof window !== "undefined" && "MediaSource" in window,
      iosLike: isIosLikeBrowser(),
    });
    if (useNative) {
      const nativeSrc = src;
      setNative(true);
      // Language renditions surface on WebKit's AudioTrackList. The manifest
      // marks the original DEFAULT=YES (see playback/hls.ts), but iOS's player
      // still starts on a dub matching the system language (an English iPhone
      // got the English auto-dub of a Dutch video). So once per source, when
      // the list first appears, enable the original audio — by language, or by
      // the manifest's "(Original)" label; later changes are the viewer's own
      // choice.
      let startTrackPicked = false;
      const syncNativeAudio = () => {
        const list = nativeAudioTracksOf(video);
        if (!list) return;
        const tracks: NativeAudioTrack[] = [];
        for (let i = 0; i < list.length; i++) {
          const t = list[i];
          if (t) tracks.push(t);
        }
        if (!startTrackPicked && tracks.length > 1) {
          startTrackPicked = true;
          const original = tracks.findIndex((t) =>
            isOriginalAudioTrack(t, originalLanguageRef.current),
          );
          if (original >= 0 && !tracks[original]?.enabled) {
            tracks.forEach((t, k) => {
              t.enabled = k === original;
            });
          }
        }
        setAudioItems(
          tracks.length > 1
            ? tracks.map((t, i) => ({
                label: languageFirstAudioMenuLabel({
                  displayName: t.label || null,
                  language: t.language || null,
                  qualityFallback: null,
                  index: i,
                }),
              }))
            : [],
        );
        const enabled = tracks.findIndex((t) => t.enabled);
        if (enabled >= 0) setAudioIndex(enabled);
      };
      setAudioImplRef.current = (i: number) => {
        const list = nativeAudioTracksOf(video);
        if (!list) return;
        for (let k = 0; k < list.length; k++) {
          const t = list[k];
          if (t) t.enabled = k === i;
        }
        setAudioIndex(i);
      };
      const trackEvents = nativeAudioTracksOf(video);
      trackEvents?.addEventListener("addtrack", syncNativeAudio);
      trackEvents?.addEventListener("removetrack", syncNativeAudio);
      trackEvents?.addEventListener("change", syncNativeAudio);
      const onLoaded = () => {
        applyStartAndPlay();
        syncNativeAudio();
      };
      const onError = () => onFatalErrorRef.current?.();
      video.addEventListener("loadedmetadata", onLoaded, { once: true });
      video.addEventListener("error", onError);
      video.src = nativeSrc;
      video.load();
      const unregisterStats = registerStatsSource(video, () => ({
        engine: "Native HLS",
        src: nativeSrc,
      }));
      return () => {
        unregisterStats();
        setAudioImplRef.current = () => {};
        trackEvents?.removeEventListener("addtrack", syncNativeAudio);
        trackEvents?.removeEventListener("removetrack", syncNativeAudio);
        trackEvents?.removeEventListener("change", syncNativeAudio);
        video.removeEventListener("loadedmetadata", onLoaded);
        video.removeEventListener("error", onError);
        video.removeAttribute("src");
        video.load();
      };
    }

    // hls.js: non-Safari, and Safari on the macOS media stack (real Mac /
    // desktop-mode iPad) where native HLS rejects the manifest.
    setNative(false);
    let cancelled = false;
    let hls: Hls | null = null;
    let unregisterStats = () => {};
    // This hook is the one place that reports a failed source (the block's
    // <video> has no onError of its own): two reporters for one failure
    // spent two page-reload recoveries on it, or skipped two shorts.
    let elementErrorTimer: number | undefined;
    const clearElementErrorTimer = () => {
      if (elementErrorTimer !== undefined) {
        window.clearTimeout(elementErrorTimer);
        elementErrorTimer = undefined;
      }
    };
    // One failure, one report: after hls.js (or the element timer) gave up,
    // a late element `error` must not report it again.
    let fatalReported = false;
    const reportFatal = () => {
      if (fatalReported) return;
      fatalReported = true;
      clearElementErrorTimer();
      onFatalErrorRef.current?.();
    };
    let onElementError = () => reportFatal();
    void (async () => {
      const { default: HlsCtor } = await import("hls.js");
      if (cancelled || !videoRef.current) return;
      if (!HlsCtor.isSupported()) {
        video.addEventListener("error", onElementError);
        video.src = src;
        video.addEventListener("loadedmetadata", applyStartAndPlay, {
          once: true,
        });
        return;
      }
      // Taking over from dash.js (the DASH fallback) means this element may
      // still hold dash.js's source and the decode error that made it give
      // up. Start hls.js from an empty element, not on top of that state.
      if (video.error || video.getAttribute("src") || video.currentSrc) {
        video.removeAttribute("src");
        video.load();
      }
      hls = new HlsCtor(hlsVodConfig(startBandwidthRef.current));
      hlsRef.current = hls;
      // A fatal media error (Safari: MEDIA_ERR_DECODE) gets hls.js's own
      // recovery first: `recoverMediaError` builds a new MediaSource on this
      // element and reloads from the current position; a second one also
      // swaps the audio codec, as hls.js recommends. Only a third, or any
      // fatal network/other error, gives up.
      let mediaRecoveries = 0;
      // A decode error also fires the element's `error` event. hls.js notices
      // it on its next append and reports a fatal media error, which the
      // recovery below handles. Reporting the element error at once reloaded
      // the page under that recovery, so give hls.js a moment, and give up
      // only if it stays silent (nothing left to append near the end).
      onElementError = () => {
        if (fatalReported) return;
        clearElementErrorTimer();
        elementErrorTimer = window.setTimeout(() => {
          elementErrorTimer = undefined;
          // A recovery attaches a fresh MediaSource, which clears the error.
          if (!video.error || fatalReported) return;
          recordPlayerError(video, "media error, hls.js silent (fatal)");
          reportFatal();
        }, 3_000);
      };
      video.addEventListener("error", onElementError);
      hls.on(HlsCtor.Events.ERROR, (_e, data) => {
        if (!data.fatal || fatalReported) return;
        clearElementErrorTimer();
        const instance = hlsRef.current;
        if (
          instance &&
          data.type === HlsCtor.ErrorTypes.MEDIA_ERROR &&
          mediaRecoveries < 2
        ) {
          mediaRecoveries += 1;
          recordPlayerError(
            video,
            `hls.js ${data.details}: recovering (${mediaRecoveries}/2)`,
          );
          if (mediaRecoveries === 2) instance.swapAudioCodec();
          instance.recoverMediaError();
          return;
        }
        recordPlayerError(video, `hls.js ${data.details} (fatal)`);
        reportFatal();
      });
      hls.on(HlsCtor.Events.MANIFEST_PARSED, (_e, data) => {
        setQualityItems(
          data.levels.map((l, level) => ({
            level,
            label: qualityLabel(l.width, l.height),
          })),
        );
        applyStartAndPlay();
      });
      hls.on(HlsCtor.Events.LEVEL_SWITCHED, (_e, data) => {
        setActiveLevel(data.level);
      });
      // Language renditions from the master's audio group. hls.js starts on
      // the DEFAULT=YES entry (the original — see hls/generate.ts).
      hls.on(HlsCtor.Events.AUDIO_TRACKS_UPDATED, () => {
        const tracks = hls?.audioTracks ?? [];
        setAudioItems(
          tracks.length > 1
            ? tracks.map((t, i) => ({
                label: languageFirstAudioMenuLabel({
                  displayName: t.name || null,
                  language: t.lang || null,
                  qualityFallback: null,
                  index: i,
                }),
              }))
            : [],
        );
        const current = hls?.audioTrack ?? -1;
        if (current >= 0) setAudioIndex(current);
      });
      hls.on(HlsCtor.Events.AUDIO_TRACK_SWITCHED, (_e, data) => {
        setAudioIndex(data.id);
      });
      setAudioImplRef.current = (i: number) => {
        if (hlsRef.current) hlsRef.current.audioTrack = i;
      };
      const instance = hls;
      unregisterStats = registerStatsSource(video, () => {
        const level = instance.levels[instance.currentLevel];
        const track = instance.audioTracks[instance.audioTrack];
        return {
          engine: `hls.js ${HlsCtor.version}`,
          src,
          renditionUrl: level?.uri,
          width: level?.width,
          height: level?.height,
          frameRate: level?.frameRate,
          videoCodec: level?.videoCodec,
          audioCodec: track?.audioCodec ?? level?.audioCodec,
          bitrateKbps: level ? level.bitrate / 1000 : undefined,
          bandwidthKbps: instance.bandwidthEstimate / 1000,
          abr: instance.autoLevelEnabled ? "Auto" : "Manual",
          maxRendition: tallest(instance.levels),
        };
      });
      hls.loadSource(src);
      hls.attachMedia(video);
    })();

    return () => {
      cancelled = true;
      clearElementErrorTimer();
      video.removeEventListener("error", onElementError);
      unregisterStats();
      setAudioImplRef.current = () => {};
      hls?.destroy();
      hlsRef.current = null;
      const v = videoRef.current;
      if (v) {
        v.removeAttribute("src");
        v.load();
      }
    };
  }, [videoRef, src, streamKey]);

  const quality = useMemo<HlsQualityState>(
    () => ({ items: qualityItems, activeLevel, auto: autoLevel, setLevel }),
    [qualityItems, activeLevel, autoLevel, setLevel],
  );

  return {
    items: audioItems,
    index: audioIndex,
    setIndex: setAudioIndexImperative,
    native,
    quality,
  };
}
