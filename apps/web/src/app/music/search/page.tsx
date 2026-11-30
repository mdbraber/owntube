import { PageHeader } from "@/components/layout/page-header";
import { MusicSearchBox } from "@/components/music/music-search-box";
import { MusicSearchClient } from "@/components/music/music-search-client";

export default async function MusicSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim() ?? "";
  return (
    <main className="ot-page space-y-6">
      <PageHeader title="Music" />
      <MusicSearchBox key={query} initial={query} />
      {query ? <MusicSearchClient q={query} /> : null}
    </main>
  );
}
