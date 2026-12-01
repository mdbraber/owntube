import { notFound } from "next/navigation";
import { MusicMoodClient } from "@/components/music/music-moods";

/** A mood or genre; `?t=` carries its name (YouTube Music's page has no title of its own). */
export default async function MusicMoodPage({
  params,
  searchParams,
}: {
  params: Promise<{ params: string }>;
  searchParams: Promise<{ t?: string | string[] }>;
}) {
  const { params: moodParams } = await params;
  const { t } = await searchParams;
  if (!/^[A-Za-z0-9_-]{4,200}$/.test(moodParams)) notFound();
  const title = (Array.isArray(t) ? t[0] : t)?.trim().slice(0, 80) || "Music";
  return (
    <div className="space-y-6">
      <h1 className="m-0 font-bold text-3xl tracking-tight">{title}</h1>
      <MusicMoodClient params={moodParams} />
    </div>
  );
}
