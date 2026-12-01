import { type NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";
import { kidsRedirect } from "@/lib/kids-routes";
import { canonicalYoutubePath } from "@/lib/youtube-url";

/**
 * URL compatibility layer: OwnTube's canonical URLs are YouTube's own
 * (`/watch?v=…`, `/playlist?list=…`, `/channel/UC…`). This middleware redirects
 * every other inbound shape — whatever YouTube URLs look like in the wild, and
 * OwnTube's own former path-style URLs (kept working for old bookmarks / stored
 * history & queue rows) — to those canonical forms, so there is exactly one URL
 * per resource. The rules live in `lib/youtube-url.ts`, shared with the watch
 * page.
 */
export async function middleware(req: NextRequest): Promise<NextResponse> {
  const url = req.nextUrl;
  // A session locked in Kids mode stays on the Kids pages.
  if (await isKidsLocked(req)) {
    const to = kidsRedirect(url.pathname, url.search);
    if (to !== null) return NextResponse.redirect(new URL(to, req.url), 307);
  }
  const target = canonicalYoutubePath(url.pathname, url.search);
  if (target === null) return NextResponse.next();
  const to = url.clone();
  const queryAt = target.indexOf("?");
  to.pathname = queryAt < 0 ? target : target.slice(0, queryAt);
  to.search = queryAt < 0 ? "" : target.slice(queryAt);
  return NextResponse.redirect(to, 308);
}

/**
 * The session token's Kids mode flag (server/kids/lock.ts). The token is
 * encrypted with AUTH_SECRET, so the flag can't be edited away; behind HTTPS
 * its cookie carries the `__Secure-` prefix.
 */
async function isKidsLocked(req: NextRequest): Promise<boolean> {
  const secret = process.env.AUTH_SECRET;
  if (!secret) return false;
  const secureCookie = req.cookies
    .getAll()
    .some((c) => c.name.startsWith("__Secure-authjs.session-token"));
  const token = await getToken({ req, secret, secureCookie }).catch(() => null);
  return token?.kids === true;
}

export const config = {
  // Skip Next internals, API/proxy routes (incl. high-traffic media segments),
  // and static asset files.
  matcher: ["/((?!_next/|api/|media/|favicon.ico|robots.txt|sitemap.xml).*)"],
};
