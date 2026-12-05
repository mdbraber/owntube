import type { MiddlewareHandler } from "hono";
import { cors } from "hono/cors";

/**
 * Lets other origins read `/media/*`: a Cast receiver (Google's default media
 * receiver, a page on www.gstatic.com) loads the stream with XHR, which needs
 * CORS, and asks first (OPTIONS) because it sends a Range header. The media
 * URLs are signed and carry no cookies, so any origin may read them.
 */
export function mediaCors(): MiddlewareHandler {
  return cors({
    origin: "*",
    allowMethods: ["GET", "HEAD", "OPTIONS"],
    allowHeaders: ["Range"],
    exposeHeaders: ["Content-Length", "Content-Range", "Accept-Ranges"],
    maxAge: 86400,
  });
}
