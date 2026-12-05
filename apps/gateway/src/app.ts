import type { Catalog } from "@owntube/youtube/catalog";
import type { KidsCatalog } from "@owntube/youtube/kids";
import type { MusicCatalog } from "@owntube/youtube/music";
import { Hono } from "hono";
import { apiRoutes } from "./api/routes.ts";
import type { CacheStore } from "./api/store.ts";
import { compressText } from "./media/compress.ts";
import { mediaCors } from "./media/cors.ts";
import { imageRoutes } from "./media/images.ts";
import { mediaRoutes } from "./media/routes.ts";
import type { PlaybackSessions } from "./media/sessions.ts";

export interface AppDeps {
  sessions: PlaybackSessions;
  catalog: Catalog;
  /** YouTube Music (`/api/music/*`); absent, those routes are not served. */
  music?: MusicCatalog;
  /** YouTube Kids (`/api/kids/*`); absent, those routes are not served. */
  kids?: KidsCatalog;
  /** Keeps catalogue answers across restarts. */
  metadataStore?: CacheStore;
  signingKey: string;
  images: { cacheDir: string; fetch: typeof globalThis.fetch };
}

/** Builds the HTTP app. Kept free of listening/process concerns so tests can call it directly. */
export function createApp(deps: AppDeps): Hono {
  const app = new Hono();
  app.get("/healthz", (c) => c.json({ ok: true }));
  // CORS first: it answers the preflight before anything else runs.
  app.use("/media/*", mediaCors());
  app.use("/media/*", compressText());
  app.route("/", mediaRoutes(deps.sessions, deps.signingKey));
  app.route("/", imageRoutes(deps.images));
  // The web app's catalogue API, authenticated with the same shared key.
  app.route(
    "/",
    apiRoutes(
      deps.catalog,
      deps.signingKey,
      deps.metadataStore,
      deps.music,
      deps.kids,
    ),
  );
  return app;
}
