import { gunzipSync } from "node:zlib";
import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { compressText } from "./compress.js";

const playlist = `#EXTM3U\n${"#EXTINF:5.111111,\n#EXT-X-BYTERANGE:70378@77393\n/media/s/x/t/v135\n".repeat(200)}`;

function app() {
  const a = new Hono();
  a.use("*", compressText());
  a.get("/p.m3u8", (c) =>
    c.body(playlist, 200, {
      "content-type": "application/vnd.apple.mpegurl",
      "cache-control": "private, max-age=3600",
    }),
  );
  a.get("/small.m3u8", (c) =>
    c.body("#EXTM3U\n", 200, {
      "content-type": "application/vnd.apple.mpegurl",
    }),
  );
  a.get("/seg", (c) => c.body(playlist, 200, { "content-type": "video/mp4" }));
  a.get("/missing.vtt", (c) =>
    c.body(playlist, 404, { "content-type": "text/vtt" }),
  );
  return a;
}

const gzipped = { headers: { "accept-encoding": "gzip, deflate, br" } };

describe("compressText", () => {
  it("gzips a playlist for a client that accepts gzip, keeping its other headers", async () => {
    const res = await app().request("/p.m3u8", gzipped);
    expect(res.status).toBe(200);
    expect(res.headers.get("content-encoding")).toBe("gzip");
    expect(res.headers.get("content-type")).toBe(
      "application/vnd.apple.mpegurl",
    );
    expect(res.headers.get("cache-control")).toBe("private, max-age=3600");
    expect(res.headers.get("vary")).toMatch(/Accept-Encoding/i);
    const zipped = Buffer.from(await res.arrayBuffer());
    expect(Number(res.headers.get("content-length"))).toBe(zipped.byteLength);
    expect(zipped.byteLength).toBeLessThan(playlist.length / 10);
    expect(gunzipSync(zipped).toString()).toBe(playlist);
  });

  it("leaves the playlist plain for a client without gzip", async () => {
    const res = await app().request("/p.m3u8");
    expect(res.headers.get("content-encoding")).toBeNull();
    expect(await res.text()).toBe(playlist);
  });

  it("skips tiny bodies, media bytes and errors", async () => {
    const small = await app().request("/small.m3u8", gzipped);
    expect(small.headers.get("content-encoding")).toBeNull();
    expect(await small.text()).toBe("#EXTM3U\n");
    const seg = await app().request("/seg", gzipped);
    expect(seg.headers.get("content-encoding")).toBeNull();
    const missing = await app().request("/missing.vtt", gzipped);
    expect(missing.status).toBe(404);
    expect(missing.headers.get("content-encoding")).toBeNull();
  });
});
