import path from "node:path";

/**
 * Where TV app releases live: `update.json` plus the APKs it points at.
 * Outside the image, next to the database by default, so publishing a TV
 * release is copying two files rather than redeploying the web app.
 */
export function tvReleasesDir(): string {
  return (
    process.env.OWNTUBE_TV_RELEASES_DIR ??
    path.join(process.cwd(), "data", "tv-releases")
  );
}

/**
 * Each TV app has its own update channel, so one never offers another's APK:
 * OwnTube reads `update.json` (as every release before channels did), Kids
 * `update-kids.json`, Music `update-music.json`. The APKs sit side by side.
 */
export const TV_CHANNELS = ["main", "kids", "music"] as const;
export type TvChannel = (typeof TV_CHANNELS)[number];

export function tvChannelOf(value: string | null): TvChannel | null {
  if (value === null || value === "") return "main";
  return (TV_CHANNELS as readonly string[]).includes(value)
    ? (value as TvChannel)
    : null;
}

export function updateFileFor(channel: TvChannel): string {
  return channel === "main" ? "update.json" : `update-${channel}.json`;
}

/** APK names the download route will serve; anything else is a 404. */
export const APK_NAME = /^[A-Za-z0-9._-]+\.apk$/;
