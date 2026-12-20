import { serve } from "@hono/node-server";
import {
  parseIPv6Prefix,
  rotatingAddressPolicy,
} from "@owntube/youtube/addresses";
import { Catalog } from "@owntube/youtube/catalog";
import { WEB } from "@owntube/youtube/clients";
import { createEgress } from "@owntube/youtube/egress";
import { KidsCatalog } from "@owntube/youtube/kids";
import { MusicCatalog } from "@owntube/youtube/music";
import { quietParserErrors } from "@owntube/youtube/parser-errors";
import { PoTokenMinter } from "@owntube/youtube/potoken";
import { SessionPool } from "@owntube/youtube/session";
import { YouTube } from "@owntube/youtube/youtube";
import { sqliteCacheStore } from "./api/store.ts";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { pruneImages } from "./media/images.ts";
import { diskProgressiveStore } from "./media/progressive-store.ts";
import { PlaybackSessions } from "./media/sessions.ts";

const config = loadConfig();
const egress = createEgress({
  ...(config.proxyUrl ? { proxyUrl: config.proxyUrl } : {}),
});
// The source address the family implies ("0.0.0.0" / "::"), or the host's default route.
const sourceAddress = { auto: undefined, ipv4: "0.0.0.0", ipv6: "::" }[
  config.egressFamily
];
// With a rotation prefix, sessions leave from a fresh address of it each time;
// the fixed sources below (PO tokens, images) are not the walled path.
const sessionAddresses = config.egressRotatePrefix
  ? rotatingAddressPolicy({ prefix: config.egressRotatePrefix })
  : { next: () => sourceAddress, flag: () => {} };
if (config.egressRotatePrefix) {
  const bits = parseIPv6Prefix(config.egressRotatePrefix)?.bits;
  process.stdout.write(
    `gateway: rotating session addresses in ${config.egressRotatePrefix} (a /${bits})\n`,
  );
}
const log = (line: string) =>
  process.stderr.write(`${new Date().toISOString()} ${line}\n`);
quietParserErrors(log);
const poTokens = config.poTokens
  ? new PoTokenMinter({
      fetch: egress.fetch(sourceAddress),
      userAgent: WEB.userAgent.replace(",gzip(gfe)", ""),
      log,
    })
  : undefined;
const youtube = new YouTube(
  new SessionPool({
    egress,
    addresses: sessionAddresses,
  }),
  { ...(poTokens ? { poTokens } : {}), log },
);
const catalog = new Catalog({
  yt: () => youtube.innertube(),
  // Our own identities (VISIONOS, WEB for what it refuses); a bot check counts against the session.
  player: (videoId) => youtube.playable(videoId),
});
const music = new MusicCatalog({ yt: () => youtube.innertube() });
const kids = new KidsCatalog({ yt: () => youtube.innertube() });
const sessions = new PlaybackSessions({
  ...(poTokens ? { poTokens } : {}),
  log,
  preferSabr: config.transport === "sabr",
  progressiveStore: diskProgressiveStore(`${config.cacheDir}/progressive`),
  youtube,
});
const imageCacheDir = `${config.cacheDir}/images`;
const metadataStore = sqliteCacheStore(`${config.cacheDir}/metadata.sqlite`);
const app = createApp({
  sessions,
  catalog,
  music,
  kids,
  metadataStore,
  signingKey: config.signingKey,
  images: { cacheDir: imageCacheDir, fetch: egress.fetch(sourceAddress) },
});
setInterval(() => {
  metadataStore.prune(Date.now(), 100_000);
  pruneImages(imageCacheDir, config.imageCacheMaxBytes).catch((error: Error) =>
    process.stderr.write(`image cache prune failed: ${error.message}\n`),
  );
}, 60 * 60_000).unref();
const server = serve(
  { fetch: app.fetch, hostname: config.host, port: config.port },
  (info) => {
    process.stdout.write(`gateway listening on ${info.address}:${info.port}\n`);
  },
);

function shutdown(signal: NodeJS.Signals): void {
  process.stdout.write(`gateway: ${signal}, closing\n`);
  const force = setTimeout(() => process.exit(1), config.shutdownGraceMs);
  force.unref();
  server.close(() => {
    void Promise.all([egress.close(), poTokens?.close()]).finally(() => {
      metadataStore.close();
      process.exit(0);
    });
  });
}

process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
