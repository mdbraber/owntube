import { promisify } from "node:util";
import { gzip as gzipCallback } from "node:zlib";
import type { MiddlewareHandler } from "hono";

const gzip = promisify(gzipCallback);

/**
 * Text responses worth compressing. Hono's own `compress()` skips HLS playlists
 * (`application/vnd.apple.mpegurl` is not on its list), and those are what grow
 * with a video's length: an 8-hour video's media playlist is ~570 KB of
 * near-identical byte-range lines (~40 KB gzipped), which iOS native HLS has to
 * fetch before it starts.
 */
const COMPRESSIBLE =
  /^\s*(?:application\/vnd\.apple\.mpegurl|application\/dash\+xml|text\/vtt)(?:[;\s]|$)/i;

/** Smaller bodies are not worth a gzip header. */
const MIN_BYTES = 1024;

/** Gzips playlist, manifest and caption responses for clients that accept it. */
export function compressText(): MiddlewareHandler {
  return async (c, next) => {
    await next();
    const res = c.res;
    if (
      res.status !== 200 ||
      !res.body ||
      c.req.method === "HEAD" ||
      res.headers.has("content-encoding") ||
      !COMPRESSIBLE.test(res.headers.get("content-type") ?? "") ||
      !/\bgzip\b/i.test(c.req.header("accept-encoding") ?? "")
    )
      return;
    const body = new Uint8Array(await res.arrayBuffer());
    // Hono copies the old response's headers onto a reassigned `c.res`, so the
    // headers are set after the assignment, as its own `compress()` does.
    if (body.byteLength < MIN_BYTES) {
      c.res = new Response(body, res);
      c.res.headers.append("vary", "Accept-Encoding");
      return;
    }
    const zipped = await gzip(body);
    c.res = new Response(zipped, res);
    c.res.headers.set("content-encoding", "gzip");
    c.res.headers.set("content-length", String(zipped.byteLength));
    c.res.headers.append("vary", "Accept-Encoding");
  };
}
