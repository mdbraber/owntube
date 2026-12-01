import { describe, expect, it, vi } from "vitest";
import { users } from "@/server/db/schema";
import { appRouter } from "@/server/trpc/root";
import { createTestDb } from "@/test/db";

// The shared page and detail lists enrich items upstream; the order and ids
// are what matter here.
vi.mock("@/server/catalog", () => ({
  fetchVideoSummaries: async (ids: string[]) =>
    new Map(
      ids.map((videoId) => [
        videoId,
        { videoId, title: `Title ${videoId}`, channelName: "Channel" },
      ]),
    ),
}));

function setup() {
  const { db } = createTestDb();
  const ts = Math.floor(Date.now() / 1000);
  const addUser = (email: string) =>
    db
      .insert(users)
      .values({ email, passwordHash: "x", createdAt: ts, updatedAt: ts })
      .returning({ id: users.id })
      .get().id;
  const owner = addUser("owner@example.com");
  const other = addUser("other@example.com");
  return {
    owner: appRouter.createCaller({ db, userId: owner }),
    other: appRouter.createCaller({ db, userId: other }),
    anonymous: appRouter.createCaller({ db, userId: null }),
  };
}

const VIDEOS = [
  { videoId: "aaaaaaaaaaa", channelId: "UCa" },
  { videoId: "bbbbbbbbbbb" },
  { videoId: "ccccccccccc", channelId: null },
];

describe("playlists sharing", () => {
  it("saves videos as a playlist in order, without sharing by default", async () => {
    const { owner } = setup();
    const { id, shareToken } = await owner.playlists.createFromVideos({
      name: " Queue ",
      videos: VIDEOS,
    });
    expect(shareToken).toBeNull();
    const detail = await owner.playlists.detail({ playlistId: id });
    expect(detail?.name).toBe("Queue");
    expect(detail?.shareToken).toBeNull();
    expect(
      (await owner.playlists.itemsDetailed({ playlistId: id })).map(
        (i) => i.videoId,
      ),
    ).toEqual(VIDEOS.map((v) => v.videoId));
  });

  it("shares by link to anyone, keeps the token, and stops when turned off", async () => {
    const { owner, anonymous } = setup();
    const { id } = await owner.playlists.createFromVideos({
      name: "Mix",
      videos: VIDEOS,
    });
    const { shareToken } = await owner.playlists.setSharing({
      playlistId: id,
      enabled: true,
    });
    expect(shareToken).toMatch(/^[A-Za-z0-9_-]{22}$/);
    // Turning it on again keeps the link that was handed out.
    expect(
      (await owner.playlists.setSharing({ playlistId: id, enabled: true }))
        .shareToken,
    ).toBe(shareToken);

    const shared = await anonymous.playlists.shared({
      token: shareToken as string,
    });
    expect(shared?.name).toBe("Mix");
    expect(shared?.items.map((i) => i.videoTitle)).toEqual([
      "Title aaaaaaaaaaa",
      "Title bbbbbbbbbbb",
      "Title ccccccccccc",
    ]);
    expect(shared).not.toHaveProperty("userId");

    await owner.playlists.setSharing({ playlistId: id, enabled: false });
    expect(
      await anonymous.playlists.shared({ token: shareToken as string }),
    ).toBeNull();
  });

  it("does not let another user share someone else's playlist", async () => {
    const { owner, other } = setup();
    const { id } = await owner.playlists.createFromVideos({
      name: "Mine",
      videos: VIDEOS,
      share: false,
    });
    expect(
      await other.playlists.setSharing({ playlistId: id, enabled: true }),
    ).toEqual({ shareToken: null });
    expect((await owner.playlists.detail({ playlistId: id }))?.shareToken).toBe(
      null,
    );
  });

  it("can share at once when saving", async () => {
    const { owner, anonymous } = setup();
    const { shareToken } = await owner.playlists.createFromVideos({
      name: "Now",
      videos: VIDEOS,
      share: true,
    });
    expect(shareToken).toBeTruthy();
    expect(
      (await anonymous.playlists.shared({ token: shareToken as string }))?.name,
    ).toBe("Now");
  });

  it("refuses to save for a signed-out caller", async () => {
    const { anonymous } = setup();
    await expect(
      anonymous.playlists.createFromVideos({ name: "x", videos: VIDEOS }),
    ).rejects.toThrow();
  });
});
