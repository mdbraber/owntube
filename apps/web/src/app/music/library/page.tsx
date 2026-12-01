import type { Metadata } from "next";
import {
  LibraryPage,
  type LibraryTab,
} from "@/components/music-app/library-page";

export const metadata: Metadata = { title: "Library" };

const TABS: readonly LibraryTab[] = [
  "playlists",
  "songs",
  "albums",
  "artists",
  "history",
];

export default async function MusicLibraryPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string | string[] }>;
}) {
  const { tab } = await searchParams;
  const t = (Array.isArray(tab) ? tab[0] : tab) as LibraryTab | undefined;
  return <LibraryPage tab={t && TABS.includes(t) ? t : "playlists"} />;
}
