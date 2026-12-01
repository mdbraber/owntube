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
    /** YouTube refusing this client for now ("try again later"). */
    refusing: false,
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
        unplayable: state.refusing
          ? {
              kind: "unplayable",
              reason: "This content isn't available, try again later.",
            }
          : null,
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

  it("serves a row on hand as it is: a list never refreshes it", async () => {
    const { catalog, state } = fakeCatalog();
    const app = apiRoutes(catalog, KEY);
    await titles(app, [A]);
    vi.setSystemTime(3 * 24 * 60 * 60_000);
    state.title = "v2";
    expect(await titles(app, [A, B])).toEqual([`${A}:v1`, `${B}:v2`]);
    // Only the unseen id went to YouTube, now or later.
    await new Promise((r) => setTimeout(r, 10));
    expect(state.calls).toEqual([A, B]);
  });

  it("renews a row when its video page is loaded", async () => {
    const { catalog, state } = fakeCatalog();
    const app = apiRoutes(catalog, KEY);
    await titles(app, [A]);
    vi.setSystemTime(31 * 60_000);
    state.title = "v2";
    await app.request(`/api/video/${A}`, auth);
    expect(await titles(app, [A])).toEqual([`${A}:v2`]);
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

  it("never keeps a transient refusal: the last good page stands", async () => {
    const { catalog, state } = fakeCatalog();
    const app = apiRoutes(catalog, KEY);
    const page = async () =>
      (await (await app.request(`/api/video/${A}`, auth)).json()) as {
        title: string;
        unplayable: unknown;
      };
    expect((await page()).unplayable).toBeNull();
    vi.setSystemTime(31 * 60_000);
    state.refusing = true;
    state.title = "v2";
    // Stale and refused: the good answer is served, nothing is stored.
    expect(await page()).toMatchObject({ title: `${A}:v1`, unplayable: null });
    state.refusing = false;
    expect(await page()).toMatchObject({ title: `${A}:v2`, unplayable: null });
  });

  it("passes a refusal through, uncached, when it has nothing better", async () => {
    const { catalog, state } = fakeCatalog();
    const app = apiRoutes(catalog, KEY);
    state.refusing = true;
    const first = await app.request(`/api/video/${B}`, auth);
    expect(first.status).toBe(200);
    expect(
      ((await first.json()) as { unplayable: { kind: string } }).unplayable
        .kind,
    ).toBe("unplayable");
    state.refusing = false;
    const again = (await (
      await app.request(`/api/video/${B}`, auth)
    ).json()) as {
      unplayable: unknown;
    };
    expect(again.unplayable).toBeNull();
    expect(state.calls).toEqual([B, B]);
  });
});
