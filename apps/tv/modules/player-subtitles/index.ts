import { requireOptionalNativeModule } from "expo-modules-core";

type PlayerSubtitlesNative = {
  setBottomPadding: (fraction: number) => Promise<void>;
  setBackground: (background: CaptionBackground) => Promise<void>;
};

/** The box behind caption text. */
export type CaptionBackground = "opaque" | "translucent" | "none";

// Absent in builds without the native side (and off Android): a no-op.
const native =
  requireOptionalNativeModule<PlayerSubtitlesNative>("PlayerSubtitles");

/**
 * Space under the captions, as a fraction of the video view's height. YouTube
 * positions its cues on the last line, so without it they touch the bottom.
 */
const CAPTION_BOTTOM_PADDING = 0.07;

/** The space under the captions now: the default, or more while lifted. */
let bottomPadding = CAPTION_BOTTOM_PADDING;

/** Lifts the captions of every mounted video view off the bottom edge. */
export function raiseSubtitles(): void {
  native?.setBottomPadding(bottomPadding).catch(() => {});
}

/**
 * Keeps the captions clear of something along the bottom (the player's
 * controls): `fraction` of the view's height stays free under them. Null puts
 * them back at the bottom. Repeated calls with the same value do nothing.
 */
export function liftSubtitles(fraction: number | null): void {
  const next =
    fraction === null
      ? CAPTION_BOTTOM_PADDING
      : Math.max(CAPTION_BOTTOM_PADDING, Math.round(fraction * 100) / 100);
  if (next === bottomPadding) return;
  bottomPadding = next;
  raiseSubtitles();
}

/** Whether this build can restyle captions (Android only). */
export const canStyleSubtitles = native !== null;

/** Sets the box behind the captions of every mounted video view. */
export function setSubtitleBackground(background: CaptionBackground): void {
  native?.setBackground(background).catch(() => {});
}
