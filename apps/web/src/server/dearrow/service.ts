import {
  DEARROW_HASH_PREFIX_LENGTH,
  type DeArrowBranding,
  pickDeArrowBranding,
} from "@/lib/dearrow";
import { logger } from "@/lib/logger";
import { hashPrefixForVideoId } from "@/lib/sponsorblock-hash";

const DEARROW_API_BASE = "https://sponsor.ajay.app";
const FETCH_TIMEOUT_MS = 8_000;
/** Votes move slowly; a few hours keeps a page's lookups local on revisits. */
const CACHE_TTL_MS = 3 * 60 * 60 * 1000;
/** Prefixes kept (of 65,536); each covers ~150 videos, most with no branding. */
const CACHE_MAX_PREFIXES = 2_000;

type PrefixBranding = ReadonlyMap<string, DeArrowBranding>;
type CacheEntry = { at: number; videos: PrefixBranding };

/** Insertion-ordered: re-set on read so the oldest key is the least recent. */
const cache = new Map<string, CacheEntry>();
const inFlight = new Map<string, Promise<PrefixBranding>>();

export function clearDeArrowCache(): void {
  cache.clear();
  inFlight.clear();
}

async function fetchPrefix(prefix: string): Promise<PrefixBranding> {
  const res = await fetch(`${DEARROW_API_BASE}/api/branding/${prefix}`, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { Accept: "application/json" },
  });
  if (res.status === 404) return new Map();
  if (!res.ok) throw new Error(`DeArrow API error: ${res.status}`);
  const data = (await res.json()) as unknown;
  const videos = new Map<string, DeArrowBranding>();
  if (!data || typeof data !== "object" || Array.isArray(data)) return videos;
  for (const [videoId, entry] of Object.entries(data)) {
    const branding = pickDeArrowBranding(entry);
    if (branding) videos.set(videoId, branding);
  }
  return videos;
}

function readCache(prefix: string, now: number): PrefixBranding | null {
  const hit = cache.get(prefix);
  if (!hit) return null;
  cache.delete(prefix);
  if (now - hit.at > CACHE_TTL_MS) return null;
  cache.set(prefix, hit);
  return hit.videos;
}

function writeCache(prefix: string, videos: PrefixBranding, now: number) {
  cache.delete(prefix);
  cache.set(prefix, { at: now, videos });
  while (cache.size > CACHE_MAX_PREFIXES) {
    const oldest = cache.keys().next().value;
    if (oldest === undefined) break;
    cache.delete(oldest);
  }
}

/** One prefix's branding: cached, or one shared request for concurrent callers. */
async function brandingForPrefix(
  prefix: string,
  now: () => number,
): Promise<PrefixBranding> {
  const cached = readCache(prefix, now());
  if (cached) return cached;
  const pending = inFlight.get(prefix);
  if (pending) return pending;
  const task = fetchPrefix(prefix)
    .then((videos) => {
      writeCache(prefix, videos, now());
      return videos;
    })
    .catch((err: unknown) => {
      // Not cached: the next page view tries again.
      logger.warn("dearrow lookup failed", {
        prefix,
        error: err instanceof Error ? err.message : String(err),
      });
      return new Map<string, DeArrowBranding>();
    })
    .finally(() => inFlight.delete(prefix));
  inFlight.set(prefix, task);
  return task;
}

/**
 * DeArrow branding for `videoIds`, keyed by video id; videos DeArrow changes
 * nothing for are left out. One request per distinct hash prefix.
 */
export async function getDeArrowBranding(
  videoIds: readonly string[],
  now: () => number = Date.now,
): Promise<Record<string, DeArrowBranding>> {
  const byPrefix = new Map<string, string[]>();
  for (const id of new Set(videoIds)) {
    const prefix = hashPrefixForVideoId(id, DEARROW_HASH_PREFIX_LENGTH);
    const ids = byPrefix.get(prefix) ?? [];
    ids.push(id);
    byPrefix.set(prefix, ids);
  }
  const out: Record<string, DeArrowBranding> = {};
  await Promise.all(
    [...byPrefix].map(async ([prefix, ids]) => {
      const videos = await brandingForPrefix(prefix, now);
      for (const id of ids) {
        const branding = videos.get(id);
        if (branding) out[id] = branding;
      }
    }),
  );
  return out;
}
