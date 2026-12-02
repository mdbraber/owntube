"use client";

import { usePathname } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { DeArrowBranding } from "@/lib/dearrow";
import { isKidsPath } from "@/lib/kids-routes";
import { isMusicPath } from "@/lib/music-routes";
import { trpc } from "@/trpc/react";

/** Ids per `dearrow.branding` request (the procedure's input cap). */
const CHUNK = 100;
/** Titles mounting in one render settle within this; then one request. */
const FLUSH_MS = 30;

type DeArrowValue = {
  enabled: boolean;
  register: (videoId: string) => void;
  branding: ReadonlyMap<string, DeArrowBranding>;
};

const DeArrowContext = createContext<DeArrowValue>({
  enabled: false,
  register: () => {},
  branding: new Map(),
});

/**
 * DeArrow titles for video cards without a query per card: each title
 * registers its id, and the ids that mount together (a page, the next
 * infinite-scroll page) are looked up as one `dearrow.branding` batch. Off
 * unless the signed-in user turned it on; never in Kids or Music.
 */
export function DeArrowProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname() ?? "";
  const authed = trpc.auth.session.useQuery().data?.authed ?? false;
  const { data: settings } = trpc.settings.get.useQuery(undefined, {
    enabled: authed,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const enabled =
    authed &&
    settings?.deArrowEnabled === true &&
    !isKidsPath(pathname) &&
    !isMusicPath(pathname);

  const [batches, setBatches] = useState<string[][]>([]);
  const known = useRef(new Set<string>());
  const pending = useRef(new Set<string>());
  const timer = useRef<number | null>(null);

  const flush = useCallback(() => {
    timer.current = null;
    const ids = [...pending.current].sort();
    pending.current.clear();
    if (ids.length === 0) return;
    const next: string[][] = [];
    for (let i = 0; i < ids.length; i += CHUNK) {
      next.push(ids.slice(i, i + CHUNK));
    }
    setBatches((prev) => [...prev, ...next]);
  }, []);

  const register = useCallback(
    (videoId: string) => {
      if (known.current.has(videoId)) return;
      known.current.add(videoId);
      pending.current.add(videoId);
      if (timer.current === null) {
        timer.current = window.setTimeout(flush, FLUSH_MS);
      }
    },
    [flush],
  );

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const results = trpc.useQueries((t) =>
    batches.map((videoIds) =>
      t.dearrow.branding(
        { videoIds },
        { enabled, staleTime: 60 * 60_000, retry: false },
      ),
    ),
  );

  const dataKey = results.map((r) => r.dataUpdatedAt).join(",");
  // biome-ignore lint/correctness/useExhaustiveDependencies: dataKey tracks results
  const branding = useMemo(() => {
    const map = new Map<string, DeArrowBranding>();
    for (const r of results) {
      for (const [id, b] of Object.entries(r.data ?? {})) map.set(id, b);
    }
    return map;
  }, [dataKey]);

  const value = useMemo(
    () => ({ enabled, register, branding }),
    [enabled, register, branding],
  );
  return (
    <DeArrowContext.Provider value={value}>{children}</DeArrowContext.Provider>
  );
}

/**
 * The title to show for a video: DeArrow's when it's on and has one, else
 * `title`. `original` is the uploader's title when it was replaced.
 */
export function useDeArrowTitle(
  videoId: string | undefined,
  title: string,
): { title: string; original: string | null } {
  const { enabled, register, branding } = useContext(DeArrowContext);
  useEffect(() => {
    if (enabled && videoId) register(videoId);
  }, [enabled, register, videoId]);
  const replacement =
    enabled && videoId ? branding.get(videoId)?.title : undefined;
  return replacement && replacement !== title
    ? { title: replacement, original: title }
    : { title, original: null };
}

/** DeArrow's frame server, through the gateway's image route (the browser never contacts DeArrow). */
export function deArrowThumbnailUrl(videoId: string, time: number): string {
  const q = new URLSearchParams({ videoID: videoId, time: String(time) });
  return `/media/img/dearrow/api/v1/getThumbnail?${q}`;
}

/**
 * The community thumbnail for a video when DeArrow is on and has one: a
 * frame of the video at the chosen time. Undefined otherwise.
 */
export function useDeArrowThumbnail(
  videoId: string | undefined,
): string | undefined {
  const { enabled, register, branding } = useContext(DeArrowContext);
  useEffect(() => {
    if (enabled && videoId) register(videoId);
  }, [enabled, register, videoId]);
  const time =
    enabled && videoId ? branding.get(videoId)?.thumbnailTime : undefined;
  return videoId && time !== undefined
    ? deArrowThumbnailUrl(videoId, time)
    : undefined;
}

/**
 * A video title as text, DeArrow's when available; the uploader's original
 * stays reachable as the tooltip.
 */
export function DeArrowTitle({
  videoId,
  title,
}: {
  videoId?: string;
  title: string;
}) {
  const shown = useDeArrowTitle(videoId, title);
  if (shown.original === null) return <>{shown.title}</>;
  return <span title={`Original title: ${shown.original}`}>{shown.title}</span>;
}
