"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { noteRoute } from "@/lib/in-app-back";

/** Feeds route changes to lib/in-app-back (see there). */
export function InAppHistorySync() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  useEffect(() => {
    noteRoute(search ? `${pathname}?${search}` : pathname);
  }, [pathname, search]);
  return null;
}
