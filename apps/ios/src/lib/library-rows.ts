import { router } from "expo-router";
import type { SFSymbol } from "sf-symbols-typescript";

/** A web page (`path`), or a native screen of this tab (`route`). */
export type Row = { title: string; icon: SFSymbol } & (
  | { path: string; route?: never }
  | { route: "/library/settings"; path?: never }
);

/**
 * The web app's account destinations (its sidebar and account menu), as a
 * native list. Rows open the web page on this tab's stack.
 */
export const SECTIONS: { title?: string; rows: Row[] }[] = [
  {
    rows: [
      {
        title: "Queue",
        path: "/queue",
        icon: "text.line.first.and.arrowtriangle.forward",
      },
      { title: "Saved", path: "/saved", icon: "bookmark" },
      { title: "Favorites", path: "/favorites", icon: "star" },
      { title: "Playlists", path: "/playlists", icon: "music.note.list" },
      { title: "History", path: "/history", icon: "clock.arrow.circlepath" },
    ],
  },
  {
    title: "Explore",
    rows: [
      { title: "Recommended", path: "/recommended", icon: "sparkles" },
      { title: "Live", path: "/live", icon: "dot.radiowaves.left.and.right" },
      { title: "Shorts", path: "/shorts", icon: "play.rectangle.on.rectangle" },
    ],
  },
  {
    rows: [
      { title: "Settings", route: "/library/settings", icon: "gearshape" },
      { title: "Algorithm", path: "/dashboard", icon: "slider.horizontal.3" },
    ],
  },
];

/** Opens a Library row: its web page on this tab's stack, or its native screen. */
export function openRow(row: Row) {
  if (row.route) router.push(row.route);
  else
    router.push({
      pathname: "/library/page",
      params: { path: row.path, title: row.title },
    });
}
