import { describe, expect, it, vi } from "vitest";
import { collect, KidsCatalog, withKidsAge } from "./kids.ts";

const runs = (text: string) => ({ runs: [{ text }] });
const byline = (name: string, channelId: string) => ({
  runs: [
    {
      text: name,
      navigationEndpoint: { browseEndpoint: { browseId: channelId } },
    },
  ],
});
const CH = "UCabcdefghijklmnopqrstuv";

const video = (videoId: string) => ({
  compactVideoRenderer: {
    videoId,
    title: runs(`Video ${videoId}`),
    longBylineText: byline("Chan", CH),
    lengthText: runs("23:01"),
    viewCountText: runs("270,664 views"),
    publishedTimeText: runs("1 month ago"),
    thumbnail: {
      thumbnails: [
        { url: "https://i.ytimg.com/vi/x/hq.jpg", width: 336, height: 188 },
      ],
    },
  },
});

describe("collect", () => {
  it("maps YouTube Kids' compact renderers, once each, with the list's token", () => {
    const items = collect({
      sectionListRenderer: {
        contents: [
          {
            itemSectionRenderer: {
              contents: [
                video("aaaaaaaaaaa"),
                video("aaaaaaaaaaa"),
                {
                  compactChannelRenderer: {
                    channelId: CH,
                    displayName: runs("Chan"),
                    videoCountText: runs("1.08M subscribers"),
                    subscriberCountText: runs("@chan"),
                  },
                },
                {
                  compactPlaylistRenderer: {
                    playlistId: "PL1",
                    title: runs("List"),
                    videoCountShortText: runs("4"),
                    shortBylineText: byline("Chan", CH),
                    navigationEndpoint: {
                      watchEndpoint: { videoId: "bbbbbbbbbbb" },
                    },
                  },
                },
              ],
              continuations: [
                { nextContinuationData: { continuation: "TOKEN" } },
              ],
            },
          },
        ],
      },
    });
    expect(items.videos).toHaveLength(1);
    expect(items.videos[0]).toMatchObject({
      videoId: "aaaaaaaaaaa",
      title: "Video aaaaaaaaaaa",
      channel: { channelId: CH, name: "Chan" },
      durationSec: 1381,
      views: { value: 270664, approximate: false },
      published: { text: "1 month ago" },
      thumbnails: [
        { url: "/media/img/yti/vi/x/hq.jpg", width: 336, height: 188 },
      ],
    });
    expect(items.channels).toEqual([
      {
        channelId: CH,
        name: "Chan",
        avatars: [],
        handle: "@chan",
        subscribers: { value: 1_080_000, approximate: true },
      },
    ]);
    expect(items.playlists[0]).toMatchObject({
      playlistId: "PL1",
      videoCount: 4,
      firstVideoId: "bbbbbbbbbbb",
    });
    expect(items.continuation).toBe("TOKEN");
  });
});

describe("collect in another language", () => {
  it("leaves out counts it would read wrong", () => {
    const dutch = {
      compactVideoRenderer: {
        ...video("aaaaaaaaaaa").compactVideoRenderer,
        viewCountText: runs("270.664 weergaven"),
      },
    };
    const items = collect([dutch], { counts: false });
    expect(items.videos[0]?.views).toBeUndefined();
    expect(items.videos[0]?.durationSec).toBe(1381);
  });
});

describe("withKidsAge", () => {
  it("moves the age, language and country fields into the context", async () => {
    const inner = vi.fn(
      async (_: unknown, __?: RequestInit) => new Response("{}"),
    );
    const wrapped = withKidsAge(inner as unknown as typeof fetch);
    await wrapped("https://example.test", {
      method: "POST",
      body: JSON.stringify({
        owntubeKidsCorpus: "KIDS_CORPUS_PREFERENCE_TWEEN",
        owntubeKidsHl: "nl",
        owntubeKidsGl: "NL",
        context: {
          client: {
            hl: "en",
            kidsAppInfo: {
              contentSettings: {
                corpusPreference: "KIDS_CORPUS_PREFERENCE_YOUNGER",
              },
            },
          },
        },
      }),
    });
    const sent = JSON.parse(String(inner.mock.calls[0]?.[1]?.body));
    expect(sent.owntubeKidsCorpus).toBeUndefined();
    expect(
      sent.context.client.kidsAppInfo.contentSettings.corpusPreference,
    ).toBe("KIDS_CORPUS_PREFERENCE_TWEEN");
    expect(sent.context.client.hl).toBe("nl");
    expect(sent.context.client.gl).toBe("NL");
    expect(sent.owntubeKidsHl).toBeUndefined();
  });

  it("leaves other requests alone", async () => {
    const inner = vi.fn(async () => new Response("{}"));
    const init = { method: "POST", body: '{"a":1}' };
    await withKidsAge(inner as unknown as typeof fetch)("https://x.test", init);
    expect(inner).toHaveBeenCalledWith("https://x.test", init);
  });
});

describe("KidsCatalog.home", () => {
  it("lists categories in YouTube Kids' order and reads the open one", async () => {
    const anchor = (
      title: string,
      key: string,
      params: string,
      content?: unknown,
    ) => ({
      anchoredSectionRenderer: {
        title,
        categoryAssets: { assetKey: key, backgroundColor: "#123456" },
        navigationEndpoint: {
          browseEndpoint: { browseId: "FEkids_home", params },
        },
        ...(content ? { content } : {}),
      },
    });
    const execute = vi.fn(async () => ({
      data: {
        contents: {
          kidsHomeScreenRenderer: {
            anchors: [
              anchor("Music", "music", "kgQCCAM%3D", {
                sectionListRenderer: {
                  contents: [
                    {
                      itemSectionRenderer: { contents: [video("ccccccccccc")] },
                    },
                  ],
                },
              }),
              anchor("Shows", "shows", "kgQCCAI%3D"),
            ],
          },
        },
      },
    }));
    const catalog = new KidsCatalog({
      yt: async () => ({ actions: { execute } }) as never,
    });
    const home = await catalog.home({ age: "preschool", gl: "NL" });
    expect(home.categories.map((c) => [c.key, c.params])).toEqual([
      ["shows", "kgQCCAI="],
      ["music", "kgQCCAM="],
    ]);
    expect(home.category).toBe("music");
    expect(home.videos.map((v) => v.videoId)).toEqual(["ccccccccccc"]);
    expect(execute).toHaveBeenCalledWith("/browse", {
      browseId: "FEkids_home",
      client: "YTKIDS",
      owntubeKidsCorpus: "KIDS_CORPUS_PREFERENCE_PRESCHOOL",
      owntubeKidsGl: "NL",
    });
  });
});
