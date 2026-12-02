/**
 * Do our PO tokens pass YouTube's SABR attestation? Without a valid one,
 * WEB's SABR serves about the first minute of video and then answers with
 * status 3, so the probe pulls video from 5:00 on WEB with a video-bound
 * token and reports the first protection statuses and the bytes received,
 * replacing a turned-down minter as the gateway does.
 * (Audio-only pulls are no test: they get status 2 and a minute either way.)
 *
 *   pnpm --filter @owntube/youtube probe:potoken [videoId...]
 */
import { SabrStream } from "googlevideo/sabr-stream";
import { EnabledTrackTypes } from "googlevideo/utils";
import { Log } from "youtubei.js";
import { WEB } from "../src/clients.ts";
import { createEgress } from "../src/egress.ts";
import { requestPlayer } from "../src/player.ts";
import { PoTokenMinter } from "../src/potoken.ts";
import { sabrEndpoint } from "../src/sabr.ts";
import { SessionPool } from "../src/session.ts";

Log.setLevel(Log.Level.ERROR);
const videos = process.argv.slice(2).length
  ? process.argv.slice(2)
  : ["kvpiERwY4uc", "aqz-KE-bpKQ"];
const START_MS = 300_000;
const PULL_MS = 15_000;

const egress = createEgress();
const pool = new SessionPool({ egress });
const session = await pool.session();
const player = await pool.player();
const minter = new PoTokenMinter({
  fetch: session.fetch,
  userAgent: WEB.userAgent.replace(",gzip(gfe)", ""),
  log: console.log,
});

// About half of BotGuard minters come out turned down: up to 4 per video.
for (const videoId of videos)
  for (let attempt = 1; attempt <= 4; attempt++) {
    let t0 = Date.now();
    const token = await minter.mint(videoId);
    const mintMs = Date.now() - t0;
    const result = await requestPlayer(
      {
        videoId,
        identity: WEB,
        visitorData: session.visitorData,
        player,
        poToken: token,
      },
      session.fetch,
    );
    const e = sabrEndpoint(videoId, result.raw, WEB, session.fetch);
    if (!e) {
      console.log(
        `${videoId}: no SABR (${result.unplayable?.reason ?? "no streaming URL"})`,
      );
      break;
    }
    const video = e.formats
      .filter((f) => f.mimeType?.startsWith("video/mp4"))
      .sort((a, b) => a.bitrate - b.bitrate)[0];
    const audio = e.formats
      .filter((f) => f.mimeType?.startsWith("audio/mp4"))
      .sort((a, b) => a.bitrate - b.bitrate)[0];
    if (!video || !audio) {
      console.log(`${videoId}: no MP4 formats`);
      break;
    }
    const stream = new SabrStream({
      videoId,
      fetchFunction: e.fetch,
      serverAbrStreamingUrl: e.streamingUrl,
      videoPlaybackUstreamerConfig: e.ustreamerConfig,
      clientInfo: e.clientInfo,
      formats: e.formats,
      poToken: token.replace(/-/g, "+").replace(/_/g, "/"),
    });
    const statuses: number[] = [];
    stream.on("streamProtectionStatusUpdate", (s) => {
      if (s.status !== undefined) statuses.push(s.status);
    });
    stream.on("error", () => {});
    t0 = Date.now();
    const started = stream.start({
      videoFormat: video,
      audioFormat: audio,
      startTimeMs: START_MS,
      isPostLiveDvr: false,
      enabledTrackTypes: EnabledTrackTypes.VIDEO_ONLY,
    });
    void started.audioStream.pipeTo(new WritableStream()).catch(() => {});
    const timer = setTimeout(
      () => void stream.abort().catch(() => {}),
      PULL_MS,
    );
    let bytes = 0;
    const reader = started.videoStream.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        bytes += value.byteLength;
      }
    } catch {}
    clearTimeout(timer);
    minter.report(token, statuses[0] === 1 ? "accepted" : "rejected");
    console.log(
      `${videoId} (minter try ${attempt}): mint ${mintMs} ms; first statuses ${statuses.slice(0, 5).join(",") || "none"}; ${bytes} B of video from ${START_MS / 1000} s in ${Date.now() - t0} ms`,
    );
    if (statuses[0] === 1) break;
  }
await minter.close();
await egress.close();
