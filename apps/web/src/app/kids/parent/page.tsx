import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { KidsParentClient } from "@/components/kids/kids-parent-client";
import { auth } from "@/server/auth";

export const metadata: Metadata = { title: "Kids · Parent settings" };

/** The parent's settings for Kids mode; never shown in Kids mode itself. */
export default async function KidsParentPage() {
  const session = await auth();
  if (!session?.user?.id) redirect("/login");
  if (session.kids) redirect("/kids");
  return <KidsParentClient />;
}
