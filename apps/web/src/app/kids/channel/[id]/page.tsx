import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { KidsChannelClient } from "@/components/kids/kids-channel-client";

export const metadata: Metadata = { title: "Kids · Channel" };

export default async function KidsChannelPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const channelId = decodeURIComponent(id);
  if (!/^UC[A-Za-z0-9_-]{22}$/.test(channelId)) notFound();
  return <KidsChannelClient channelId={channelId} />;
}
