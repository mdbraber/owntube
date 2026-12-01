import type { Metadata } from "next";
import { KidsSearchClient } from "@/components/kids/kids-search-client";

export const metadata: Metadata = { title: "Kids · Search" };

export default async function KidsSearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>;
}) {
  const { q } = await searchParams;
  const query = (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 200) ?? "";
  return <KidsSearchClient q={query} />;
}
