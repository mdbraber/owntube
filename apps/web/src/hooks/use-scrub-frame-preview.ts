"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  type ScrubFrameStyle,
  scrubFrameMarkers,
  scrubFrameStyleAt,
} from "@/lib/video-scrub-frames";
import type { VideoStoryboard } from "@/server/catalog/types";

export type ScrubFramePreview = ScrubFrameStyle;

export type ScrubPreviewConfig = {
  streamSrc: string;
  poster?: string;
  primeFrames?: () => void;
  frameAt?: (timeSeconds: number) => ScrubFramePreview | null;
};

function useScrubStoryboardFrameAt(
  videoId: string,
  durationSeconds: number | undefined,
  storyboard: VideoStoryboard | undefined,
) {
  useEffect(() => {
    if (!storyboard || !durationSeconds || durationSeconds <= 0) return;
    for (const t of scrubFrameMarkers(durationSeconds)) {
      const style = scrubFrameStyleAt(videoId, t, durationSeconds, storyboard);
      const img = new Image();
      img.src = style.url;
    }
  }, [videoId, durationSeconds, storyboard]);

  return useCallback(
    (timeSeconds: number): ScrubFramePreview | null => {
      if (!storyboard || !durationSeconds || durationSeconds <= 0) return null;
      return scrubFrameStyleAt(
        videoId,
        timeSeconds,
        durationSeconds,
        storyboard,
      );
    },
    [videoId, durationSeconds, storyboard],
  );
}

type GeneratedFrameCache = {
  frames: Map<number, string>;
  frameSize: { width: number; height: number };
  running: boolean;
  /** Mounted players showing this stream's frames; capture stops at 0. */
  consumers: number;
};

/**
 * Streams whose generated frames stay in memory. Each holds up to one JPEG
 * data URL per 5 s of video, so a session of long videos without storyboards
 * would otherwise keep every one of them. Least recently used goes first;
 * a stream still on screen or still capturing is never dropped.
 */
const MAX_GENERATED_FRAME_CACHES = 3;

/** Insertion order is recency order: a lookup moves its entry to the end. */
const generatedFrameCaches = new Map<string, GeneratedFrameCache>();
const generatedFrameTickListeners = new Set<() => void>();
let generatedFrameTick = 0;

function subscribeGeneratedFrameTick(onStoreChange: () => void) {
  generatedFrameTickListeners.add(onStoreChange);
  return () => {
    generatedFrameTickListeners.delete(onStoreChange);
  };
}

function getGeneratedFrameTickSnapshot() {
  return generatedFrameTick;
}

function bumpGeneratedFrameTick() {
  generatedFrameTick += 1;
  for (const listener of generatedFrameTickListeners) {
    listener();
  }
}

function generatedFrameCacheKey(
  streamSrc: string,
  durationSeconds: number,
): string {
  return `${streamSrc}\0${durationSeconds}`;
}

function getGeneratedFrameCache(
  streamSrc: string,
  durationSeconds: number,
): GeneratedFrameCache {
  const key = generatedFrameCacheKey(streamSrc, durationSeconds);
  let cache = generatedFrameCaches.get(key);
  if (cache) {
    generatedFrameCaches.delete(key);
  } else {
    cache = {
      frames: new Map(),
      frameSize: { width: 160, height: 90 },
      running: false,
      consumers: 0,
    };
  }
  generatedFrameCaches.set(key, cache);
  evictGeneratedFrameCaches();
  return cache;
}

function evictGeneratedFrameCaches() {
  let excess = generatedFrameCaches.size - MAX_GENERATED_FRAME_CACHES;
  for (const [key, cache] of generatedFrameCaches) {
    if (excess <= 0) break;
    if (cache.running || cache.consumers > 0) continue;
    generatedFrameCaches.delete(key);
    excess -= 1;
  }
}

function useGeneratedScrubFrameAt(
  streamSrc: string | undefined,
  durationSeconds: number | undefined,
) {
  const frameTick = useSyncExternalStore(
    subscribeGeneratedFrameTick,
    getGeneratedFrameTickSnapshot,
    getGeneratedFrameTickSnapshot,
  );

  // Count this player as a consumer of the stream's frames, so a capture
  // left running stops once nobody shows them, instead of seeking on through
  // an abandoned stream and competing with the next video for bandwidth.
  useEffect(() => {
    if (!streamSrc || !durationSeconds || durationSeconds <= 0) return;
    const cache = getGeneratedFrameCache(streamSrc, durationSeconds);
    cache.consumers += 1;
    return () => {
      cache.consumers -= 1;
      evictGeneratedFrameCaches();
    };
  }, [streamSrc, durationSeconds]);

  const capture = useCallback(async () => {
    if (!streamSrc || !durationSeconds || durationSeconds <= 0) return;
    const cache = getGeneratedFrameCache(streamSrc, durationSeconds);
    if (cache.running) return;
    cache.running = true;
    const video = document.createElement("video");
    video.src = streamSrc;
    // "metadata": seeks below fetch just the data they need. "auto" makes
    // Safari stream the entire file in the background, which head-of-line
    // blocks the main player's segment fetches on the shared connection.
    video.preload = "metadata";
    video.muted = true;
    video.playsInline = true;
    video.crossOrigin = "anonymous";
    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      cache.running = false;
      return;
    }

    const waitLoaded = new Promise<void>((resolve, reject) => {
      const onOk = () => resolve();
      const onErr = () => reject(new Error("scrub frame stream load failed"));
      video.addEventListener("loadedmetadata", onOk, { once: true });
      video.addEventListener("error", onErr, { once: true });
    });

    try {
      await waitLoaded;
      const vw = Math.max(1, Math.floor(video.videoWidth || 160));
      const vh = Math.max(1, Math.floor(video.videoHeight || 90));
      const targetWidth = 160;
      const targetHeight = Math.max(1, Math.round((targetWidth * vh) / vw));
      cache.frameSize = { width: targetWidth, height: targetHeight };
      canvas.width = targetWidth;
      canvas.height = targetHeight;

      const markers = scrubFrameMarkers(durationSeconds, 5);
      for (const marker of markers) {
        if (cache.consumers <= 0) break;
        // Resumes a capture that stopped early without redoing its frames.
        if (cache.frames.has(marker)) continue;
        const seekTo = Math.max(0, Math.min(marker, durationSeconds - 0.05));
        await new Promise<void>((resolve) => {
          const done = () => resolve();
          video.addEventListener("seeked", done, { once: true });
          try {
            video.currentTime = seekTo;
          } catch {
            resolve();
          }
        });
        try {
          ctx.drawImage(video, 0, 0, targetWidth, targetHeight);
          const data = canvas.toDataURL("image/jpeg", 0.62);
          cache.frames.set(marker, data);
          bumpGeneratedFrameTick();
        } catch {
          // ignore single-frame failures
        }
      }
    } catch {
      // ignore preview frame generation failures
    } finally {
      // Detach the media element so the browser stops any buffering the
      // capture seeks left in flight.
      video.removeAttribute("src");
      video.load();
      cache.running = false;
    }
  }, [streamSrc, durationSeconds]);

  const frameAt = useCallback(
    (timeSeconds: number): ScrubFramePreview | null => {
      void frameTick;
      if (!streamSrc || !durationSeconds || durationSeconds <= 0) return null;
      // A plain read: frameAt runs during render, so it must not create
      // entries, reorder the LRU or evict (getGeneratedFrameCache does).
      const cache = generatedFrameCaches.get(
        generatedFrameCacheKey(streamSrc, durationSeconds),
      );
      if (!cache) return null;
      const bucket = Math.max(0, Math.floor(timeSeconds / 5) * 5);
      const direct = cache.frames.get(bucket);
      if (direct) {
        return {
          url: direct,
          width: cache.frameSize.width,
          height: cache.frameSize.height,
        };
      }
      return null;
    },
    [streamSrc, durationSeconds, frameTick],
  );

  return { frameAt, primeFrames: capture, frameTick };
}

export function useScrubFramePreview({
  videoId,
  durationSeconds,
  storyboard,
  scrubPreviewStreamSrc,
}: {
  videoId: string;
  durationSeconds?: number;
  storyboard?: VideoStoryboard;
  scrubPreviewStreamSrc?: string;
}) {
  const storyboardFrameAt = useScrubStoryboardFrameAt(
    videoId,
    durationSeconds,
    storyboard,
  );
  // Canvas-generated frames need a hidden <video> seeking through the whole
  // stream — a large background download that competes with player seeks on
  // the shared connection. Storyboard sprite sheets cover the same 160×90
  // preview for a few hundred KB, so the capture video is reserved for videos
  // with no storyboard at all.
  const generated = useGeneratedScrubFrameAt(
    storyboard ? undefined : scrubPreviewStreamSrc,
    durationSeconds,
  );

  const frameAt = useCallback(
    (timeSeconds: number): ScrubFramePreview | null => {
      if (storyboard) return storyboardFrameAt(timeSeconds);
      return generated.frameAt(timeSeconds);
    },
    [storyboard, generated.frameAt, storyboardFrameAt],
  );

  return {
    frameAt,
    primeFrames: generated.primeFrames,
    frameTick: generated.frameTick,
  };
}

export function mergeScrubPreview(
  streamSrc: string,
  poster: string | undefined,
  primeFrames: (() => void) | undefined,
  frameAt: ((timeSeconds: number) => ScrubFramePreview | null) | undefined,
): ScrubPreviewConfig {
  return {
    streamSrc,
    ...(poster ? { poster } : {}),
    ...(primeFrames ? { primeFrames } : {}),
    ...(frameAt ? { frameAt } : {}),
  };
}
