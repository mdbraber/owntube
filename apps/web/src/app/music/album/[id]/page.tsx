import { notFound } from "next/navigation";
import { MusicCollectionClient } from "@/components/music/music-collection-client";

export default async function MusicAlbumPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!/^MPREb_[A-Za-z0-9_-]{5,40}$/.test(id)) notFound();
  return (
    <main className="ot-page space-y-6">
      <MusicCollectionClient kind="album" id={id} />
    </main>
  );
}
