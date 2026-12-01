import type { Metadata } from "next";
import { KidsHomeClient } from "@/components/kids/kids-home-client";

export const metadata: Metadata = { title: "Kids" };

/** Kids mode's home screen (YouTube Kids). */
export default function KidsPage() {
  return <KidsHomeClient />;
}
