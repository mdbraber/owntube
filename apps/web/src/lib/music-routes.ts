/** OwnTube Music's pages, which draw their own frame (app/music/layout.tsx). */
export function isMusicPath(pathname: string): boolean {
  return pathname === "/music" || pathname.startsWith("/music/");
}
