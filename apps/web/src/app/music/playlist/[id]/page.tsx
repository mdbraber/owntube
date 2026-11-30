import { notFound } from "next/navigation";
import { MusicCollectionClient } from "@/components/music/music-collection-client";

export default async function MusicPlaylistPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^[A-Za-z0-9_-]{2,64}$/.test(id)) notFound();
  return (
    <main className="ot-page space-y-6">
      <MusicCollectionClient kind="playlist" id={id} />
    </main>
  );
}
