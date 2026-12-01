/**
 * Kids mode's own pages. A session locked in Kids mode is kept inside them
 * (middleware.ts); a YouTube watch link opens in the Kids player instead.
 */
export function isKidsPath(pathname: string): boolean {
  return pathname === "/kids" || pathname.startsWith("/kids/");
}

/** Where a locked session goes instead of `pathname`, or null to stay. */
export function kidsRedirect(pathname: string, search: string): string | null {
  if (isKidsPath(pathname)) return null;
  // Files (the service worker, icons, the Kids app's manifest) are no pages.
  if (/\.[A-Za-z0-9]+$/.test(pathname)) return null;
  if (pathname === "/watch") {
    const v = new URLSearchParams(search).get("v");
    if (v) return `/kids/watch?v=${encodeURIComponent(v)}`;
  }
  // Signing in again (the parent's password) is a way out of Kids mode.
  if (pathname === "/login") return null;
  return "/kids";
}

export function kidsWatchHref(videoId: string): string {
  return `/kids/watch?v=${encodeURIComponent(videoId)}`;
}
