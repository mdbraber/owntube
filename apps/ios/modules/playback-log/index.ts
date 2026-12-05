import { requireOptionalNativeModule } from "expo-modules-core";

/** One entry of AVPlayer's error log: a request (or decode) that failed. */
export type PlaybackLogError = {
  /** Unix ms. */
  at: number;
  /** HTTP status, or a negative CoreMedia/NSURL code. */
  status: number;
  domain: string;
  uri?: string;
  comment?: string;
  /** The address the request went to. */
  server?: string;
};

type PlaybackLogModule = {
  errorsSince(sinceMs: number): PlaybackLogError[];
};

// Optional: a build without the module (Android, JS-only) has no log.
const native = requireOptionalNativeModule<PlaybackLogModule>("PlaybackLog");

/** AVPlayer's error-log entries since `sinceMs` (Unix ms), oldest first. */
export function playbackErrorsSince(sinceMs: number): PlaybackLogError[] {
  return native?.errorsSince(sinceMs) ?? [];
}
