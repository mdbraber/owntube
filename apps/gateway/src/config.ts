import { isPlaceholderSecret } from "@owntube/contracts/secrets";
import { z } from "zod";

/**
 * The gateway's whole configuration, read once at startup. Nothing else in
 * the gateway reads `process.env`.
 */
const configSchema = z.object({
  host: z.string().default("0.0.0.0"),
  port: z.coerce.number().int().min(1).max(65535).default(8080),
  shutdownGraceMs: z.coerce.number().int().min(0).default(10_000),
  /** HMAC key shared with whoever signs playback URLs (the web app). */
  signingKey: z
    .string()
    .min(32, "GATEWAY_SIGNING_KEY must be at least 32 characters"),
  /**
   * `auto`: byte ranges, stepping down to SABR when YouTube refuses them;
   * `sabr`: SABR from the start (for when YouTube has closed byte ranges).
   */
  transport: z.enum(["auto", "sabr"]).default("auto"),
  /**
   * Mint PO tokens (BotGuard in JSDOM, no browser) for WEB's player requests
   * and its SABR streams, bound to the video. Without them WEB's SABR sends
   * about a minute of video and then stops (2026-12-02).
   */
  poTokens: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),
  /**
   * Which address family YouTube traffic leaves over. `auto` follows the
   * host's preference (IPv6 where it has it); on naggon on 2026-11-26 the IPv6
   * /64 drew bot checks that IPv4 did not.
   */
  egressFamily: z.enum(["auto", "ipv4", "ipv6"]).default("auto"),
  /**
   * Rotate session source addresses inside this IPv6 prefix (e.g. the host's
   * own /64): every new session leaves from an address YouTube has not seen,
   * and one a bot check lands on is retired for an hour. The prefix must be
   * bindable from the gateway (routed to it, or local-routed in its netns);
   * without it sessions leave from `egressFamily`'s single address.
   */
  egressRotatePrefix: z
    .string()
    .regex(/^[0-9A-Fa-f:]+\/(\d{1,3})$/)
    .optional(),
  /** Where the image cache lives. */
  cacheDir: z.string().default("data/cache"),
  /** Image cache size kept by the hourly prune. */
  imageCacheMaxBytes: z.coerce
    .number()
    .int()
    .positive()
    .default(1024 * 1024 * 1024),
  /** Optional outbound proxy for all YouTube traffic. */
  proxyUrl: z.string().url().optional(),
});

export type Config = z.infer<typeof configSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const parsed = configSchema.safeParse({
    host: env.GATEWAY_HOST || undefined,
    port: env.GATEWAY_PORT || undefined,
    shutdownGraceMs: env.GATEWAY_SHUTDOWN_GRACE_MS || undefined,
    signingKey: env.GATEWAY_SIGNING_KEY,
    transport: env.GATEWAY_TRANSPORT || undefined,
    egressFamily: env.GATEWAY_EGRESS_FAMILY || undefined,
    egressRotatePrefix: env.GATEWAY_EGRESS_ROTATE_PREFIX || undefined,
    poTokens: env.GATEWAY_PO_TOKENS || undefined,
    cacheDir: env.GATEWAY_CACHE_DIR || undefined,
    imageCacheMaxBytes: env.GATEWAY_IMAGE_CACHE_MAX_BYTES || undefined,
    proxyUrl: env.GATEWAY_PROXY_URL || undefined,
  });
  if (!parsed.success) {
    throw new Error(
      `Invalid gateway configuration: ${z.prettifyError(parsed.error)}`,
    );
  }
  // The example env files' placeholders pass the length check; a production
  // gateway must not run on a publicly known key. Development may.
  if (
    env.NODE_ENV === "production" &&
    isPlaceholderSecret(parsed.data.signingKey)
  ) {
    throw new Error(
      "Invalid gateway configuration: GATEWAY_SIGNING_KEY is still the example placeholder; generate one with `openssl rand -base64 48`",
    );
  }
  return parsed.data;
}
