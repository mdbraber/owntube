/**
 * "Back, or home": go back only when the previous history entry is OwnTube's
 * own. `history.length > 1` also counts other sites' pages (a /watch link
 * opened from elsewhere), where `router.back()` left the app.
 *
 * `InAppHistorySync` (in the providers) calls `noteRoute` on every route
 * change; once the route has changed since the page loaded, back stays inside
 * the app. A cold deep link has no such change, so it goes home instead.
 */

let firstRoute: string | null = null;
let navigatedInApp = false;

export function noteRoute(route: string): void {
  if (firstRoute === null) firstRoute = route;
  else if (route !== firstRoute) navigatedInApp = true;
}

export function hasInAppHistory(): boolean {
  return navigatedInApp;
}

export function backOrHome(router: {
  back: () => void;
  push: (href: string) => void;
}): void {
  if (hasInAppHistory()) router.back();
  else router.push("/");
}

/** Test-only reset. */
export function resetInAppHistoryForTests(): void {
  firstRoute = null;
  navigatedInApp = false;
}
