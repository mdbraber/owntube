import { z } from "zod";

/**
 * DeArrow (https://dearrow.ajay.app): crowd-sourced, non-clickbait titles and
 * thumbnails. Looked up server side by SHA-256 hash prefix, like SponsorBlock,
 * so neither DeArrow nor anyone else learns which video is on screen.
 */

/** Same prefix length the DeArrow extension sends. */
export const DEARROW_HASH_PREFIX_LENGTH = 4;

const brandingTitleSchema = z.object({
  title: z.string(),
  original: z.boolean().optional().default(false),
  votes: z.number().optional().default(0),
  locked: z.boolean().optional().default(false),
});

const brandingThumbnailSchema = z.object({
  timestamp: z.number().nullish(),
  original: z.boolean().optional().default(false),
  votes: z.number().optional().default(0),
  locked: z.boolean().optional().default(false),
});

/** One video's entry in a `/api/branding/<prefix>` response. */
export const deArrowBrandingEntrySchema = z.object({
  titles: z.array(z.unknown()).optional().default([]),
  thumbnails: z.array(z.unknown()).optional().default([]),
});

export type DeArrowBrandingEntry = z.infer<typeof deArrowBrandingEntrySchema>;

/** What the web app shows for a video, when DeArrow has something better. */
export type DeArrowBranding = {
  title?: string;
  /** Seconds into the video of the community-chosen thumbnail frame. */
  thumbnailTime?: number;
};

/** The extension's trust rule: shown unless unlocked and voted below zero. */
function trusted(item: { votes: number; locked: boolean }): boolean {
  return item.locked || item.votes >= 0;
}

/**
 * Drops the `>` DeArrow submitters put before a word to keep it from being
 * auto-formatted (the extension's `cleanUnformattedTitle`), and turns the
 * `‹` stand-in back into `<`.
 */
export function cleanDeArrowTitle(title: string): string {
  return title
    .replace(/‹/gu, "<")
    .replace(/(^|\s)>(\S)/g, "$1$2")
    .trim();
}

/** The first title, when it's trusted and not the original. */
export function pickDeArrowTitle(titles: readonly unknown[]): string | null {
  const first = brandingTitleSchema.safeParse(titles[0]);
  if (!first.success) return null;
  const t = first.data;
  if (t.original || !trusted(t)) return null;
  const cleaned = cleanDeArrowTitle(t.title);
  return cleaned.length > 0 ? cleaned : null;
}

/** The first thumbnail's frame time, when it's trusted and not the original. */
export function pickDeArrowThumbnailTime(
  thumbnails: readonly unknown[],
): number | null {
  const first = brandingThumbnailSchema.safeParse(thumbnails[0]);
  if (!first.success) return null;
  const t = first.data;
  if (t.original || !trusted(t)) return null;
  const time = t.timestamp;
  return typeof time === "number" && Number.isFinite(time) && time >= 0
    ? time
    : null;
}

/** The branding to show for one video, or null when DeArrow changes nothing. */
export function pickDeArrowBranding(entry: unknown): DeArrowBranding | null {
  const parsed = deArrowBrandingEntrySchema.safeParse(entry);
  if (!parsed.success) return null;
  const title = pickDeArrowTitle(parsed.data.titles);
  const thumbnailTime = pickDeArrowThumbnailTime(parsed.data.thumbnails);
  if (title === null && thumbnailTime === null) return null;
  return {
    ...(title !== null ? { title } : {}),
    ...(thumbnailTime !== null ? { thumbnailTime } : {}),
  };
}
