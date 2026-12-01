import { type AppDb, getDb } from "@/server/db/client";
import { getKidsSettings, verifyKidsPin } from "@/server/kids/settings";

/**
 * What a session-token update asks of Kids mode. The browser can send any
 * update (`POST /api/auth/session`), so the answer is decided here: entering
 * needs a PIN to exist (else nothing could unlock), leaving needs the PIN.
 */
export type KidsLockRequest = { kids: "enter" } | { kids: "exit"; pin: string };

export async function nextKidsLock(
  userId: number,
  locked: boolean,
  request: unknown,
  db: AppDb = getDb(),
): Promise<boolean> {
  if (!Number.isFinite(userId) || !request || typeof request !== "object")
    return locked;
  const r = request as { kids?: unknown; pin?: unknown };
  if (r.kids === "enter") return getKidsSettings(db, userId).hasPin || locked;
  if (r.kids === "exit" && locked && typeof r.pin === "string")
    return !(await verifyKidsPin(db, userId, r.pin));
  return locked;
}
