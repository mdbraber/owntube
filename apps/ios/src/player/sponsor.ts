import {
  categoryLabel,
  type SponsorBlockCategory,
  type SponsorBlockSegment,
  seekTargetAfterSegment,
  segmentAtTime,
} from "@web/lib/sponsorblock";
import { sponsorBlockPrefsFromAppSettings } from "@web/lib/sponsorblock-prefs";
import type { VideoPlayer } from "expo-video";
import { useSyncExternalStore } from "react";
import { getToken } from "@/lib/session";
import { trpc } from "@/lib/trpc";

/**
 * SponsorBlock for the native player, as on the web and the TV: the video's
 * segments (marked on the progress bar), skipped automatically with an Undo,
 * or offered with a Skip button when auto-skip is off. The account's settings
 * decide; signed out, the web's defaults apply.
 */

/** Seek-bar colours per category, SponsorBlock's own (as the TV's). */
export const SEGMENT_COLORS: Record<SponsorBlockCategory, string> = {
  sponsor: "#00d400",
  selfpromo: "#ffff00",
  interaction: "#cc00ff",
  intro: "#00ffff",
  outro: "#0202ed",
  preview: "#008fd6",
  hook: "#395699",
  filler: "#7300ff",
};

/** How long a "Skipped" notice (and its Undo) stays up. */
const NOTICE_MS = 5000;

export type SponsorNotice =
  /** Skipped automatically; Undo goes back to its start. */
  | { kind: "skipped"; segment: SponsorBlockSegment; label: string }
  /** Auto-skip is off: offer to skip the segment playing now. */
  | { kind: "offer"; segment: SponsorBlockSegment; label: string };

export type SponsorState = {
  videoId: string | null;
  segments: SponsorBlockSegment[];
  notice: SponsorNotice | null;
};

let state: SponsorState = { videoId: null, segments: [], notice: null };
let autoSkip = true;
/** Segments the viewer chose to watch (Undo): not skipped again. */
const watched = new Set<string>();
let noticeTimer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function setState(next: Partial<SponsorState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

export function useSponsor(): SponsorState {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => state,
  );
}

function clearNoticeTimer() {
  if (noticeTimer) clearTimeout(noticeTimer);
  noticeTimer = null;
}

/** Fetches a video's segments (a new video clears the last one's). */
export async function loadSegments(
  videoId: string,
  durationSeconds: number | undefined,
) {
  clearNoticeTimer();
  watched.clear();
  setState({ videoId, segments: [], notice: null });
  const settings = (await getToken())
    ? await trpc.settings.get.query().catch(() => null)
    : null;
  const prefs = sponsorBlockPrefsFromAppSettings(settings ?? {});
  autoSkip = prefs.autoSkip;
  if (!prefs.enabled || prefs.categories.length === 0) return;
  const segments = await trpc.sponsorblock.segments
    .query({ videoId, categories: prefs.categories, durationSeconds })
    .catch(() => [] as SponsorBlockSegment[]);
  if (state.videoId === videoId) setState({ segments });
}

/** Called with each time update: skips or offers the segment playing now. */
export function onTime(player: VideoPlayer, seconds: number) {
  const segment = segmentAtTime(state.segments, seconds);
  if (!segment || watched.has(segment.uuid)) {
    if (state.notice?.kind === "offer") setState({ notice: null });
    return;
  }
  const label = categoryLabel(segment.category);
  if (autoSkip) {
    player.currentTime = seekTargetAfterSegment(segment);
    clearNoticeTimer();
    setState({ notice: { kind: "skipped", segment, label } });
    noticeTimer = setTimeout(() => setState({ notice: null }), NOTICE_MS);
    return;
  }
  if (state.notice?.segment.uuid !== segment.uuid) {
    setState({ notice: { kind: "offer", segment, label } });
  }
}

/** The notice's action: Undo a skip, or Skip what's on offer. */
export function actOnNotice(player: VideoPlayer) {
  const notice = state.notice;
  if (!notice) return;
  clearNoticeTimer();
  if (notice.kind === "skipped") {
    watched.add(notice.segment.uuid);
    player.currentTime = notice.segment.startSeconds;
  } else {
    player.currentTime = seekTargetAfterSegment(notice.segment);
  }
  setState({ notice: null });
}
