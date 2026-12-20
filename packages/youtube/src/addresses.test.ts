import { describe, expect, it } from "vitest";
import { parseIPv6Prefix, rotatingAddressPolicy } from "./addresses.ts";

describe("parseIPv6Prefix", () => {
  it("parses a compressed prefix and masks host bits", () => {
    expect(parseIPv6Prefix("2a02:a45d:15fe:10::/64")).toEqual({
      network: 0x2a02a45d15fe00100000000000000000n,
      bits: 64,
    });
  });

  it("parses a full-form prefix and a short host part", () => {
    expect(parseIPv6Prefix("2001:0DB8:0:0:0:0:0:0/48")?.network).toBe(
      0x20010db8000000000000000000000000n,
    );
    expect(parseIPv6Prefix("2001:db8::1/64")?.network).toBe(
      0x20010db8000000000000000000000000n,
    );
  });

  it("refuses junk, bad lengths and triple colons", () => {
    expect(parseIPv6Prefix("nope")).toBeUndefined();
    expect(parseIPv6Prefix("2001:db8::/33")).toBeUndefined();
    expect(parseIPv6Prefix("2001:db8::/128")).toBeUndefined();
    expect(parseIPv6Prefix("2001:db8::::/64")).toBeUndefined();
    expect(parseIPv6Prefix("2001:db8::1:1:1:1:1:1:1/64")).toBeUndefined();
  });
});

describe("rotatingAddressPolicy", () => {
  it("hands out distinct addresses inside the prefix, never low infrastructure ids", () => {
    const policy = rotatingAddressPolicy({ prefix: "2001:db8::/64" });
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) {
      const address = policy.next();
      if (!address) throw new Error("policy returned no address");
      expect(address).toMatch(/^2001:db8:/);
      const host = BigInt(`0x${address.split(":").slice(2).join("")}`);
      expect(host).toBeGreaterThanOrEqual(0x1000n);
      seen.add(address);
    }
    expect(seen.size).toBeGreaterThan(190); // random, but effectively never repeats
  });

  it("does not hand the same address to two consecutive sessions", () => {
    const policy = rotatingAddressPolicy({ prefix: "2001:db8::/64" });
    expect(policy.next()).not.toBe(policy.next());
  });

  it("retires flagged addresses for the cooldown, then serves them again", () => {
    let t = 0;
    const policy = rotatingAddressPolicy({
      prefix: "2001:db8::/114",
      cooldownMs: 1_000,
      now: () => t,
    });
    // Flag every address the policy can draw (14 host bits, ids 0x1000..0x3fff).
    for (let i = 0x1000; i < 0x4000; i++)
      policy.flag(`2001:db8::${i.toString(16)}`);
    expect(policy.next()).toBeUndefined(); // every draw was flagged
    t = 1_001;
    expect(policy.next()).toMatch(/^2001:db8:/); // the cooldown ran out
  });

  it("ignores flags for addresses outside the prefix or not IPv6", () => {
    const policy = rotatingAddressPolicy({ prefix: "2001:db8::/64" });
    policy.flag("10.0.0.1");
    policy.flag("2001:db9::8000:0:0:1");
    policy.flag(undefined);
    const address = policy.next();
    expect(address).toMatch(/^2001:db8:/);
  });

  it("refuses to rotate in a prefix too small for its floor", () => {
    expect(() => rotatingAddressPolicy({ prefix: "2001:db8::/126" })).toThrow();
  });
});
