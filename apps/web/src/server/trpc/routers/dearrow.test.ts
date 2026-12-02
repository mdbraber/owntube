import {
  afterAll,
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { hashPrefixForVideoId } from "@/lib/sponsorblock-hash";
import { users } from "@/server/db/schema";
import { clearDeArrowCache } from "@/server/dearrow/service";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

const { db, sqlite } = createTestDb();
afterAll(() => sqlite.close());

const ts = Math.floor(Date.now() / 1000);
const user = db
  .insert(users)
  .values({
    email: "dearrow@example.com",
    passwordHash: "x",
    createdAt: ts,
    updatedAt: ts,
  })
  .returning({ id: users.id })
  .get();
const caller = appRouter.createCaller({ db, userId: user.id });

const VIDEO = "dQw4w9WgXcQ";
const OTHER = "9bZkp7q19f0";

function branding(titleText: string) {
  return {
    titles: [
      { title: titleText, original: false, votes: 1, locked: false, UUID: "u" },
    ],
    thumbnails: [],
    randomTime: 0.3,
    videoDuration: 212,
  };
}

function stubFetch(body: unknown, status = 200) {
  const fn = vi.fn(
    async (_url: string) =>
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
  );
  vi.stubGlobal("fetch", fn);
  return fn;
}

describe("dearrow router", () => {
  beforeEach(() => clearDeArrowCache());
  afterEach(() => vi.unstubAllGlobals());

  it("requires a signed-in user", async () => {
    const anon = appRouter.createCaller({ db, userId: null });
    await expect(
      anon.dearrow.branding({ videoIds: [VIDEO] }),
    ).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("rejects ids that are not video ids (Zod)", async () => {
    await expect(
      caller.dearrow.branding({ videoIds: ["../../etc"] }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(
      caller.dearrow.branding({ videoIds: [] }),
    ).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("looks up by hash prefix and returns only the asked videos", async () => {
    const fetchFn = stubFetch({
      [VIDEO]: branding(">Never gonna give you up, the >original"),
      someOtherVid: branding("Not asked for"),
    });
    const out = await caller.dearrow.branding({ videoIds: [VIDEO] });
    expect(out).toEqual({
      [VIDEO]: { title: "Never gonna give you up, the original" },
    });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(fetchFn.mock.calls[0]?.[0]).toBe(
      `https://sponsor.ajay.app/api/branding/${hashPrefixForVideoId(VIDEO, 4)}`,
    );
  });

  it("caches per prefix and shares concurrent requests", async () => {
    const fetchFn = stubFetch({ [VIDEO]: branding("Calm title") });
    await Promise.all([
      caller.dearrow.branding({ videoIds: [VIDEO] }),
      caller.dearrow.branding({ videoIds: [VIDEO] }),
    ]);
    await caller.dearrow.branding({ videoIds: [VIDEO] });
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("leaves out videos DeArrow has nothing for", async () => {
    stubFetch({ message: "Not found" }, 404);
    expect(await caller.dearrow.branding({ videoIds: [VIDEO, OTHER] })).toEqual(
      {},
    );
  });

  it("doesn't throw on upstream errors, and doesn't cache them", async () => {
    const failing = stubFetch({ error: "boom" }, 500);
    expect(await caller.dearrow.branding({ videoIds: [VIDEO] })).toEqual({});
    await caller.dearrow.branding({ videoIds: [VIDEO] });
    expect(failing).toHaveBeenCalledTimes(2);
  });
});
