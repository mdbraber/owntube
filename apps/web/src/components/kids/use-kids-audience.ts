"use client";

import { trpc } from "@/trpc/react";

/**
 * Whom YouTube Kids picks for now (age, language, country), checked again
 * whenever a Kids page opens: the lists take it into their query key, so a
 * change in parent settings (here or on another device) loads them again
 * rather than showing what was cached. Undefined until known.
 */
export function useKidsAudience(): string | undefined {
  return trpc.kids.status.useQuery(undefined, {
    staleTime: 0,
    refetchOnMount: "always",
  }).data?.audience;
}
