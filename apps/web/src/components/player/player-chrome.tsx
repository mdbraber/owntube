"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ComponentProps,
  type MouseEvent as ReactMouseEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  CastAudioNotice,
  CastingScreen,
  SentToTvScreen,
  TvButton,
  TvMenuItems,
  useHasTvTargets,
} from "@/components/player/player-cast";
import {
  formatClock,
  LIVE_EDGE_SECONDS,
} from "@/components/player/player-constants";
import { useActiveViewerIsAuthed } from "@/components/player/player-context";
import {
  ProgressBar,
  SettingsMenu,
  ShortsProgressBar,
  ShortsTopControls,
  VolumeSlider,
} from "@/components/player/player-controls";
import {
  useFullscreenShell,
  useIdleVisible,
} from "@/components/player/player-fullscreen";
import {
  BigPlayOverlayIcon,
  CaptionsIcon,
  CinemaIcon,
  FsEnterIcon,
  FsExitIcon,
  GearIcon,
  MuteIcon,
  NextIcon,
  PauseIcon,
  PipIcon,
  PlayIcon,
  PreviousIcon,
  VolHighIcon,
  VolLowIcon,
} from "@/components/player/player-icons";
import { usePlayerKeyboardShortcuts } from "@/components/player/player-keyboard";
import {
  PlayPauseBezel,
  SeekIndicator,
  TouchTransport,
  useCoarsePointer,
  useSeekIndicator,
} from "@/components/player/player-overlay";
import { StatsForNerdsOverlay } from "@/components/player/player-stats";
import type {
  ChromeProps,
  PlayerAdapter,
} from "@/components/player/player-types";
import { UnmutePrompt } from "@/components/player/player-unmute-prompt";
import { ScrubPreviewStage } from "@/components/player/scrub-preview";
import {
  playPreviousFromQueue,
  readQueueHistory,
  useQueueHistoryLength,
} from "@/components/player/watch-queue";
import { Sheet } from "@/components/ui/sheet";
import { useVideoActions } from "@/components/videos/use-video-actions";
import { VideoActionGlyph } from "@/components/videos/video-action-registry";
import { useWatchProgress } from "@/components/videos/video-membership-context";
import { castSourceUrl, useCastHandoff } from "@/hooks/use-cast-handoff";
import { useSponsorBlockAutoSkip } from "@/hooks/use-sponsorblock-auto-skip";
import { cn } from "@/lib/utils";
import { chapterIndexAt } from "@/lib/video-chapters";
import { previousAction } from "@/lib/watch-queue-nav";
import { watchHref } from "@/lib/yt-routes";

export function PlayerChrome({
  adapter: localAdapter,
  shellRef,
  title,
  chapters,
  heatmap,
  videoId,
  sponsorSegments,
  sponsorBlockPrefs,
  quality,
  audio,
  captions,
  settingsOpen,
  onSettingsOpenChange,
  cinemaMode,
  onExitCinema,
  onToggleCinema,
  scrubPreview,
  centerHint,
  nextUp,
  queue = [],
  autoplayNext,
  onToggleAutoplayNext,
  onPlayNext,
  miniMode = false,
  shortsMode = false,
  miniStartPaused = false,
  isLive = false,
  castsItself = false,
  castSrc,
}: ChromeProps) {
  // OwnTube TV apps are listed for a signed-in viewer on the full player only.
  const tvsEnabled = useActiveViewerIsAuthed() && !shortsMode && !miniMode;
  // The OwnTube TV this video was just sent to, while it stays paused here.
  const [sentToTv, setSentToTv] = useState<string | null>(null);
  // VOD that plays through Media Source (hls.js, dash.js) casts through a
  // hidden element with a URL a TV can play; while it is connected, every
  // control below drives that element (see use-cast-handoff). An element that
  // casts itself (live, native HLS on iPhone and iPad) needs none.
  const { adapter, castVideoProps } = useCastHandoff(
    localAdapter,
    // Not for the Shorts feed or mini player either (many at once, and nobody
    // casts a preview).
    isLive || castsItself || shortsMode || miniMode || !castSrc
      ? null
      : castSourceUrl(castSrc),
  );
  // Playing here again, or another video: the TV no longer has it "from here".
  useEffect(() => {
    if (!adapter.paused) setSentToTv(null);
  }, [adapter.paused]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: reset per video.
  useEffect(() => {
    setSentToTv(null);
  }, [videoId]);
  const [hydrated, setHydrated] = useState(false);
  const { active: fsActive, toggle: toggleFs } = useFullscreenShell(shellRef);
  const { visible, ping, hide } = useIdleVisible(adapter.paused, settingsOpen);
  // A mouse pointer over the player keeps the controls up (a click there
  // plays and pauses, so hovering is how the controls are reached). Not in
  // fullscreen, where the pointer is always over it: there they fade after a
  // moment without movement, as on touch.
  const [mouseOver, setMouseOver] = useState(false);
  const coarse = useCoarsePointer();
  /**
   * Touch (phones, tablets) gets the app's layout, as YouTube's apps: few
   * buttons on the video (Play on TV, captions, More at the top right; full
   * screen at the bottom), the rest in More. A mouse gets the desktop row.
   */
  const touch = coarse;
  const { seekIndicator, showSeek, clearSeek } = useSeekIndicator();
  // A held seek key scrubs this position (the progress bar and clock show
  // it); the video jumps there once, on release.
  const [keyScrub, setKeyScrub] = useState<number | null>(null);
  // Which way the held key scrubs and from where: the seek marker shows the
  // arrows and how far the scrub has gone while the key is down.
  const [keyHold, setKeyHold] = useState<{ dir: -1 | 1; from: number } | null>(
    null,
  );
  // Where the release sent the video: the bar and clock stay there until the
  // player reports a time near it (the seek takes a moment to land), instead
  // of jumping back to where the scrub started.
  const [seekLanding, setSeekLanding] = useState<number | null>(null);
  const keyHoldRef = useRef<{
    dir: -1 | 1;
    pos: number;
    start: number;
    last: number;
    pinged: number;
    raf: number;
  } | null>(null);
  useEffect(
    () => () => {
      if (keyHoldRef.current) cancelAnimationFrame(keyHoldRef.current.raf);
    },
    [],
  );
  // Let go of the landing spot once the player is there, or after a few
  // seconds if it never gets close (a seek it couldn't make).
  useEffect(() => {
    if (seekLanding == null) return;
    if (Math.abs(adapter.currentTime - seekLanding) < 1.5) {
      setSeekLanding(null);
      return;
    }
    const t = window.setTimeout(() => setSeekLanding(null), 3000);
    return () => window.clearTimeout(t);
  }, [seekLanding, adapter.currentTime]);
  // Last touch tap on a side of the video, for double-tap seeking.
  const lastTapRef = useRef<{ at: number; side: "back" | "forward" } | null>(
    null,
  );
  const [scrub, setScrub] = useState<number | null>(null);
  const [showVolPanel, setShowVolPanel] = useState(false);
  const [queueOpen, setQueueOpen] = useState(false);
  // Previous / Next over the queue (see lib/watch-queue-nav). Previous shows
  // whenever Next does or there is a video to go back to; near the start it
  // goes back, later it restarts this video.
  const router = useRouter();
  const queueHistoryLength = useQueueHistoryLength();
  const showPrevNext =
    !miniMode && !shortsMode && !isLive && (!!nextUp || queueHistoryLength > 0);
  const playPrevious = () => {
    if (previousAction(adapter.currentTime, readQueueHistory()) === "back") {
      playPreviousFromQueue({ href: watchHref(videoId), title }, router.push);
      return;
    }
    adapter.seek(0);
  };
  const previousLabel =
    queueHistoryLength > 0 ? "Previous (Shift+P)" : "Back to start";
  const nextLabel = nextUp ? `Next: ${nextUp.title} (Shift+N)` : "Next";
  // The queue button opens the queue in the page (sidebar) when there is one
  // to show; in fullscreen the page is hidden, so it opens the pop-up list.
  const toggleQueue = () => {
    if (!fsActive && document.getElementById("watch-queue-panel")) {
      window.dispatchEvent(new CustomEvent("ot:show-queue-panel"));
      return;
    }
    setQueueOpen((v) => !v);
  };
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [autoCenterHint, setAutoCenterHint] = useState<{
    kind: "play" | "pause";
    tick: number;
  } | null>(null);
  const prevPausedRef = useRef<boolean | null>(null);
  const miniAutoplayTriedRef = useRef(false);
  const miniShouldAutoplay = miniMode && !miniStartPaused;

  useSponsorBlockAutoSkip({
    adapter,
    segments: sponsorSegments,
    prefs: sponsorBlockPrefs,
    isScrubbing: scrub !== null,
    videoId,
  });

  useEffect(() => {
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!miniShouldAutoplay || shortsMode) return;
    if (miniAutoplayTriedRef.current) return;
    if (!adapter.canPlay || !adapter.paused) return;
    miniAutoplayTriedRef.current = true;
    const id = window.setTimeout(() => {
      if (adapter.paused) adapter.play();
    }, 0);
    return () => window.clearTimeout(id);
  }, [
    adapter.canPlay,
    adapter.paused,
    adapter.play,
    miniShouldAutoplay,
    shortsMode,
  ]);

  useEffect(() => {
    const prev = prevPausedRef.current;
    prevPausedRef.current = adapter.paused;
    if (prev == null || prev === adapter.paused) return;
    const next = {
      kind: adapter.paused ? ("pause" as const) : ("play" as const),
      tick: Date.now(),
    };
    setAutoCenterHint(next);
    const t = window.setTimeout(() => setAutoCenterHint(null), 1000);
    return () => window.clearTimeout(t);
  }, [adapter.paused]);

  const {
    hold2xUi,
    suppressNextClickRef,
    onSurfacePointerDown,
    onSurfacePointerUp,
    onSurfacePointerLeave,
  } = usePlayerKeyboardShortcuts({
    adapter,
    shellRef,
    fsActive,
    settingsOpen,
    cinemaMode,
    ping,
    toggleFs,
    onExitCinema,
    onToggleCinema,
    onSettingsOpenChange,
    onSeekKey: (delta) => seekBy(delta, "key"),
    onSeekHold: startSeekHold,
    onSeekHoldEnd: endSeekHold,
    globalShortcuts: !miniMode && !shortsMode,
    onPrevious: showPrevNext ? playPrevious : undefined,
    onNext: showPrevNext && nextUp ? onPlayNext : undefined,
  });

  useEffect(() => {
    const el = shellRef.current;
    if (!el) return;
    const onMove = () => ping();
    const onLeave = () => {
      if (!adapter.paused && !settingsOpen) hide();
    };
    const onPointerEnter = (e: PointerEvent) => {
      if (e.pointerType === "mouse") setMouseOver(true);
    };
    const onPointerLeave = (e: PointerEvent) => {
      if (e.pointerType === "mouse") setMouseOver(false);
    };
    el.addEventListener("mousemove", onMove);
    el.addEventListener("mouseleave", onLeave);
    el.addEventListener("touchstart", onMove, { passive: true });
    el.addEventListener("pointerenter", onPointerEnter);
    el.addEventListener("pointerleave", onPointerLeave);
    return () => {
      el.removeEventListener("mousemove", onMove);
      el.removeEventListener("mouseleave", onLeave);
      el.removeEventListener("touchstart", onMove);
      el.removeEventListener("pointerenter", onPointerEnter);
      el.removeEventListener("pointerleave", onPointerLeave);
    };
  }, [shellRef, ping, hide, adapter.paused, settingsOpen]);

  useEffect(() => {
    if (fsActive && cinemaMode) onExitCinema();
  }, [fsActive, cinemaMode, onExitCinema]);

  // Pointer type of the press that produced the next surface click.
  const surfacePointerTypeRef = useRef<string>("mouse");
  const onSurfaceClick = (e: ReactMouseEvent) => {
    if (suppressNextClickRef.current) {
      suppressNextClickRef.current = false;
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    if ((e.target as HTMLElement).closest("[data-controls]")) return;
    if (settingsOpen) {
      onSettingsOpenChange(false);
      return;
    }
    // Touch, as on YouTube: a tap shows or hides the controls (play/pause is
    // the center button); a double tap on a side jumps 10 s that way, and
    // further taps there while the marker shows keep adding 10 s.
    if (surfacePointerTypeRef.current === "touch" && !shortsMode) {
      const rect = shellRef.current?.getBoundingClientRect();
      const x = rect ? (e.clientX - rect.left) / rect.width : 0.5;
      const side = x < 0.4 ? "back" : x > 0.6 ? "forward" : null;
      const now = Date.now();
      const last = lastTapRef.current;
      lastTapRef.current = side ? { at: now, side } : null;
      const continuing =
        side &&
        ((last && last.side === side && now - last.at < 300) ||
          (seekIndicator?.source === "tap" && seekIndicator.dir === side));
      if (side && continuing) {
        seekBy(side === "back" ? -10 : 10, "tap");
        hide();
        return;
      }
      if (visible && !adapter.paused) hide();
      else ping();
      return;
    }
    adapter.togglePaused();
  };

  const level = adapter.muted ? 0 : adapter.volume;
  const levelUi = hydrated ? level : 1;
  const seekPos = scrub ?? keyScrub ?? seekLanding ?? adapter.currentTime;
  const duration = adapter.duration;
  // Watched video → green scrubber (matches the completed bar on cards). Use
  // the stored completion, plus a live near-end fallback so finishing this
  // session flips it green immediately, before the history map refreshes.
  const storedProgress = useWatchProgress(videoId);
  const watchedCompleted =
    (storedProgress?.completed ?? false) ||
    (duration > 0 && adapter.currentTime / duration >= 0.98);
  // Fullscreen top-right quick actions (mark watched / save / queue). State is
  // videoId-keyed from the shared membership context, so no channelId needed.
  const videoActions = useVideoActions({
    videoId,
    title,
    surface: "related",
  });
  /**
   * Holding ← → (J L) scrubs like YouTube: the bar moves, faster the longer
   * the key is held (10 s of video per second at first, up to 120, or a
   * fifteenth of the video per second on long ones), without seeking the
   * video on the way; the release seeks once.
   */
  function startSeekHold(dir: -1 | 1) {
    if (keyHoldRef.current) return;
    clearSeek();
    const start = performance.now();
    const hold = {
      dir,
      pos:
        shellRef.current?.querySelector("video")?.currentTime ??
        adapter.currentTime,
      start,
      last: start,
      pinged: 0,
      raf: 0,
    };
    keyHoldRef.current = hold;
    setKeyHold({ dir, from: hold.pos });
    const frame = (now: number) => {
      if (keyHoldRef.current !== hold) return;
      const dt = (now - hold.last) / 1000;
      hold.last = now;
      const held = (now - hold.start) / 1000;
      const d = adapter.duration;
      const finite = Number.isFinite(d) && d > 0;
      const maxSpeed = finite ? Math.max(120, d / 15) : 120;
      const speed = Math.min(maxSpeed, 10 + 25 * held);
      hold.pos = Math.max(0, hold.pos + hold.dir * speed * dt);
      if (finite) hold.pos = Math.min(hold.pos, d);
      setKeyScrub(hold.pos);
      if (now - hold.pinged > 1000) {
        hold.pinged = now;
        ping();
      }
      hold.raf = requestAnimationFrame(frame);
    };
    hold.raf = requestAnimationFrame(frame);
  }

  function endSeekHold() {
    const hold = keyHoldRef.current;
    if (!hold) return;
    cancelAnimationFrame(hold.raf);
    keyHoldRef.current = null;
    adapter.seek(hold.pos);
    setSeekLanding(hold.pos);
    setKeyScrub(null);
    setKeyHold(null);
    ping();
  }

  /** Jump `delta` seconds and show the seek marker on that side. */
  function seekBy(delta: number, source: "key" | "tap") {
    const d = adapter.duration;
    // From the element's own time: it changes the moment a seek is set,
    // while adapter.currentTime waits for the next timeupdate — quick
    // repeated taps/presses would otherwise all start from the same spot.
    const now =
      shellRef.current?.querySelector("video")?.currentTime ??
      adapter.currentTime;
    const target = now + delta;
    adapter.seek(
      Number.isFinite(d) && d > 0
        ? Math.min(Math.max(0, target), d)
        : Math.max(0, target),
    );
    showSeek(delta < 0 ? "back" : "forward", Math.abs(delta), source);
    if (source === "key") ping();
  }
  const liveClockOnly = isLive && (!Number.isFinite(duration) || duration <= 0);
  const liveWithDvr =
    isLive && Number.isFinite(duration) && duration > LIVE_EDGE_SECONDS;
  const behindLiveEdge = liveWithDvr && seekPos < duration - LIVE_EDGE_SECONDS;
  const chromeShown =
    (shortsMode || visible || (mouseOver && !fsActive)) && !hold2xUi;
  const captionText = captions.kind === "tracks" ? captions.activeText : null;
  const currentChapterTitle =
    chapters.length > 1
      ? (chapters[chapterIndexAt(chapters, seekPos)]?.title ?? null)
      : null;

  return (
    <>
      {/* Click / dblclick surface (above outlet, below controls) */}
      <button
        type="button"
        data-tap-surface
        aria-label={adapter.paused ? "Play" : "Pause"}
        onClick={onSurfaceClick}
        onPointerDown={(e) => {
          surfacePointerTypeRef.current = e.pointerType;
          onSurfacePointerDown(e);
        }}
        onPointerUp={onSurfacePointerUp}
        onPointerCancel={onSurfacePointerUp}
        onPointerLeave={onSurfacePointerLeave}
        onDoubleClick={
          shortsMode
            ? undefined
            : () => {
                // A touch double tap seeks (see onSurfaceClick), not fullscreen.
                if (surfacePointerTypeRef.current !== "touch") void toggleFs();
              }
        }
        className="absolute inset-0 z-10 cursor-pointer bg-transparent"
      />

      <CaptionOverlay text={captionText} raised={chromeShown} />

      {/* Stands in for WebKit's "playing in picture in picture" placeholder,
          which fades out with the inline <video> while it's in native PiP
          (see player-captions.ts). Shown by CSS off `data-native-pip`. */}
      <div className="ot-pip-placeholder" aria-hidden>
        <PipIcon className="h-10 w-10" />
        <span>Playing in Picture in Picture</span>
      </div>

      <CastingScreen adapter={adapter} />
      {sentToTv && adapter.paused && !adapter.castActive ? (
        <SentToTvScreen
          tvName={sentToTv}
          onPlayHere={() => {
            setSentToTv(null);
            adapter.play();
          }}
        />
      ) : null}
      <CastAudioNotice adapter={adapter} />
      {!miniMode && !shortsMode ? <UnmutePrompt adapter={adapter} /> : null}
      {/* After hydration: its URL is on the browser's own origin. */}
      {hydrated && castVideoProps ? <video {...castVideoProps} /> : null}

      {/* On-video scrub preview: while actively dragging the scrubber, the frame
          fills the whole video area (YouTube-style) with the target time floated
          above the scrubber. The small timeline preview shows at the same time. */}
      {scrub != null && scrubPreview && !miniMode && !shortsMode ? (
        <div className="pointer-events-none absolute inset-0 z-40 overflow-hidden">
          <ScrubPreviewStage time={scrub} scrubPreview={scrubPreview} />
          <span className="absolute bottom-16 left-1/2 -translate-x-1/2 rounded bg-black/75 px-2.5 py-1 font-mono text-sm tabular-nums text-white shadow-lg sm:bottom-20">
            {formatClock(scrub)}
          </span>
        </div>
      ) : null}

      {/* Buffering spinner. Not in shorts: the slide's thumbnail backdrop shows
          through the (transparent) player while it buffers, so a swipe reads as
          a still frame that starts playing — instant-feeling — rather than a
          loading spinner. */}
      {!miniMode && !shortsMode && adapter.waiting && !adapter.paused ? (
        <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
          {/* biome-ignore lint/a11y/useSemanticElements: visual spinner */}
          <div
            className="h-12 w-12 animate-spin rounded-full border-2 border-white/30 border-t-white"
            role="status"
            aria-label="Loading"
          />
        </div>
      ) : null}

      {/* Shorts: an invisible center play button. Nothing is
          ever VISIBLE here (taps drive play/pause, button chrome just gets in
          the way of a feed) but the play button element stays mounted as an
          invisible tap target: a native click is reliable on iOS where the
          surface's synthetic click is not — so a center tap always toggles.
          Buffering is covered by the spinner. */}
      {shortsMode && !hold2xUi && !(adapter.waiting && !adapter.paused) ? (
        // [container-type:size] makes cqmin below resolve against THIS box (the
        // whole player), so every button scales with the video — small inline,
        // large in fullscreen — clamped to sane min/max. Icons are a fraction of
        // their button, so they scale with it.
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center gap-[clamp(0.5rem,5cqmin,3.5rem)] [container-type:size]">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              adapter.togglePaused();
              ping();
            }}
            aria-label={adapter.paused ? "Play" : "Pause"}
            className={cn(
              "pointer-events-auto flex h-[clamp(4rem,20cqmin,10rem)] w-[clamp(4rem,20cqmin,10rem)] items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-sm transition active:scale-95",
              "opacity-0",
            )}
          >
            {adapter.paused ? (
              <BigPlayOverlayIcon className="h-[55%] w-[55%]" />
            ) : (
              <PauseIcon className="h-1/2 w-1/2" />
            )}
          </button>
        </div>
      ) : null}

      {/* Touch: play/pause over a dimmed video while the controls show;
          seeking is a double tap on either side. Desktop has no center
          button: a click toggles (with the bezel below) and ← → / J L seek. */}
      {coarse && !miniMode && !shortsMode && !hold2xUi ? (
        <TouchTransport
          shown={
            (adapter.paused || chromeShown) &&
            !(adapter.waiting && !adapter.paused) &&
            !seekIndicator
          }
          paused={adapter.paused}
          onTogglePaused={() => {
            adapter.togglePaused();
            ping();
          }}
          onPrevious={
            showPrevNext
              ? () => {
                  playPrevious();
                  ping();
                }
              : undefined
          }
          onNext={nextUp && showPrevNext ? onPlayNext : undefined}
        />
      ) : null}

      {!miniMode && !shortsMode ? (
        <SeekIndicator
          state={
            keyHold && keyScrub != null
              ? {
                  dir: keyHold.dir < 0 ? "back" : "forward",
                  seconds: Math.round(Math.abs(keyScrub - keyHold.from)),
                  source: "key",
                  tick: 0,
                }
              : seekIndicator
          }
        />
      ) : null}

      {/* Desktop: after play/pause, the icon pops in the center and fades. */}
      {!coarse && !hold2xUi && !shortsMode && !miniMode ? (
        <PlayPauseBezel hint={centerHint ?? autoCenterHint} />
      ) : null}

      {miniMode || shortsMode ? null : (
        <StatsForNerdsOverlay shellRef={shellRef} videoId={videoId} />
      )}

      {hold2xUi ? (
        <div
          className="pointer-events-none absolute left-1/2 top-3 z-40 -translate-x-1/2 rounded-md bg-black/45 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums tracking-tight text-white/90 shadow-sm ring-1 ring-white/10"
          aria-live="polite"
        >
          ×2
        </div>
      ) : null}

      {/* Top chrome. No quality badge on shorts: the feed is adaptive (hls.js
          picks the rung) so there's nothing meaningful to pin, and it just
          cluttered the corner. */}
      {shortsMode ? (
        <ShortsTopControls
          adapter={adapter}
          levelUi={levelUi}
          chromeShown={chromeShown}
          showVolPanel={showVolPanel}
          onShowVolPanelChange={setShowVolPanel}
        />
      ) : (
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 z-30 px-4 transition-opacity duration-200",
            // In fullscreen add the top safe-area inset so the title/actions row
            // clears the device status icons (e.g. iPad clock/battery); the
            // gradient grows to match. Non-fullscreen keeps the compact pt-2.
            fsActive ? "pt-[calc(env(safe-area-inset-top)+0.5rem)]" : "pt-2",
            chromeShown ? "opacity-100" : "opacity-0",
          )}
          style={{
            background:
              "linear-gradient(to bottom, rgba(0,0,0,0.55), rgba(0,0,0,0))",
            height: fsActive ? "calc(5rem + env(safe-area-inset-top))" : "5rem",
          }}
        >
          <div className="flex items-start justify-between gap-3">
            {touch && !miniMode && !fsActive ? (
              // Minimize, as YouTube's app: back to where you came from, the
              // video playing on in the mini player there.
              <button
                type="button"
                data-controls
                onClick={() => {
                  if (window.history.length > 1) router.back();
                  else router.push("/");
                }}
                className={cn(
                  "-ml-2 -mt-1.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white transition hover:bg-white/15",
                  chromeShown ? "pointer-events-auto" : "pointer-events-none",
                )}
                aria-label="Minimize player"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="h-6 w-6"
                  aria-hidden="true"
                >
                  <path d="M16.59 8.59L12 13.17 7.41 8.59 6 10l6 6 6-6z" />
                </svg>
              </button>
            ) : null}
            {!miniMode ? (
              <p className="line-clamp-1 min-w-0 flex-1 text-sm font-medium text-white drop-shadow">
                {title}
              </p>
            ) : (
              <span className="flex-1" />
            )}
            {touch && !miniMode ? (
              <div
                data-controls
                className={cn(
                  "flex shrink-0 items-center gap-1 text-white",
                  chromeShown ? "pointer-events-auto" : "pointer-events-none",
                )}
              >
                {nextUp ? (
                  <AutoplaySwitch
                    on={autoplayNext}
                    onToggle={onToggleAutoplayNext}
                  />
                ) : null}
                {hydrated ? (
                  <TvButton
                    adapter={adapter}
                    videoId={videoId}
                    isAuthed={tvsEnabled}
                    onSentToTv={setSentToTv}
                    menuBelow
                  />
                ) : null}
                {captions.kind === "tracks" ? (
                  <button
                    type="button"
                    onClick={() =>
                      captions.setActive(
                        captions.activeIndex === null ? 0 : null,
                      )
                    }
                    className="relative flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15"
                    aria-label="Subtitles / captions"
                    aria-pressed={captions.activeIndex !== null}
                  >
                    <CaptionsIcon className="h-6 w-6" />
                    {/* On: YouTube's line under CC. */}
                    {captions.activeIndex !== null ? (
                      <span className="absolute bottom-1.5 h-0.5 w-4 rounded-full bg-[hsl(var(--primary))]" />
                    ) : null}
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15"
                  aria-label="More controls"
                  aria-haspopup="dialog"
                  aria-expanded={mobileMenuOpen}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-6 w-6"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="5" r="2" />
                    <circle cx="12" cy="12" r="2" />
                    <circle cx="12" cy="19" r="2" />
                  </svg>
                </button>
              </div>
            ) : null}
            {/* Fullscreen only: quick actions top-right (icons only). */}
            {fsActive && !miniMode && !touch ? (
              <div
                data-controls
                className="pointer-events-auto flex shrink-0 items-center gap-1"
              >
                {(
                  [
                    {
                      id: "watched",
                      active: videoActions.isActive("watched"),
                      onClick: () => void videoActions.markWatched(),
                      label: videoActions.isActive("watched")
                        ? "Mark unwatched"
                        : "Mark watched",
                    },
                    {
                      id: "save",
                      active: videoActions.isActive("save"),
                      onClick: () => videoActions.toggleSave(),
                      label: videoActions.isActive("save") ? "Unsave" : "Save",
                    },
                    {
                      id: "queue",
                      active: videoActions.isActive("queue"),
                      onClick: () => videoActions.toggleQueue(),
                      label: videoActions.isActive("queue")
                        ? "Remove from queue"
                        : "Add to queue",
                    },
                  ] as const
                ).map((a) => (
                  <button
                    key={a.id}
                    type="button"
                    onClick={a.onClick}
                    aria-label={a.label}
                    title={a.label}
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full text-white transition hover:bg-black/60",
                      a.active ? "bg-black/60" : "bg-black/40",
                    )}
                  >
                    <VideoActionGlyph
                      id={a.id}
                      active={a.active}
                      className="h-5 w-5"
                    />
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      )}

      {/* Bottom chrome */}
      {shortsMode ? (
        <div
          data-controls
          className={cn(
            "absolute inset-x-0 bottom-0 z-30 transition-opacity duration-200",
            chromeShown ? "opacity-100" : "opacity-0 pointer-events-none",
          )}
        >
          <ShortsProgressBar
            current={seekPos}
            duration={adapter.duration}
            buffered={adapter.bufferedEnd}
            interactive={chromeShown}
            onScrub={(t) => {
              setScrub(t);
              adapter.seekPreview(t);
            }}
            onScrubEnd={(t) => {
              setScrub(null);
              adapter.seek(t);
            }}
          />
        </div>
      ) : miniMode ? null : (
        // Never a tap target itself: its gradient padding (pt-12) reaches up
        // over the center play/skip buttons on a small phone player and
        // swallowed their taps. Only the scrubber and the control row
        // capture, and only while the chrome is shown.
        <div
          data-controls
          className={cn(
            "pointer-events-none absolute inset-x-0 bottom-0 z-30 transition-opacity duration-200",
            chromeShown ? "opacity-100" : "opacity-0",
          )}
          style={{
            background:
              "linear-gradient(to top, rgba(0,0,0,0.78), rgba(0,0,0,0))",
          }}
        >
          <div
            className={cn(
              "px-3 pt-12 sm:px-4",
              // In fullscreen lift the scrubber above the home indicator /
              // rounded corners; inline keeps the compact pb-2.
              fsActive
                ? "pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
                : "pb-2",
            )}
          >
            <ProgressBar
              current={seekPos}
              duration={adapter.duration}
              buffered={adapter.bufferedEnd}
              chapters={chapters}
              heatmap={isLive ? undefined : heatmap}
              sponsorSegments={sponsorSegments}
              scrubPreview={scrubPreview ?? null}
              completed={watchedCompleted}
              interactive={chromeShown}
              onScrub={(t) => {
                setScrub(t);
                adapter.seekPreview(t);
              }}
              onScrubEnd={(t) => {
                setScrub(null);
                adapter.seek(t);
              }}
            />
            {/* Kept clear of the scrubber's 40px touch strip on every size: phones
                used to pull this row up 18px into it, so button taps landed
                on the scrubber. */}
            <div
              className={cn(
                "mt-1 flex items-center gap-1.5 text-white sm:gap-2",
                chromeShown ? "pointer-events-auto" : "pointer-events-none",
              )}
            >
              {/* Phones use the big center play/pause overlay instead. */}
              <button
                type="button"
                onClick={() => adapter.togglePaused()}
                className="hidden h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15 sm:flex"
                aria-label={adapter.paused ? "Play" : "Pause"}
              >
                {adapter.paused ? (
                  <PlayIcon className="h-6 w-6 pl-0.5" />
                ) : (
                  <PauseIcon className="h-6 w-6" />
                )}
              </button>

              {showPrevNext ? (
                <>
                  <button
                    type="button"
                    onClick={playPrevious}
                    className="hidden h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15 sm:flex"
                    aria-label={previousLabel}
                    title={previousLabel}
                  >
                    <PreviousIcon className="h-6 w-6" />
                  </button>
                  <button
                    type="button"
                    onClick={onPlayNext}
                    disabled={!nextUp}
                    className="hidden h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15 disabled:opacity-40 disabled:hover:bg-transparent sm:flex"
                    aria-label={nextLabel}
                    title={nextLabel}
                  >
                    <NextIcon className="h-6 w-6" />
                  </button>
                </>
              ) : null}

              {!touch ? (
                <fieldset
                  className="flex items-center border-0 p-0"
                  onMouseEnter={() => setShowVolPanel(true)}
                  onMouseLeave={() => setShowVolPanel(false)}
                  onFocus={() => setShowVolPanel(true)}
                  onBlur={() => setShowVolPanel(false)}
                >
                  <legend className="sr-only">Volume</legend>
                  <button
                    type="button"
                    onClick={() => adapter.toggleMuted()}
                    className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15"
                    aria-label={adapter.muted ? "Unmute" : "Mute"}
                  >
                    {levelUi < 0.01 ? (
                      <MuteIcon className="h-6 w-6" />
                    ) : levelUi < 0.5 ? (
                      <VolLowIcon className="h-6 w-6" />
                    ) : (
                      <VolHighIcon className="h-6 w-6" />
                    )}
                  </button>
                  <div
                    className={cn(
                      "ml-0.5 overflow-hidden transition-[width,opacity] duration-200 ease-out",
                      showVolPanel
                        ? "w-[6.75rem] opacity-100"
                        : "w-0 opacity-0",
                    )}
                  >
                    <VolumeSlider
                      value={levelUi}
                      onChange={(v) => adapter.setVolume(v)}
                    />
                  </div>
                </fieldset>
              ) : null}

              <span className="ml-1 flex min-w-0 items-center gap-2 text-xs text-white/90">
                <span className="flex items-center gap-1.5 font-mono tabular-nums">
                  {liveClockOnly ? (
                    <>
                      <span>{formatClock(seekPos)}</span>
                      <span className="rounded bg-[hsl(var(--primary))] px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">
                        LIVE
                      </span>
                    </>
                  ) : (
                    <>
                      <span>
                        {formatClock(seekPos)} / {formatClock(duration)}
                      </span>
                      {isLive ? (
                        <span className="rounded bg-[hsl(var(--primary))] px-1.5 py-px text-[10px] font-semibold uppercase tracking-wide text-white">
                          LIVE
                        </span>
                      ) : null}
                    </>
                  )}
                </span>
                {currentChapterTitle ? (
                  <>
                    <span aria-hidden className="text-white/40">
                      ·
                    </span>
                    <span
                      className="line-clamp-1 max-w-[14rem] truncate text-white/90 sm:max-w-[22rem]"
                      title={currentChapterTitle}
                    >
                      {currentChapterTitle}
                    </span>
                  </>
                ) : null}
              </span>

              {behindLiveEdge ? (
                <button
                  type="button"
                  onClick={() => adapter.seek(duration)}
                  className="rounded-md bg-[hsl(var(--primary))] px-2 py-1 text-[11px] font-semibold uppercase tracking-wide text-white transition hover:opacity-90"
                >
                  Go to live
                </button>
              ) : null}

              <span className="ml-auto" />

              {/* Desktop, as YouTube's: Autoplay and the queue, then captions,
                  settings, Play on TV, Picture in Picture, cinema and full
                  screen. Touch: only full screen here; Play on TV, captions
                  and More sit in the top bar. */}
              {nextUp && !touch && !miniMode && !shortsMode ? (
                <button
                  type="button"
                  onClick={onToggleAutoplayNext}
                  className={cn(
                    "hidden rounded-md px-2 py-1 text-[11px] font-medium tracking-wide transition sm:inline-block",
                    autoplayNext
                      ? "ot-brand-gradient text-white"
                      : "bg-white/10 text-white/90 hover:bg-white/15",
                  )}
                  aria-pressed={autoplayNext}
                  title="Autoplay next"
                >
                  Autoplay
                </button>
              ) : null}

              {queue.length > 0 && !touch && !miniMode && !shortsMode ? (
                <div className="relative hidden sm:block">
                  <button
                    type="button"
                    onClick={toggleQueue}
                    className={cn(
                      "rounded-md px-2 py-1 text-[11px] font-medium tracking-wide transition",
                      queueOpen
                        ? "bg-white/20 text-white"
                        : "bg-white/10 text-white/90 hover:bg-white/15",
                    )}
                    aria-expanded={queueOpen}
                  >
                    Queue ({queue.length})
                  </button>
                  {queueOpen ? (
                    <div className="absolute bottom-11 right-0 z-50 w-72 max-w-[80vw] rounded-lg border border-white/10 bg-zinc-950/95 p-2 shadow-xl backdrop-blur">
                      <p className="px-2 pb-1 text-[11px] uppercase tracking-wide text-zinc-400">
                        Up next
                      </p>
                      <ul className="max-h-64 overflow-auto">
                        {queue.map((item, idx) => (
                          <li key={`${item.href}-${idx}`}>
                            <Link
                              href={item.href}
                              className="line-clamp-2 block rounded-md px-2 py-1.5 text-xs text-zinc-100 hover:bg-white/10"
                              onClick={() => setQueueOpen(false)}
                            >
                              {idx + 1}. {item.title}
                            </Link>
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : null}
                </div>
              ) : null}

              {!touch &&
              !miniMode &&
              !shortsMode &&
              captions.kind === "tracks" ? (
                <button
                  type="button"
                  onClick={() =>
                    captions.setActive(captions.activeIndex === null ? 0 : null)
                  }
                  className={cn(
                    "hidden h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15 sm:flex",
                    captions.activeIndex !== null
                      ? "bg-white/15 text-white"
                      : "",
                  )}
                  aria-label="Subtitles / captions"
                  aria-pressed={captions.activeIndex !== null}
                  title="Subtitles"
                >
                  <CaptionsIcon className="h-6 w-6" />
                </button>
              ) : null}

              {/* Settings beside captions (as on YouTube). */}
              {!touch && !miniMode && !shortsMode ? (
                <div className="relative hidden sm:block">
                  <button
                    type="button"
                    onClick={() => onSettingsOpenChange(!settingsOpen)}
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15",
                      settingsOpen ? "bg-white/15" : "",
                    )}
                    aria-label="Settings"
                    aria-expanded={settingsOpen}
                  >
                    <GearIcon className="h-6 w-6" />
                  </button>
                </div>
              ) : null}
              {hydrated && !touch ? (
                <TvButton
                  adapter={adapter}
                  videoId={videoId}
                  isAuthed={tvsEnabled}
                  onSentToTv={setSentToTv}
                />
              ) : null}

              {hydrated && !touch && adapter.canPictureInPicture ? (
                <button
                  type="button"
                  onClick={() => adapter.togglePictureInPicture()}
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15",
                    adapter.pictureInPicture ? "bg-white/15" : "",
                  )}
                  aria-label={
                    adapter.pictureInPicture
                      ? "Exit picture in picture"
                      : "Enter picture in picture"
                  }
                >
                  <PipIcon className="h-6 w-6" />
                </button>
              ) : null}

              {/* Cinema mode is meaningless in fullscreen (the player already
                  fills the screen), so hide the toggle while fullscreen. */}
              {!touch && !miniMode && !shortsMode && !fsActive ? (
                <button
                  type="button"
                  onClick={() => onToggleCinema()}
                  className={cn(
                    "hidden h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15 sm:flex",
                    cinemaMode ? "bg-white/15 text-white" : "",
                  )}
                  aria-label={
                    cinemaMode ? "Exit cinema mode" : "Enter cinema mode"
                  }
                  aria-pressed={cinemaMode}
                  title="Cinema (C)"
                >
                  <CinemaIcon className="h-6 w-6" />
                </button>
              ) : null}

              {!touch && !miniMode && !shortsMode ? (
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(true)}
                  className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15 sm:hidden"
                  aria-label="More controls"
                  aria-haspopup="dialog"
                  aria-expanded={mobileMenuOpen}
                >
                  <svg
                    viewBox="0 0 24 24"
                    fill="currentColor"
                    className="h-6 w-6"
                    aria-hidden="true"
                  >
                    <circle cx="12" cy="5" r="2" />
                    <circle cx="12" cy="12" r="2" />
                    <circle cx="12" cy="19" r="2" />
                  </svg>
                </button>
              ) : null}

              {!miniMode && !shortsMode ? (
                <button
                  type="button"
                  onClick={() => void toggleFs()}
                  className="flex h-9 w-9 items-center justify-center rounded-full transition hover:bg-white/15"
                  aria-label={fsActive ? "Exit fullscreen" : "Enter fullscreen"}
                >
                  {fsActive ? (
                    <FsExitIcon className="h-6 w-6" />
                  ) : (
                    <FsEnterIcon className="h-6 w-6" />
                  )}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {!miniMode && !shortsMode ? (
        <PlayerMobileMenu
          open={mobileMenuOpen}
          onOpenChange={setMobileMenuOpen}
          shellRef={shellRef}
          quality={quality}
          audio={audio}
          captions={captions}
          rate={adapter.playbackRate}
          setRate={(r) => adapter.setPlaybackRate(r)}
          nextUp={nextUp}
          autoplayNext={autoplayNext}
          onToggleAutoplayNext={onToggleAutoplayNext}
          onPlayNext={onPlayNext}
          queue={queue}
          // Touch has no Picture in Picture or mute button on the video.
          canPip={touch && hydrated && adapter.canPictureInPicture}
          muted={touch ? adapter.muted : undefined}
          // Touch has the Autoplay switch on the video, as YouTube's.
          showAutoplay={!touch}
          onToggleMute={() => adapter.toggleMuted()}
          pipActive={adapter.pictureInPicture}
          onTogglePip={() => adapter.togglePictureInPicture()}
          videoId={videoId}
          isAuthed={tvsEnabled}
          onSentToTv={setSentToTv}
          adapter={adapter}
        />
      ) : null}

      {settingsOpen && !shortsMode ? (
        <SettingsMenu
          key={
            quality.kind === "progressive"
              ? `p-${quality.items.map((i) => i.label).join("\0")}`
              : "none"
          }
          quality={quality}
          audio={audio}
          captions={captions}
          rate={adapter.playbackRate}
          setRate={(r) => adapter.setPlaybackRate(r)}
          onClose={() => onSettingsOpenChange(false)}
        />
      ) : null}
    </>
  );
}

/**
 * Mobile counterpart of the desktop control cluster: everything beyond
 * play/seek/volume/fullscreen lives in this bottom sheet, opened by the ⋯
 * button. Rendered inside the player root (not portaled) so it also shows in
 * element fullscreen, where `fixed` positions against the fullscreen element.
 */
/**
 * YouTube's Autoplay switch: a short track whose knob shows play when on and
 * pause when off.
 */
function AutoplaySwitch({
  on,
  onToggle,
}: {
  on: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label="Autoplay next"
      title={on ? "Autoplay is on" : "Autoplay is off"}
      onClick={onToggle}
      className="flex h-9 items-center px-1.5"
    >
      <span
        className={cn(
          "relative h-3.5 w-8 rounded-full transition-colors",
          on ? "bg-white/70" : "bg-white/30",
        )}
      >
        <span
          className={cn(
            "absolute top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full shadow transition-all",
            on
              ? "left-[calc(100%-1.25rem)] bg-white text-zinc-900"
              : "left-0 bg-zinc-600 text-white",
          )}
        >
          {on ? (
            <PlayIcon className="h-3 w-3 pl-px" />
          ) : (
            <PauseIcon className="h-3 w-3" />
          )}
        </span>
      </span>
    </button>
  );
}

function PlayerMobileMenu({
  quality,
  audio,
  captions,
  rate,
  setRate,
  nextUp,
  autoplayNext,
  onToggleAutoplayNext,
  onPlayNext,
  queue,
  canPip,
  pipActive,
  onTogglePip,
  muted,
  onToggleMute,
  showAutoplay,
  adapter,
  videoId,
  isAuthed,
  onSentToTv,
  open,
  onOpenChange,
  shellRef,
}: Pick<
  ComponentProps<typeof SettingsMenu>,
  "quality" | "audio" | "captions" | "rate" | "setRate"
> & {
  nextUp?: { title: string } | null;
  autoplayNext: boolean;
  onToggleAutoplayNext: () => void;
  onPlayNext: () => void;
  queue: readonly { href: string; title: string }[];
  canPip: boolean;
  pipActive: boolean;
  onTogglePip: () => void;
  /** Touch: mute is here (no button on the video); undefined hides it. */
  muted?: boolean;
  onToggleMute: () => void;
  /** The Autoplay row (touch has a switch on the video instead). */
  showAutoplay: boolean;
  /** For the TV rows (OwnTube TVs, AirPlay / Cast). */
  adapter: PlayerAdapter;
  videoId: string;
  isAuthed: boolean;
  onSentToTv: (tvName: string) => void;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The element that goes fullscreen — the sheet portals into it so it also paints there. */
  shellRef: React.RefObject<HTMLElement | null>;
}) {
  const onClose = () => onOpenChange(false);
  const hasTvTargets = useHasTvTargets({ adapter, videoId, isAuthed });
  const hasActions =
    Boolean(nextUp) || canPip || hasTvTargets || muted !== undefined;
  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title="Player options"
      container={shellRef}
      panelClassName="border-white/10 bg-zinc-950/95 text-zinc-100 backdrop-blur-md"
      contentClassName="text-sm"
    >
      {hasActions ? (
        <div className="px-1 py-1">
          {nextUp ? (
            <>
              {showAutoplay ? (
                <button
                  type="button"
                  onClick={onToggleAutoplayNext}
                  className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 hover:bg-white/10"
                  aria-pressed={autoplayNext}
                >
                  <span>Autoplay next</span>
                  <span
                    className={cn(
                      "text-xs",
                      autoplayNext
                        ? "text-[hsl(var(--primary))]"
                        : "text-zinc-400",
                    )}
                  >
                    {autoplayNext ? "On" : "Off"}
                  </span>
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onPlayNext();
                }}
                className="flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-white/10"
              >
                <span className="shrink-0">Play next</span>
                <span className="line-clamp-1 text-right text-xs text-zinc-400">
                  {nextUp.title}
                </span>
              </button>
            </>
          ) : null}
          {muted !== undefined ? (
            <button
              type="button"
              onClick={onToggleMute}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 hover:bg-white/10"
              aria-pressed={muted}
            >
              <span>Mute</span>
              <span
                className={cn(
                  "text-xs",
                  muted ? "text-[hsl(var(--primary))]" : "text-zinc-400",
                )}
              >
                {muted ? "On" : "Off"}
              </span>
            </button>
          ) : null}
          {canPip ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onTogglePip();
              }}
              className="flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 hover:bg-white/10"
              aria-pressed={pipActive}
            >
              <span>Picture in picture</span>
              <span
                className={cn(
                  "text-xs",
                  pipActive ? "text-[hsl(var(--primary))]" : "text-zinc-400",
                )}
              >
                {pipActive ? "On" : "Off"}
              </span>
            </button>
          ) : null}
          <TvMenuItems
            adapter={adapter}
            videoId={videoId}
            isAuthed={isAuthed}
            onSentToTv={onSentToTv}
            onClose={onClose}
          />
        </div>
      ) : null}
      <div className={hasActions ? "border-t border-white/10" : ""}>
        <SettingsMenu
          variant="embedded"
          quality={quality}
          audio={audio}
          captions={captions}
          rate={rate}
          setRate={setRate}
          onClose={onClose}
        />
      </div>
      {queue.length > 0 ? (
        <div className="border-t border-white/10 px-3 py-2">
          <p className="pb-1 text-[11px] uppercase tracking-wide text-zinc-400">
            Up next
          </p>
          <ul className="max-h-48 overflow-auto">
            {queue.map((item, idx) => (
              <li key={`${item.href}-${idx}`}>
                <Link
                  href={item.href}
                  className="line-clamp-1 block rounded-md px-1 py-1.5 text-xs text-zinc-100 hover:bg-white/10"
                  onClick={onClose}
                >
                  {idx + 1}. {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </Sheet>
  );
}

/**
 * Renders the active caption cue ourselves (the native track is kept `hidden`).
 * Lines are centered, matching the native rendering in Picture-in-Picture. It
 * rides low at rest and lifts above the scrubber while the chrome is shown.
 *
 * YouTube-style roll-up: earlier lines stay as full-brightness context above
 * the line currently building. Styling lives in the `.ot-caption` classes in
 * globals.css.
 */
function CaptionOverlay({
  text,
  raised,
}: {
  text: string | null;
  raised: boolean;
}) {
  if (!text) return null;
  // Drop blank lines so a per-line background box never renders empty.
  const lines = text.split("\n").filter((line) => line.trim().length > 0);
  if (lines.length === 0) return null;
  return (
    <output aria-live="polite" className="ot-caption" data-raised={raised}>
      <span className="ot-caption__box">
        {lines.map((line, i) => (
          <span key={`${i}:${line}`} className="ot-caption__line">
            {line}
          </span>
        ))}
      </span>
    </output>
  );
}
