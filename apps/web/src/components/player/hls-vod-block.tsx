"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNativeAdapter } from "@/components/player/player-adapters";
import { usePlayerCaptions } from "@/components/player/player-captions";
import { PlayerChrome } from "@/components/player/player-chrome";
import {
  useMiniPlayerMediaBootstrap,
  useReportVideoIntrinsics,
  useShortsNativeAutoplay,
} from "@/components/player/player-media-hooks";
import type { CaptionTrack } from "@/components/player/player-payload";
import {
  type AudioModel,
  dashQualityModel,
  hlsQualityModel,
  type QualityModel,
} from "@/components/player/player-quality";
import { readEngineStats } from "@/components/player/player-stats";
import type { SponsorBlockChromeProps } from "@/components/player/player-types";
import { useBackgroundPlayback } from "@/hooks/use-background-playback";
import {
  pickDashVideoFamily,
  useDashPlayback,
} from "@/hooks/use-dash-playback";
import { useHlsVodPlayback } from "@/hooks/use-hls-vod-playback";
import type { ScrubPreviewConfig } from "@/hooks/use-scrub-frame-preview";
import { isIosLikeBrowser } from "@/lib/ios-playback";
import {
  getShortsMuted,
  useShortsAudioPersist,
  useShortsUnmuteAfterPlay,
} from "@/lib/shorts-audio-pref";
import { cn } from "@/lib/utils";
import type { VideoChapter } from "@/lib/video-chapters";
import type { VideoHeatmap } from "@/server/catalog/types";

/**
 * Plays the gateway's signed VOD manifests on a plain `<video>`: DASH on
 * dash.js where MSE does better, else HLS — native on Safari/iOS
 * (hardware-decoded, reliable seeking), hls.js everywhere else. Every segment
 * is the gateway's (same origin), so no googlevideo URL reaches the browser.
 *
 * Modeled on `NativeMuxedBlock`; the source is attached by the hook (never via
 * a `src` attribute), and `useNativeAdapter` drives OwnTube's `PlayerChrome`.
 * OwnTube's chrome is used on every platform (including iOS) so SponsorBlock
 * segments/skipping and the rest of the custom UI are always available — the
 * same as the mini player and the muxed/split blocks.
 */
export function HlsVodBlock({
  src,
  poster,
  title,
  reactKey,
  captions,
  volume,
  setVolume,
  settingsOpen,
  onSettingsOpenChange,
  chapters,
  heatmap,
  videoId,
  sponsorSegments,
  sponsorBlockPrefs,
  startAtSeconds,
  cinemaMode,
  onExitCinema,
  onToggleCinema,
  onPlaybackError,
  onEnded,
  nextUp,
  queue,
  autoplayNext,
  onToggleAutoplayNext,
  onPlayNext,
  scrubPreview,
  miniMode = false,
  shortsMode = false,
  shortsActive = true,
  miniStartPaused = false,
  autoplay = false,
  restoredVolume,
  restoredMuted,
  onVideoIntrinsics,
  defaultQualityHeightCap = 1080,
  fullscreenAutoBestQuality = false,
  dvr = false,
  dash,
}: SponsorBlockChromeProps & {
  /** The signed HLS master playlist. */
  src: string;
  /** The signed DASH manifest, played where MSE does better; null for DVR. */
  dash: string | null;
  poster?: string;
  title: string;
  reactKey: string;
  captions?: CaptionTrack[];
  volume: number;
  setVolume: (v: number) => void;
  settingsOpen: boolean;
  onSettingsOpenChange: (open: boolean) => void;
  chapters: VideoChapter[];
  /** YouTube's "Most replayed" graph, drawn over the seek bar. */
  heatmap?: VideoHeatmap;
  startAtSeconds?: number;
  cinemaMode: boolean;
  onExitCinema: () => void;
  onToggleCinema: () => void;
  onPlaybackError?: () => void;
  onEnded?: () => void;
  nextUp?: { href: string; title: string } | null;
  queue?: { href: string; title: string }[];
  autoplayNext: boolean;
  onToggleAutoplayNext: () => void;
  onPlayNext: () => void;
  scrubPreview?: ScrubPreviewConfig | null;
  miniMode?: boolean;
  shortsMode?: boolean;
  shortsActive?: boolean;
  miniStartPaused?: boolean;
  autoplay?: boolean;
  restoredVolume?: number;
  restoredMuted?: boolean;
  onVideoIntrinsics?: (width: number, height: number) => void;
  /** DASH ABR ceiling (both windowed and fullscreen) — null means uncapped. */
  defaultQualityHeightCap?: number | null;
  /** Jump to the best DASH quality on entering fullscreen, restore on exit. */
  fullscreenAutoBestQuality?: boolean;
  /** Post-live DVR: plays as HLS everywhere. */
  dvr?: boolean;
}) {
  const shellRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  /** Last start time seeked to. Lets a `?t=` change (chapter click — a soft nav
   *  that does not remount the element) re-seek; normal playback does not. */
  const lastAppliedStartRef = useRef<number | undefined>(undefined);
  const miniShouldAutoplay = miniMode && !miniStartPaused;
  const emitPlaybackError = useCallback(() => {
    if (!onPlaybackError) return;
    window.setTimeout(() => onPlaybackError(), 0);
  }, [onPlaybackError]);

  // Play the DASH manifest where the browser can MSE-decode a better ladder
  // (VP9/AV1 → >1080p; HLS is AVC-only), else the HLS one. iOS keeps native
  // HLS — MSE strands video there. A dash.js fatal error drops back to HLS for
  // this stream. Decided post-mount (capability probes are browser-only), so
  // both hooks below see an empty src until then and neither double-initializes.
  const [dashDecision, setDashDecision] = useState<{
    key: string;
    src: string | null;
  } | null>(null);
  const [dashFailedKey, setDashFailedKey] = useState<string | null>(null);
  const dashFailed = dashFailedKey === reactKey;
  // Where the video was when DASH failed, and the throughput dash.js had
  // measured: the HLS fallback continues there, at a matching quality,
  // instead of starting the video over at 360p.
  const [fallbackStart, setFallbackStart] = useState<{
    key: string;
    at: number;
    bandwidthBps?: number;
  } | null>(null);
  useEffect(() => {
    if (dashFailed || shortsMode || !dash || dvr || isIosLikeBrowser()) {
      setDashDecision({ key: reactKey, src: null });
      return;
    }
    const family = pickDashVideoFamily();
    setDashDecision({
      key: reactKey,
      src: family ? `${dash}&family=${family}` : null,
    });
  }, [dash, reactKey, shortsMode, dashFailed, dvr]);
  const decided = dashDecision?.key === reactKey;
  const dashSrc = decided ? dashDecision.src : null;
  // While dash.js owns the element, its errors are dash.js's to handle: it
  // resets its MediaSource and retries, and when it gives up it calls the
  // fallback below. The element's own `error` event must not also start the
  // full-page recovery then — that reload cut dash.js's recovery short, and
  // on a video that failed at the resume position it reloaded into the same
  // failure until the recovery budget ran out (Safari, MEDIA_ERR_DECODE).
  const dashActiveRef = useRef(false);
  dashActiveRef.current = dashSrc != null;
  const onVideoElementError = useCallback(() => {
    if (dashActiveRef.current) return;
    emitPlaybackError();
  }, [emitPlaybackError]);

  /**
   * Whether the active short *should* be playing — the source of truth the
   * autoplay drivers read, instead of `shortsActive` alone.
   *
   * `shortsActive` only means "this is the visible short"; treating it as "play
   * this" is what let a paused short resume when the player re-attached (iOS
   * re-fires canplay on foreground, and the fragile per-hook `startedOnce`
   * guards reset). Derive intent from real play/pause transitions instead, held
   * as component state so it survives those re-attaches and every driver agrees.
   *
   * Resets to true per stream, so swiping to a new short still autoplays.
   */
  const [shortsWantsPlay, setShortsWantsPlay] = useState(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset per stream
  useEffect(() => {
    setShortsWantsPlay(true);
  }, [reactKey]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the <video> is keyed by reactKey, so a new stream is a new element to re-attach to.
  useEffect(() => {
    if (!shortsMode) return;
    const el = videoRef.current;
    if (!el) return;
    const onPause = () => setShortsWantsPlay(false);
    const onPlay = () => setShortsWantsPlay(true);
    el.addEventListener("pause", onPause);
    el.addEventListener("play", onPlay);
    return () => {
      el.removeEventListener("pause", onPause);
      el.removeEventListener("play", onPlay);
    };
  }, [videoRef, shortsMode, reactKey]);

  const shortsShouldPlay = shortsMode && shortsActive && shortsWantsPlay;

  const hlsAudio = useHlsVodPlayback(
    videoRef,
    decided && !dashSrc ? src : "",
    reactKey,
    fallbackStart?.key === reactKey ? fallbackStart.at : startAtSeconds,
    shortsShouldPlay || miniShouldAutoplay || autoplay,
    emitPlaybackError,
    fallbackStart?.key === reactKey ? fallbackStart.bandwidthBps : undefined,
  );

  const dashQuality = useDashPlayback(
    videoRef,
    dashSrc ?? "",
    reactKey,
    startAtSeconds,
    shortsShouldPlay || miniShouldAutoplay || autoplay,
    () => {
      const video = videoRef.current;
      const at = video?.currentTime;
      // dash.js reports kbit/s; still registered here, before its teardown.
      const kbps = video ? readEngineStats(video)?.bandwidthKbps : undefined;
      setFallbackStart({
        key: reactKey,
        at:
          typeof at === "number" && Number.isFinite(at) && at > 0
            ? at
            : (startAtSeconds ?? 0),
        bandwidthBps:
          kbps && Number.isFinite(kbps) && kbps > 0 ? kbps * 1000 : undefined,
      });
      setDashFailedKey(reactKey);
    },
    defaultQualityHeightCap,
    fullscreenAutoBestQuality,
  );
  // DASH: dash.js's representations (see dashQualityModel). HLS on hls.js:
  // its AVC levels (to 1080p), so a stream that fell back from DASH can still
  // be put back on a higher quality by hand. Native HLS has no level API.
  const hlsQuality = hlsAudio.quality;
  const qualityModel: QualityModel = useMemo(
    () =>
      dashSrc ? dashQualityModel(dashQuality) : hlsQualityModel(hlsQuality),
    [dashSrc, dashQuality, hlsQuality],
  );

  // Language picker rows come from whichever engine is active: dash.js's
  // manifest tracks on the DASH upgrade path, hls.js/native renditions
  // otherwise. Single-language videos leave `items` empty → no menu entry.
  const activeAudio = dashSrc ? dashQuality.audio : hlsAudio;
  const audioModel: AudioModel =
    activeAudio.items.length > 1
      ? {
          kind: "tracks",
          index: activeAudio.index,
          setIndex: activeAudio.setIndex,
          items: activeAudio.items,
        }
      : { kind: "none" };

  const adapter = useNativeAdapter({
    videoRef,
    audioRef,
    externalVolume: volume,
    setExternalVolume: setVolume,
    // Seed the mute from the shared shorts pref (muted until the viewer unmutes
    // one, then it stays on across shorts).
    initialMuted: shortsMode ? getShortsMuted() : undefined,
    // Native HLS holds a plain URL, so this element goes to an AirPlay
    // receiver itself (an iPad AirPlays the element that is playing); there
    // is no separate cast element then (see `castsItself` below).
    castSelf: hlsAudio.native && !dashSrc,
  });
  useShortsAudioPersist(adapter.muted, shortsMode);
  useShortsUnmuteAfterPlay(videoRef, shortsMode, reactKey);

  // Sidecar caption <track>s join the element only once its source has loaded
  // metadata. iOS's native HLS player rejects the manifest outright
  // (MEDIA_ERR_SRC_NOT_SUPPORTED, no segment ever fetched) when the <video>
  // already holds <track> children as it starts loading — reproduced on an
  // iPhone with the production manifest: with the tracks 3/3 failures, without
  // or added after loadedmetadata every run played. The manifest carries the
  // same captions in-band meanwhile. Keyed on the active source so a swap hides
  // them again in the same commit, before the new source is attached.
  const activeSource = `${reactKey}|${dashSrc ?? (decided ? src : "")}`;
  const [captionsReadyFor, setCaptionsReadyFor] = useState<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: the <video> is keyed by reactKey, so a new stream is a new element to listen on.
  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const ready = () => setCaptionsReadyFor(activeSource);
    if (el.readyState >= HTMLMediaElement.HAVE_METADATA && el.currentSrc) {
      ready();
      return;
    }
    el.addEventListener("loadedmetadata", ready);
    return () => el.removeEventListener("loadedmetadata", ready);
  }, [videoRef, activeSource]);
  const sidecarCaptions = useMemo(
    () => (captionsReadyFor === activeSource ? (captions ?? []) : []),
    [captionsReadyFor, activeSource, captions],
  );

  const captionModel = usePlayerCaptions(
    videoRef,
    sidecarCaptions,
    reactKey,
    true,
  );

  useReportVideoIntrinsics(videoRef, onVideoIntrinsics);

  // Shorts autoplay: the browser blocks unmuted autoplay, so (like the muxed
  // block) keep retrying play on canplay/loadeddata — muted while the shared
  // pref is muted so it can start, unmuted once the viewer has turned sound on.
  useShortsNativeAutoplay(videoRef, shortsShouldPlay, reactKey, shortsMode);

  // Lock-screen / Control Center metadata and transport controls.
  useBackgroundPlayback(videoRef, {
    title,
    poster,
    enabled: !miniMode && !shortsMode,
  });

  // Re-seek whenever the requested start time changes to a NEW value. The
  // initial position is handled by `useHlsVodPlayback` (on loadedmetadata), but
  // a chapter click is a soft nav that changes `startAtSeconds` WITHOUT
  // remounting the element or reloading the source, so nothing else re-seeks.
  // `lastAppliedStartRef` keeps ordinary playback/scrubbing from re-seeking.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    if (
      typeof startAtSeconds !== "number" ||
      !Number.isFinite(startAtSeconds) ||
      startAtSeconds < 0
    ) {
      return;
    }
    if (lastAppliedStartRef.current === startAtSeconds) return;
    const apply = () => {
      lastAppliedStartRef.current = startAtSeconds;
      adapter.seek(startAtSeconds);
    };
    if (v.readyState >= 1) {
      apply();
    } else {
      v.addEventListener("loadedmetadata", apply, { once: true });
      return () => v.removeEventListener("loadedmetadata", apply);
    }
  }, [adapter, startAtSeconds]);

  useMiniPlayerMediaBootstrap(
    adapter,
    miniMode,
    shortsMode,
    restoredVolume,
    restoredMuted,
  );

  return (
    <div
      ref={shellRef}
      tabIndex={-1}
      className={cn(
        // Transparent in shorts so the slide's thumbnail backdrop shows through
        // while buffering / behind letterboxing; black everywhere else.
        "group/player relative overflow-hidden focus:outline-none",
        shortsMode
          ? "h-full w-full bg-transparent"
          : cinemaMode
            ? "aspect-video w-full max-h-[min(88vh,92dvh)] rounded-lg bg-black shadow-xl ring-1 ring-white/10"
            : "aspect-video w-full bg-black",
      )}
    >
      <video
        key={reactKey}
        ref={videoRef}
        poster={shortsMode ? undefined : poster}
        muted={shortsMode}
        playsInline
        x-webkit-airplay="allow"
        preload="auto"
        // Video/segments (dash.js/hls.js fetch these themselves, unaffected
        // by this attribute) and caption <track>s now live on the media
        // origin (see media-origin.ts) — cross-origin <track> loading
        // requires this. No credentials needed (media routes don't check
        // session), so "anonymous" (no cookies) is correct.
        crossOrigin="anonymous"
        onError={onVideoElementError}
        onEnded={onEnded}
        className="absolute inset-0 h-full w-full object-contain"
      >
        {sidecarCaptions.map((track) => (
          <track
            key={`${track.languageCode}-${track.label}`}
            kind="subtitles"
            srcLang={track.languageCode}
            label={track.label}
            src={track.src}
          />
        ))}
      </video>
      <PlayerChrome
        adapter={adapter}
        shellRef={shellRef}
        title={title}
        chapters={chapters}
        heatmap={heatmap}
        videoId={videoId}
        sponsorSegments={sponsorSegments}
        sponsorBlockPrefs={sponsorBlockPrefs}
        quality={qualityModel}
        audio={audioModel}
        captions={captionModel}
        settingsOpen={settingsOpen}
        onSettingsOpenChange={onSettingsOpenChange}
        cinemaMode={cinemaMode}
        onExitCinema={onExitCinema}
        onToggleCinema={onToggleCinema}
        scrubPreview={scrubPreview ?? null}
        nextUp={nextUp}
        queue={queue}
        autoplayNext={autoplayNext}
        onToggleAutoplayNext={onToggleAutoplayNext}
        onPlayNext={onPlayNext}
        miniMode={miniMode}
        shortsMode={shortsMode}
        miniStartPaused={miniStartPaused}
        castsItself={hlsAudio.native && !dashSrc}
        castSrc={src}
      />
    </div>
  );
}
