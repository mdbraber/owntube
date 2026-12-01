import { notFound } from "next/navigation";
import { MusicArtistClient } from "@/components/music/music-artist-client";

export default async function MusicArtistPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^UC[A-Za-z0-9_-]{22}$/.test(id)) notFound();
  return (
    <div className="space-y-6">
      <MusicArtistClient channelId={id} />
    </div>
  );
}
