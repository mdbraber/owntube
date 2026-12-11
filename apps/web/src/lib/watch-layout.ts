/**
 * The watch page's layout state that both the page and its loading skeleton
 * need on the server: cinema mode and the sidebar width. The browser keeps
 * them in cookies (written on change), so the skeleton has the frames the
 * page will have, and cinema mode carries over to the next video.
 */

/** The sidebar's width (px) on lg+ screens: a default and its limits. */
export const SIDEBAR_WIDTH = { default: 420, min: 300, max: 760 };

/** A width within the limits, or the default for anything unreadable. */
export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return SIDEBAR_WIDTH.default;
  return Math.round(
    Math.min(SIDEBAR_WIDTH.max, Math.max(SIDEBAR_WIDTH.min, width)),
  );
}

export const CINEMA_COOKIE = "ot-cinema";
export const SIDEBAR_WIDTH_COOKIE = "ot-watch-sidebar";

/** "1" on, "0" off; anything else: not chosen (use the settings default). */
export function parseCinemaCookie(value: string | undefined): boolean | null {
  if (value === "1") return true;
  if (value === "0") return false;
  return null;
}

export function parseSidebarWidthCookie(value: string | undefined): number {
  return value === undefined
    ? SIDEBAR_WIDTH.default
    : clampSidebarWidth(Number(value));
}

/** Browser only. */
export function writeWatchLayoutCookie(name: string, value: string): void {
  // biome-ignore lint/suspicious/noDocumentCookie: a plain first-party cookie the server reads
  document.cookie = `${name}=${value}; path=/; max-age=31536000; samesite=lax`;
}

/** Browser only: forget the remembered cinema mode (back to the default). */
export function clearCinemaCookie(): void {
  // biome-ignore lint/suspicious/noDocumentCookie: a plain first-party cookie the server reads
  document.cookie = `${CINEMA_COOKIE}=; path=/; max-age=0; samesite=lax`;
}
