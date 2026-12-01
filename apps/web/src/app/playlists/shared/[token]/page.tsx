import { SharedPlaylistClient } from "@/components/playlists/shared-playlist-client";

/**
 * A playlist its owner shared by link. Public on purpose: anyone with the
 * link can see it, signed in or not (the token is the permission).
 */
export default async function SharedPlaylistPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  return (
    <main className="ot-page space-y-6">
      <SharedPlaylistClient token={token} />
    </main>
  );
}
