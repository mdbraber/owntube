import type { KidsAge } from "@owntube/contracts/model";
import bcrypt from "bcrypt";
import { eq, inArray } from "drizzle-orm";
import type { AppDb } from "@/server/db/client";
import { kidsSettings, kidsVideos } from "@/server/db/schema";

/** Kids mode's settings for one account, as the parent sets them. */
export type KidsSettings = {
  /** Whether a parent PIN is set: Kids mode can't be locked without one. */
  hasPin: boolean;
  age: KidsAge;
  /** YouTube Kids' language ("nl") and country ("NL"); null: automatic. */
  language: string | null;
  country: string | null;
  searchEnabled: boolean;
  blockedChannels: BlockedChannel[];
};

export type BlockedChannel = { channelId: string; name: string };

const AGES: readonly KidsAge[] = ["preschool", "younger", "older"];

export const PIN_PATTERN = /^\d{4}$/;

function parseBlocked(json: string): BlockedChannel[] {
  try {
    const parsed = JSON.parse(json) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter(
          (x): x is BlockedChannel =>
            Boolean(x) &&
            typeof x === "object" &&
            typeof (x as BlockedChannel).channelId === "string" &&
            typeof (x as BlockedChannel).name === "string",
        )
      : [];
  } catch {
    return [];
  }
}

export function getKidsSettings(db: AppDb, userId: number): KidsSettings {
  const row = db
    .select()
    .from(kidsSettings)
    .where(eq(kidsSettings.userId, userId))
    .limit(1)
    .all()[0];
  return {
    hasPin: Boolean(row?.pinHash),
    age: AGES.includes(row?.age as KidsAge) ? (row?.age as KidsAge) : "younger",
    language: row?.language ?? null,
    country: row?.country ?? null,
    searchEnabled: row ? row.searchEnabled === 1 : true,
    blockedChannels: row ? parseBlocked(row.blockedChannels) : [],
  };
}

export async function updateKidsSettings(
  db: AppDb,
  userId: number,
  patch: Partial<Omit<KidsSettings, "hasPin">> & { pin?: string },
): Promise<KidsSettings> {
  const current = getKidsSettings(db, userId);
  const values = {
    age: patch.age ?? current.age,
    language: patch.language !== undefined ? patch.language : current.language,
    country: patch.country !== undefined ? patch.country : current.country,
    searchEnabled: (patch.searchEnabled ?? current.searchEnabled) ? 1 : 0,
    blockedChannels: JSON.stringify(
      [
        ...new Map(
          (patch.blockedChannels ?? current.blockedChannels).map((c) => [
            c.channelId,
            c,
          ]),
        ).values(),
      ].slice(0, 500),
    ),
    updatedAt: Date.now(),
    ...(patch.pin ? { pinHash: await bcrypt.hash(patch.pin, 10) } : {}),
  };
  db.insert(kidsSettings)
    .values({ userId, ...values })
    .onConflictDoUpdate({ target: kidsSettings.userId, set: values })
    .run();
  return getKidsSettings(db, userId);
}

/*
 * PIN attempts: four digits are quickly guessed, so after five wrong ones the
 * account's PIN is refused for a while, right or wrong.
 */
const PIN_WINDOW_MS = 5 * 60_000;
const PIN_MAX_FAILURES = 5;
const pinFailures = new Map<number, { since: number; count: number }>();

export function pinLockedFor(userId: number, now = Date.now()): number {
  const entry = pinFailures.get(userId);
  if (!entry || now - entry.since >= PIN_WINDOW_MS) return 0;
  return entry.count >= PIN_MAX_FAILURES
    ? entry.since + PIN_WINDOW_MS - now
    : 0;
}

export async function verifyKidsPin(
  db: AppDb,
  userId: number,
  pin: string,
): Promise<boolean> {
  if (!PIN_PATTERN.test(pin) || pinLockedFor(userId) > 0) return false;
  const row = db
    .select({ pinHash: kidsSettings.pinHash })
    .from(kidsSettings)
    .where(eq(kidsSettings.userId, userId))
    .limit(1)
    .all()[0];
  const ok = row?.pinHash ? await bcrypt.compare(pin, row.pinHash) : false;
  if (ok) {
    pinFailures.delete(userId);
    return true;
  }
  const now = Date.now();
  const entry = pinFailures.get(userId);
  if (!entry || now - entry.since >= PIN_WINDOW_MS)
    pinFailures.set(userId, { since: now, count: 1 });
  else entry.count += 1;
  return false;
}

export function resetPinFailuresForTests(): void {
  pinFailures.clear();
}

/** Notes videos YouTube Kids listed, so they may play in Kids mode. */
export function recordKidsVideos(
  db: AppDb,
  videos: ReadonlyArray<{ videoId: string; channelId?: string | null }>,
): void {
  if (videos.length === 0) return;
  const now = Date.now();
  db.transaction((tx) => {
    for (const v of videos) {
      tx.insert(kidsVideos)
        .values({
          videoId: v.videoId,
          channelId: v.channelId ?? null,
          seenAt: now,
        })
        .onConflictDoUpdate({
          target: kidsVideos.videoId,
          set: { seenAt: now },
        })
        .run();
    }
  });
}

/** Whether YouTube Kids has listed this video (and so it may play in Kids mode). */
export function isKidsVideo(db: AppDb, videoId: string): boolean {
  return (
    db
      .select({ videoId: kidsVideos.videoId })
      .from(kidsVideos)
      .where(inArray(kidsVideos.videoId, [videoId]))
      .limit(1)
      .all().length > 0
  );
}
