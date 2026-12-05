import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { compressText } from "./compress.js";
import { mediaCors } from "./cors.js";

function app() {
  const a = new Hono();
  a.use("/media/*", mediaCors());
  a.use("/media/*", compressText());
  a.get("/media/s/x/p/v135.m3u8", (c) =>
    c.body("#EXTM3U\n", 200, {
      "content-type": "application/vnd.apple.mpegurl",
    }),
  );
  a.get("/media/s/x/t/v135", (c) =>
    c.body("bytes", 206, {
      "content-type": "video/mp4",
      "content-range": "bytes 0-4/100",
    }),
  );
  return a;
}

const fromReceiver = { headers: { origin: "https://www.gstatic.com" } };

describe("mediaCors", () => {
  it("lets a Cast receiver read a playlist", async () => {
    const res = await app().request("/media/s/x/p/v135.m3u8", fromReceiver);
    expect(res.status).toBe(200);
    expect(res.headers.get("access-control-allow-origin")).toBe("*");
  });

  it("exposes the range headers of a segment", async () => {
    const res = await app().request("/media/s/x/t/v135", fromReceiver);
    expect(res.headers.get("access-control-expose-headers")).toMatch(
      /Content-Range/,
    );
  });

  it("answers the preflight for a ranged request", async () => {
    const res = await app().request("/media/s/x/t/v135", {
      method: "OPTIONS",
      headers: {
        origin: "https://www.gstatic.com",
        "access-control-request-method": "GET",
        "access-control-request-headers": "range",
      },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-headers")).toMatch(/Range/i);
    expect(res.headers.get("access-control-allow-methods")).toMatch(/GET/);
  });
});
