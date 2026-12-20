import { isIP } from "node:net";
import type { AddressPolicy } from "./session.ts";

/**
 * A rotating source-address policy for an IPv6 prefix the host may bind any
 * address of (a routed prefix, or an on-link /64 whose neighbour solicitations
 * something answers — see the deployment docs).
 *
 * YouTube judges a visitor and its address together, and bot checks stick to
 * the address: a static one keeps drawing them until the wall closes (2026-12:
 * warm-cache sweeps refused for a minute at a time, fifteen minutes apart).
 * A /64 holds 2^64 addresses, so every new session can leave from one YouTube
 * has never seen, and an address YouTube has flagged is simply retired for a
 * cooldown. All requests of one session keep leaving from its address —
 * stream URLs stay locked to the IP that asked for them.
 */

export interface RotatingAddressOptions {
  /** The IPv6 prefix to rotate in, e.g. `2a02:a45d:15fe:10::/64`. */
  prefix: string;
  /** How long a flagged address stays retired (default 1 h). */
  cooldownMs?: number;
  now?: () => number;
}

/** The lowest interface id a rotation may hand out; below live routers and the host's own static addresses. */
const MIN_HOST_BITS = 0x1000n;

export function parseIPv6Prefix(
  value: string,
): { network: bigint; bits: number } | undefined {
  const match = /^([0-9A-Fa-f:]+)\/(\d{1,3})$/.exec(value.trim());
  if (!match || !match[1] || !match[2]) return undefined;
  const bits = Number(match[2]);
  if (bits < 48 || bits > 126) return undefined;
  const address = parseIPv6Address(match[1]);
  if (address === undefined) return undefined;
  const hostBits = 128n - BigInt(bits);
  return { network: address & ~((1n << hostBits) - 1n), bits };
}

/** An IPv6 address (compressed or full) as its 128-bit integer. */
export function parseIPv6Address(address: string): bigint | undefined {
  const halves = address.split("::");
  if (halves.length > 2) return undefined;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves[1] !== undefined && halves[1] ? halves[1].split(":") : [];
  if (halves[1] === undefined && head.length !== 8) return undefined;
  if (
    head.some((g) => !g || g.length > 4) ||
    tail.some((g) => !g || g.length > 4)
  )
    return undefined;
  if (head.length + tail.length > 8) return undefined;
  const fill =
    halves[1] === undefined
      ? []
      : Array(8 - head.length - tail.length).fill("0");
  const groups = [...head, ...fill, ...tail];
  let value = 0n;
  for (const group of groups)
    value = (value << 16n) | BigInt(parseInt(group, 16));
  return value;
}

/** One address of the prefix, chosen at random (never the prefix's base or the low infrastructure ids). */
function randomAddress(network: bigint, bits: number): string {
  const space = 1n << BigInt(128 - bits);
  const floor = space > MIN_HOST_BITS * 2n ? MIN_HOST_BITS : space / 2n;
  const host =
    floor + BigInt(Math.floor(Math.random() * Number(space - floor)));
  return formatIPv6((network | host) & 0xffffffffffffffffffffffffffffffffn);
}

function formatIPv6(value: bigint): string {
  const groups: string[] = [];
  for (let i = 7; i >= 0; i--) {
    groups.push(((value >> BigInt(i * 16)) & 0xffffn).toString(16));
  }
  return groups.join(":");
}

/**
 * A source address per new session, from `prefix`; bot-checked addresses are
 * retired for the cooldown. Returns the addresses' text form — undici's
 * `connect.localAddress` takes it, and binds it without the address being
 * assigned to an interface when the OS routes it as local.
 */
export function rotatingAddressPolicy(
  options: RotatingAddressOptions,
): AddressPolicy {
  const parsed = parseIPv6Prefix(options.prefix);
  if (!parsed) throw new Error(`invalid IPv6 prefix: ${options.prefix}`);
  const { network, bits } = parsed;
  const hostBits = 128 - bits;
  if (hostBits < 14)
    throw new Error(
      `IPv6 prefix /${bits} is too small to rotate in; use /64 or a shorter one`,
    );
  const now = options.now ?? Date.now;
  const cooldownMs = options.cooldownMs ?? 60 * 60_000;
  /** Flagged address (128-bit value) -> when its cooldown ends. */
  const flagged = new Map<bigint, number>();

  function inPrefix(address: string | undefined): bigint | undefined {
    if (!address || isIP(address) !== 6) return undefined;
    const value = parseIPv6Address(address);
    if (value === undefined) return undefined;
    const hostMask = (1n << BigInt(128 - bits)) - 1n;
    return (value & ~hostMask) === network ? value : undefined;
  }

  return {
    next(): string | undefined {
      // Sweep only when the cooldown map grows; 2^64 needs no other reaping.
      if (flagged.size > 1_000) {
        for (const [value, until] of flagged)
          if (now() >= until) flagged.delete(value);
      }
      for (let attempt = 0; attempt < 8; attempt++) {
        const address = parseIPv6Address(randomAddress(network, bits));
        if (address === undefined || flagged.has(address)) continue;
        return formatIPv6(address);
      }
      return undefined; // every draw was flagged — leave the default route
    },
    flag(address): void {
      const value = inPrefix(address);
      if (value === undefined) return;
      flagged.set(value, now() + cooldownMs);
    },
  };
}
