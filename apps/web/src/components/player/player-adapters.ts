"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayerAdapter } from "@/components/player/player-types";
import { useRemotePlayback } from "@/hooks/use-remote-playback";
import {
  attachPeakLimiter,
  resumePeakLimiter,
  suspendPeakLimiter,
} from "@/lib/audio-peak-limiter";
import { AUTOPLAY_MUTED_EVENT } from "@/lib/autoplay-muted";
import { volumeGainFor } from "@/lib/player-volume-gain";
import { castButtonState, isPlayingRemotely } from "@/lib/remote-playback";

export function useNativeAdapter(opts: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  audioRef: React.RefObject<HTMLAudioElement | null>;
  externalVolume: number;
  setExternalVolume: (n: number) => void;
  /** Initial mute state (shorts seed this from the shared audio pref). */
  initialMuted?: boolean;
  /**
   * Cast this element itself: live streams, and native HLS on iPhone and iPad
   * (a plain URL the receiver fetches). Media Source VOD casts through a
   * separate element with a URL a TV can play instead (see
   * use-cast-handoff.ts).
   */
  castSelf?: boolean;
}): PlayerAdapter {
  const { videoRef, audioRef, externalVolume, setExternalVolume } = opts;
  const [, force] = useState(0);
  const bump = useCallback(() => force((x) => x + 1), []);
  const [muted, setMuted] = useState(opts.initialMuted ?? false);
  const [autoplayMuted, setAutoplayMuted] = useState(false);
  const [pictureInPicture, setPictureInPicture] = useState(false);
  const limiterActiveRef = useRef(false);
  const activatedRef = useRef(false);

  const castSelf = opts.castSelf ?? false;
  const remotePlayback = useRemotePlayback(castSelf ? videoRef.current : null);
  const currentSrc = videoRef.current?.currentSrc ?? "";
  const castButton = castButtonState({
    // On iPhone and iPad the picker opens (and casts) even when Safari says no
    // receiver is around (see `pickerAlwaysOpens`), so a castable source always
    // gets the button there, as in Apple's own apps. A Media Source one
    // (`blob:`, live through dash.js) only when a receiver is known, so it
    // doesn't show a disabled button to everyone.
    receiverAvailable:
      castSelf &&
      (remotePlayback.receiverAvailable ||
        (remotePlayback.pickerAlwaysOpens && !currentSrc.startsWith("blob:"))),
    disableRemotePlayback: videoRef.current?.disableRemotePlayback ?? false,
    currentSrc,
  });
  // Read by ensureLimiter, which runs from event handlers.
  const castSelfRef = useRef(castSelf);
  castSelfRef.current = castSelf;

  // The audible element is the companion <audio> when present (the <video> is
  // muted in split mode), otherwise the muxed <video> itself. Attach the peak
  // limiter to it once the user has activated playback.
  //
  // Except on a <video> that casts itself: Web Audio output never follows the
  // element to an AirPlay receiver, and once wired an element can't be
  // unwired, so the receiver would get picture without sound. That holds even
  // while no receiver is known yet (one can show up later). The volume
  // attenuation fallback covers fast speeds instead. (The companion <audio>
  // of split playback doesn't cast either way, so it keeps the limiter.)
  const ensureLimiter = useCallback(() => {
    if (!activatedRef.current) return;
    if (!limiterActiveRef.current) {
      const a = audioRef.current;
      if (!a && castSelfRef.current) return;
      limiterActiveRef.current = attachPeakLimiter(a ?? videoRef.current);
    }
    if (limiterActiveRef.current) resumePeakLimiter();
  }, [audioRef, videoRef]);

  const syncCompanionVolume = useCallback(
    (overrides?: { muted?: boolean; volumeUi?: number }) => {
      const v = videoRef.current;
      const a = audioRef.current;
      if (!a) return;
      const m = overrides?.muted ?? muted;
      const volUi = overrides?.volumeUi ?? externalVolume;
      const rate = v?.playbackRate ?? 1;
      try {
        a.muted = m;
        a.volume = m
          ? 0
          : Math.min(1, volumeGainFor(volUi, rate, limiterActiveRef.current));
      } catch {
        /* ignore */
      }
    },
    [videoRef, audioRef, externalVolume, muted],
  );

  const applyVideoElementVolume = useCallback(
    (overrides?: { muted?: boolean; volumeUi?: number }) => {
      const v = videoRef.current;
      if (!v) return;
      const m = overrides?.muted ?? muted;
      const volUi = overrides?.volumeUi ?? externalVolume;
      const rate = v.playbackRate ?? 1;
      try {
        v.muted = m || volUi <= 0;
        if (!v.muted) {
          v.volume = Math.min(
            1,
            volumeGainFor(volUi, rate, limiterActiveRef.current),
          );
        }
      } catch {
        /* ignore */
      }
    },
    [videoRef, externalVolume, muted],
  );

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    syncCompanionVolume();
    if (!audioRef.current) applyVideoElementVolume();
    const onRate = () => {
      syncCompanionVolume();
      if (!audioRef.current) applyVideoElementVolume();
    };
    v.addEventListener("ratechange", onRate);
    return () => v.removeEventListener("ratechange", onRate);
  }, [
    syncCompanionVolume,
    applyVideoElementVolume,
    audioRef,
    videoRef.current,
  ]);

  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const events = [
      "play",
      "pause",
      "timeupdate",
      "durationchange",
      "loadedmetadata",
      "progress",
      "ratechange",
      "waiting",
      "playing",
      "canplay",
    ] as const;
    for (const e of events) v.addEventListener(e, bump);
    return () => {
      for (const e of events) v.removeEventListener(e, bump);
    };
  }, [videoRef, bump]);

  // Reflect direct element mute changes back into React state. The shorts
  // unmute-after-play hook sets `el.muted` straight on the DOM (bypassing the
  // adapter), so without this the mute button would keep showing "muted" while
  // audio is actually playing. Functional update keeps it loop-free: adapter
  // writes set el.muted to the value we already hold, so this no-ops on those.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onVolumeChange = () => {
      setMuted((prev) => (prev === v.muted ? prev : v.muted));
      if (!v.muted) setAutoplayMuted(false);
    };
    // The autoplay fallback muted the element. The prompt stays until the
    // element is actually unmuted (volumechange above): an `emptied` from an
    // hls.js recovery or an engine swap leaves the element muted, so clearing
    // the prompt there left the video silent with no cue.
    const onAutoplayMuted = () => setAutoplayMuted(true);
    v.addEventListener("volumechange", onVolumeChange);
    v.addEventListener(AUTOPLAY_MUTED_EVENT, onAutoplayMuted);
    onVolumeChange();
    return () => {
      v.removeEventListener("volumechange", onVolumeChange);
      v.removeEventListener(AUTOPLAY_MUTED_EVENT, onAutoplayMuted);
    };
  }, [videoRef.current]);

  // macOS/desktop Safari (hls.js over MSE) can leave the `poster` painted over a
  // video that's already decoding, so the frame doesn't show until a seek. Drop
  // the poster once playback starts. React won't re-add it — the poster prop is
  // unchanged across re-renders, so it never re-writes the attribute.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const clearPoster = () => {
      if (v.hasAttribute("poster")) v.removeAttribute("poster");
    };
    if (!v.paused && v.readyState >= 2) clearPoster();
    v.addEventListener("playing", clearPoster);
    v.addEventListener("timeupdate", clearPoster);
    return () => {
      v.removeEventListener("playing", clearPoster);
      v.removeEventListener("timeupdate", clearPoster);
    };
  }, [videoRef.current]);

  // A timing race around MSE handoffs (card-preview → watch navigation, the
  // HLS→dash.js engine swap) can leave Safari playing the audio track while
  // the video decoder sits on its last frame: the clock advances but
  // getVideoPlaybackQuality() stops counting frames, and only a seek recovers
  // it (users discover the 15s-skip button does). Watch for that signature —
  // two consecutive seconds of advancing time with a frozen frame counter —
  // and issue a imperceptible programmatic seek, which re-runs the player's
  // seek path (segment re-fetch + decoder resync) the same way the manual
  // skip does. Cooldown keeps a genuinely video-less stream (none today) from
  // hiccuping the audio more than once per 10s.
  //
  // Not while playing remotely (AirPlay / Remote Playback): the receiver
  // decodes, so the local frame counter is flat by design. Treating that as a
  // freeze nudged the receiver every ~12 s (cooldown + two strikes), each nudge
  // a seek that made the Apple TV rebuffer — the periodic AirPlay stutter.
  useEffect(() => {
    const v = videoRef.current;
    if (!v || typeof v.getVideoPlaybackQuality !== "function") return;
    let lastTime = 0;
    let lastFrames = -1;
    let strikes = 0;
    let lastNudge = 0;
    const iv = window.setInterval(() => {
      if (v.paused || v.seeking || v.readyState < 2 || isPlayingRemotely(v)) {
        strikes = 0;
        lastTime = v.currentTime;
        return;
      }
      const frames = v.getVideoPlaybackQuality().totalVideoFrames;
      const advanced = v.currentTime - lastTime;
      const stalled = frames === lastFrames && advanced > 0.8;
      lastTime = v.currentTime;
      lastFrames = frames;
      if (!stalled) {
        strikes = 0;
        return;
      }
      strikes += 1;
      const now = Date.now();
      if (strikes >= 2 && now - lastNudge > 10_000) {
        lastNudge = now;
        strikes = 0;
        v.currentTime = v.currentTime + 0.01;
      }
    }, 1_000);
    return () => window.clearInterval(iv);
  }, [videoRef.current]);

  // Mirror the video's play/pause into `mediaSession.playbackState` for EVERY
  // block (all of them use this adapter). Without it iOS doesn't know a paused
  // video is paused, so when the native shell — which declares
  // UIBackgroundModes:audio — is backgrounded it activates the audio session
  // and resumes the video the user paused. `useBackgroundPlayback` set this too,
  // but only for the HLS-VOD block; native-muxed (shorts + muxed rungs), split,
  // and live were left unguarded. Setting the same value from both hooks is
  // idempotent for the HLS-VOD case.
  useEffect(() => {
    const v = videoRef.current;
    const ms = typeof navigator !== "undefined" ? navigator.mediaSession : null;
    if (!v || !ms) return;
    const syncPlaybackState = () => {
      ms.playbackState = v.paused ? "paused" : "playing";
    };
    syncPlaybackState();
    v.addEventListener("play", syncPlaybackState);
    v.addEventListener("pause", syncPlaybackState);
    return () => {
      v.removeEventListener("play", syncPlaybackState);
      v.removeEventListener("pause", syncPlaybackState);
    };
  }, [videoRef.current]);

  // Release the Web Audio session while paused. The video's audio is routed
  // through the shared peak-limiter AudioContext once attached; a running
  // context holds iOS's audio session and Safari re-activates it on foreground,
  // cutting off audio the user started in another app. Suspend on pause, resume
  // on play so a paused video never reclaims the session.
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onPause = () => {
      if (limiterActiveRef.current) suspendPeakLimiter();
    };
    const onPlay = () => {
      if (limiterActiveRef.current) resumePeakLimiter();
    };
    v.addEventListener("pause", onPause);
    v.addEventListener("play", onPlay);
    return () => {
      v.removeEventListener("pause", onPause);
      v.removeEventListener("play", onPlay);
    };
  }, [videoRef.current]);

  // Attach the limiter when playback actually starts (the element src/buffer
  // may not have been ready during the initial play gesture).
  useEffect(() => {
    const v = videoRef.current;
    const a = audioRef.current;
    if (!v) return;
    const onStart = () => {
      ensureLimiter();
      syncCompanionVolume();
      if (!audioRef.current) applyVideoElementVolume();
    };
    v.addEventListener("playing", onStart);
    a?.addEventListener("playing", onStart);
    return () => {
      v.removeEventListener("playing", onStart);
      a?.removeEventListener("playing", onStart);
    };
  }, [
    videoRef,
    audioRef,
    ensureLimiter,
    syncCompanionVolume,
    applyVideoElementVolume,
  ]);

  useEffect(() => {
    const onPiPChange = () => {
      setPictureInPicture(Boolean(document.pictureInPictureElement));
    };
    document.addEventListener("enterpictureinpicture", onPiPChange);
    document.addEventListener("leavepictureinpicture", onPiPChange);
    onPiPChange();
    return () => {
      document.removeEventListener("enterpictureinpicture", onPiPChange);
      document.removeEventListener("leavepictureinpicture", onPiPChange);
    };
  }, []);

  const v = videoRef.current;
  const duration =
    v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
  const buffered = (() => {
    if (!v || v.buffered.length === 0) return 0;
    let max = 0;
    for (let i = 0; i < v.buffered.length; i++) {
      max = Math.max(max, v.buffered.end(i));
    }
    return max;
  })();

  return {
    paused: v?.paused ?? true,
    waiting:
      v?.readyState !== undefined && v.readyState < 3 && !(v?.paused ?? true),
    canPlay: (v?.readyState ?? 0) >= 2,
    duration,
    currentTime: v?.currentTime ?? 0,
    bufferedEnd: buffered,
    volume: externalVolume,
    muted,
    autoplayMuted: autoplayMuted && muted,
    playbackRate: v?.playbackRate ?? 1,
    play: () => {
      const v = videoRef.current;
      const a = audioRef.current;
      activatedRef.current = true;
      ensureLimiter();
      if (!muted && v && !a) {
        applyVideoElementVolume({ muted: false, volumeUi: externalVolume });
      }
      // Start both elements in the same call stack so the user gesture also
      // unlocks the companion <audio> on browsers that gate autoplay per element.
      void v?.play().catch(() => {});
      if (a) {
        syncCompanionVolume();
        void a.play().catch(() => {});
      }
    },
    pause: () => {
      videoRef.current?.pause();
      audioRef.current?.pause();
    },
    togglePaused: () => {
      const el = videoRef.current;
      if (!el) return;
      const a = audioRef.current;
      if (el.paused) {
        activatedRef.current = true;
        ensureLimiter();
        if (!muted && !a) {
          applyVideoElementVolume({ muted: false, volumeUi: externalVolume });
        }
        void el.play().catch(() => {});
        if (a) {
          syncCompanionVolume();
          void a.play().catch(() => {});
        }
      } else {
        el.pause();
        a?.pause();
      }
    },
    seek: (t) => {
      const v = videoRef.current;
      const a = audioRef.current;
      if (v) v.currentTime = t;
      if (a) {
        try {
          a.currentTime = t;
        } catch {}
      }
    },
    // Keep preview visual-only for native playback; final seek happens on release.
    seekPreview: () => {},
    setVolume: (n) => {
      setExternalVolume(n);
      const nextMuted = n === 0 ? true : n > 0 && muted ? false : muted;
      if (nextMuted !== muted) setMuted(nextMuted);
      if (n > 0) {
        activatedRef.current = true;
        ensureLimiter();
      }
      // Apply immediately so the change happens within the user gesture; the
      // effect above also keeps things in sync as React state catches up.
      const a = audioRef.current;
      if (a) {
        syncCompanionVolume({ muted: nextMuted, volumeUi: n });
        if (!nextMuted && videoRef.current && !videoRef.current.paused) {
          void a.play().catch(() => {});
        }
      } else {
        applyVideoElementVolume({ muted: nextMuted, volumeUi: n });
      }
    },
    toggleMuted: () => {
      const next = !muted;
      setMuted(next);
      const a = audioRef.current;
      if (a) {
        syncCompanionVolume({ muted: next });
        if (!next && videoRef.current && !videoRef.current.paused) {
          void a.play().catch(() => {});
        }
      } else {
        applyVideoElementVolume({ muted: next });
      }
    },
    setPlaybackRate: (r) => {
      const v = videoRef.current;
      const a = audioRef.current;
      activatedRef.current = true;
      ensureLimiter();
      if (v && a) {
        const resumeAudio = !v.paused && !a.paused;
        if (resumeAudio) a.pause();
        try {
          a.currentTime = v.currentTime;
        } catch {
          /* ignore */
        }
        v.playbackRate = r;
        a.playbackRate = r;
        syncCompanionVolume();
        if (resumeAudio) void a.play().catch(() => {});
      } else if (v) {
        v.playbackRate = r;
        applyVideoElementVolume();
      }
    },
    canPictureInPicture:
      typeof document !== "undefined" &&
      "pictureInPictureEnabled" in document &&
      !videoRef.current?.disablePictureInPicture,
    pictureInPicture,
    togglePictureInPicture: () => {
      const el = videoRef.current;
      if (!el) return;
      if (document.pictureInPictureElement) {
        void document.exitPictureInPicture().catch(() => {});
      } else {
        void el.requestPictureInPicture().catch(() => {});
      }
    },
    castButton,
    castActive: remotePlayback.active,
    // Split playback's companion <audio>, and a <video> already routed through
    // the peak limiter, keep their sound on this device while casting.
    castAudioStaysLocal: Boolean(audioRef.current) || limiterActiveRef.current,
    castError: false,
    showCastPicker: remotePlayback.prompt,
  };
}
