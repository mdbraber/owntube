"use server";

import { auth, unstable_update } from "@/server/auth";
import { getDb } from "@/server/db/client";
import { getKidsSettings, pinLockedFor } from "@/server/kids/settings";

export type KidsLockResult = { ok: true } | { ok: false; error: string };

/** Locks this browser's session in Kids mode (needs a parent PIN to be set). */
export async function enterKidsMode(): Promise<KidsLockResult> {
  const session = await auth();
  const userId = Number.parseInt(session?.user?.id ?? "", 10);
  if (!Number.isFinite(userId)) return { ok: false, error: "Sign in first." };
  if (!getKidsSettings(getDb(), userId).hasPin)
    return { ok: false, error: "Set a parent PIN first." };
  const next = await unstable_update({ kids: "enter" } as never);
  return next?.kids ? { ok: true } : { ok: false, error: "Couldn't lock." };
}

/** Unlocks with the parent PIN; the session token decides (server/kids/lock.ts). */
export async function exitKidsMode(pin: string): Promise<KidsLockResult> {
  const session = await auth();
  const userId = Number.parseInt(session?.user?.id ?? "", 10);
  if (!Number.isFinite(userId)) return { ok: false, error: "Sign in first." };
  if (!session?.kids) return { ok: true };
  const next = await unstable_update({ kids: "exit", pin } as never);
  if (next && !next.kids) return { ok: true };
  const wait = pinLockedFor(userId);
  return {
    ok: false,
    error:
      wait > 0
        ? `Too many tries. Try again in ${Math.ceil(wait / 60_000)} min.`
        : "Wrong PIN.",
  };
}
