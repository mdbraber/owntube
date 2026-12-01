import { notFound } from "next/navigation";
import { OwnPlaylistClient } from "@/components/music-app/own-playlist-client";

/** One of your OwnTube playlists, played in the Music app. */
export default async function MusicOwnPlaylistPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const playlistId = Number.parseInt(id, 10);
  if (!Number.isInteger(playlistId) || playlistId <= 0) notFound();
  return <OwnPlaylistClient playlistId={playlistId} />;
}
