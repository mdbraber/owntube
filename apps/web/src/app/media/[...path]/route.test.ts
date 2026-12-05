import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { gzipSync } from "node:zlib";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** A long playlist: well past the gateway's 1 KB gzip threshold. */
const PLAYLIST = `#EXTM3U\n${"#EXTINF:20.0,\n/media/s/x/t/v135\n".repeat(200)}#EXT-X-ENDLIST\n`;

let server: Server;
let gzipAlways = false;
let seenEncoding: string | undefined;

beforeAll(async () => {
  // Stands in for the gateway: gzips for clients that ask for gzip (as its
  // compressText() does), or always, to check the route copes regardless.
  server = createServer((req, res) => {
    seenEncoding = req.headers["accept-encoding"];
    const wantsGzip = gzipAlways || /\bgzip\b/.test(seenEncoding ?? "");
    const body = wantsGzip ? gzipSync(PLAYLIST) : Buffer.from(PLAYLIST);
    res.writeHead(200, {
      "content-type": "application/vnd.apple.mpegurl",
      "content-length": String(body.byteLength),
      ...(wantsGzip ? { "content-encoding": "gzip" } : {}),
    });
    res.end(body);
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const { port } = server.address() as AddressInfo;
  vi.doMock("@/server/gateway/config", () => ({
    gatewayConfig: () => ({ url: `http://127.0.0.1:${port}` }),
  }));
});

afterAll(() => {
  server.close();
  vi.doUnmock("@/server/gateway/config");
});

async function get() {
  const { GET } = await import("./route");
  return GET(
    new Request("http://app.test/media/s/x/p/v135.m3u8", {
      headers: { "accept-encoding": "gzip, deflate, br" },
    }),
  );
}

describe("/media forwarding", () => {
  it("asks the gateway for plain bytes, so its length is the body's", async () => {
    gzipAlways = false;
    const res = await get();
    expect(seenEncoding).toBe("identity");
    const body = await res.text();
    expect(body).toBe(PLAYLIST);
    expect(res.headers.get("content-length")).toBe(
      String(Buffer.byteLength(PLAYLIST)),
    );
  });

  it("drops the length of a body the gateway encoded anyway", async () => {
    gzipAlways = true;
    const res = await get();
    expect(res.headers.get("content-length")).toBeNull();
    expect(await res.text()).toBe(PLAYLIST);
  });
});
