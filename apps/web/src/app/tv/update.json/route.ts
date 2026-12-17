import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  tvChannelOf,
  tvReleasesDir,
  updateFileFor,
} from "@/server/tv/releases";

/**
 * A TV app's update check: the newest release's metadata for its channel
 * (`?channel=kids|music`; none is OwnTube itself), as published in
 * `<tv releases dir>/update.json`, `update-kids.json` or `update-music.json`
 * — `{ version, versionCode, apkUrl, notes? }`, with `apkUrl` usually
 * `/tv/download/<file>.apk`. 404 when nothing is published, which the TV
 * reads as "no update".
 */
export async function GET(request: Request): Promise<Response> {
  const channel = tvChannelOf(new URL(request.url).searchParams.get("channel"));
  if (!channel) return new Response("no such channel", { status: 404 });
  try {
    const raw = await readFile(
      path.join(tvReleasesDir(), updateFileFor(channel)),
      "utf8",
    );
    const release = JSON.parse(raw) as unknown;
    return Response.json(release, {
      headers: { "cache-control": "no-store" },
    });
  } catch {
    return new Response("no TV release published", { status: 404 });
  }
}
