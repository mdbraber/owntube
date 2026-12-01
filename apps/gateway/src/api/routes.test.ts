import type { Catalog } from "@owntube/youtube/catalog";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { apiRoutes } from "./routes.ts";

const KEY = "k".repeat(32);
const auth = { headers: { authorization: `Bearer ${KEY}` } };
const A = "aaaaaaaaaaa";
const B = "bbbbbbbbbbb";
const GONE = "ggggggggggg";

/** A catalogue whose video pages carry the current `title`, counting calls. */
function fakeCatalog() {
  const state = {
    title: "v1",
    calls: [] as string[],
    gate: undefined as Promise<void> | undefined,
  };
  const catalog = {
    video: async (id: string) => {
      state.calls.push(id);
      await state.gate;
      if (id === GONE) throw new Error("This video is unavailable");
      return {
        videoId: id,
        title: `${id}:${state.title}`,
        thumbnails: [],
        live: "none",
        isShort: false,
      };
    },
  } as unknown as Catalog;
  return { catalog, state };
}

async function titles(app: ReturnType<typeof apiRoutes>, ids: string[]) {
  const res = await app.request(`/api/videos?ids=${ids.join(",")}`, auth);
  expect(res.status).toBe(200);
  const body = (await res.json()) as { videos: { title: string }[] };
  return body.videos.map((v) => v.title);
}

describe("/api/videos", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(0);
  });
  afterEach(() => vi.useRealTimers());

  it("loads unseen ids, keeps the order and leaves out what YouTube refuses", async () => {
    const { catalog, state } = fakeCatalog();
    const app = apiRoutes(catalog, KEY);
    expect(await titles(app, [B, GONE, A])).toEqual([`${B}:v1`, `${A}:v1`]);
    expect(state.calls.sort()).toEqual([A, B, GONE].sort());
  });

  it("serves a stale row at once and refreshes it in the background", async () => {
    const { catalog, state } = fakeCatalog();
    const app = apiRoutes(catalog, KEY);
    await titles(app, [A]);
    vi.setSystemTime(31 * 60_000);
    state.title = "v2";
    let open = () => {};
    state.gate = new Promise((r) => {
      open = r;
    });
    // YouTube is slow now, yet the answer does not wait for it.
    expect(await titles(app, [A])).toEqual([`${A}:v1`]);
    expect(state.calls).toEqual([A, A]);
    // A second look while the refresh runs does not start another.
    expect(await titles(app, [A])).toEqual([`${A}:v1`]);
    expect(state.calls).toEqual([A, A]);
    open();
    await vi.waitFor(async () =>
      expect(await titles(app, [A])).toEqual([`${A}:v2`]),
    );
  });

  it("does not ask again for a video YouTube refused within the hour", async () => {
    const { catalog, state } = fakeCatalog();
    const app = apiRoutes(catalog, KEY);
    await titles(app, [GONE]);
    await titles(app, [GONE]);
    expect(state.calls).toEqual([GONE]);
    vi.setSystemTime(61 * 60_000);
    await titles(app, [GONE]);
    expect(state.calls).toEqual([GONE, GONE]);
  });

  it("answers cache-only without reaching YouTube", async () => {
    const { catalog, state } = fakeCatalog();
    const app = apiRoutes(catalog, KEY);
    const res = await app.request(`/api/videos?ids=${A}&cache=only`, auth);
    expect(await res.json()).toEqual({ videos: [] });
    expect(state.calls).toEqual([]);
  });
});
