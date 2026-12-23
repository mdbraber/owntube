import { isIP } from "node:net";
import { Agent, type Dispatcher, ProxyAgent } from "undici";

/**
 * The single way out to YouTube. Every request the gateway sends goes through
 * an `Egress`, so the source address, proxy and timeouts are decided in one
 * place. Callers keep `redirect` and `signal` (they are passed through, not
 * dropped).
 */
export interface Egress {
  /** `fetch` that leaves from `localAddress` (or the default route when omitted). */
  fetch(localAddress?: string): typeof globalThis.fetch;
  close(): Promise<void>;
}

export interface EgressOptions {
  /** `http://host:port` of an outbound proxy; local addresses are then ignored. */
  proxyUrl?: string;
  /** Connect timeout and idle-body timeout per request. */
  timeoutMs?: number;
  /** Agents (one per local address) kept for reuse before the least recently used is closed. */
  maxAgents?: number;
}

/**
 * Room for YouTube's response headers. undici stops at 16 KiB; since
 * 2026-12 youtube.com's pages carry a 13 KB `connection-allowlist-report-only`
 * header (about 18.5 KB in all), and session starts failed with
 * `UND_ERR_HEADERS_OVERFLOW`.
 */
const MAX_HEADER_SIZE = 256 * 1024;

export function createEgress(options: EgressOptions = {}): Egress {
  const timeout = options.timeoutMs ?? 15_000;
  const maxAgents = options.maxAgents ?? 64;
  const proxy = options.proxyUrl
    ? new ProxyAgent({
        uri: options.proxyUrl,
        connectTimeout: timeout,
        bodyTimeout: timeout,
        headersTimeout: timeout,
        maxHeaderSize: MAX_HEADER_SIZE,
      })
    : undefined;
  // Insertion order doubles as recency: a hit is re-inserted at the end.
  const agents = new Map<string, Agent>();

  function dispatcherFor(localAddress: string | undefined): Dispatcher {
    if (proxy) return proxy;
    const key = localAddress ?? "";
    const existing = agents.get(key);
    if (existing) {
      agents.delete(key);
      agents.set(key, existing);
      return existing;
    }
    const agent = new Agent({
      // The family has to follow the source address: without it a host with both
      // A and AAAA records is reached over IPv6 even from an IPv4 source (seen 2026-11-26).
      connect: {
        timeout,
        ...(localAddress
          ? { localAddress, family: isIP(localAddress) === 6 ? 6 : 4 }
          : {}),
      },
      bodyTimeout: timeout,
      headersTimeout: timeout,
      maxHeaderSize: MAX_HEADER_SIZE,
    });
    agents.set(key, agent);
    if (agents.size > maxAgents) {
      const [oldestKey, oldest] = agents.entries().next().value as [
        string,
        Agent,
      ];
      agents.delete(oldestKey);
      void oldest.close();
    }
    return agent;
  }

  return {
    fetch(localAddress) {
      // The agent is looked up per request, not once: a `fetch` held for the
      // process's life (images, PO tokens) would otherwise keep an agent that
      // newer addresses pushed out and closed, and every request would fail.
      // Node's fetch is undici's; it takes the dispatcher from the init.
      return (input, init) =>
        globalThis.fetch(input, {
          ...init,
          dispatcher: dispatcherFor(localAddress),
        });
    },
    async close() {
      await Promise.all([...agents.values()].map((a) => a.close()));
      agents.clear();
      await proxy?.close();
    },
  };
}
