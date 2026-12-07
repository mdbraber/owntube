import { describe, expect, it } from "vitest";
import { Parser, YTNodes } from "youtubei.js";
import { mapItem } from "./items.ts";

const dialogItem = (name: string, channelId: string) => ({
  listItemViewModel: {
    title: { content: name },
    rendererContext: {
      commandContext: {
        onTap: {
          innertubeCommand: {
            browseEndpoint: { browseId: channelId },
          },
        },
      },
    },
  },
});

/** A search result as YouTube sends a collaboration: the byline opens a "Collaborators" dialog. */
function collaborationVideo() {
  const byline = {
    runs: [
      {
        text: "Techno Dad and Joe N Tell",
        navigationEndpoint: {
          showDialogCommand: {
            panelLoadingStrategy: {
              inlineContent: {
                dialogViewModel: {
                  header: {
                    dialogHeaderViewModel: {
                      headline: { content: "Collaborators" },
                    },
                  },
                  customContent: {
                    listViewModel: {
                      listItems: [
                        dialogItem("Techno Dad", "UCaaaaaaaaaaaaaaaaaaaaaa"),
                        dialogItem("Joe N Tell", "UCbbbbbbbbbbbbbbbbbbbbbb"),
                      ],
                    },
                  },
                },
              },
            },
          },
        },
      },
    ],
  };
  return Parser.parseItem(
    {
      videoRenderer: {
        videoId: "1uf1wyhxW50",
        title: {
          runs: [{ text: "We Made the WiiM Amp Ultra Sound WAY Better!" }],
        },
        thumbnail: { thumbnails: [] },
        ownerText: byline,
        shortBylineText: byline,
        longBylineText: byline,
      },
    },
    YTNodes.Video,
  );
}

describe("mapItem", () => {
  it("credits a collaboration's first channel on a search result", () => {
    const node = collaborationVideo();
    expect(node).toBeInstanceOf(YTNodes.Video);
    const mapped = mapItem(node as object);
    expect(mapped?.kind).toBe("video");
    expect(mapped?.kind === "video" && mapped.value.channel).toMatchObject({
      channelId: "UCaaaaaaaaaaaaaaaaaaaaaa",
      name: "Techno Dad",
    });
  });
});
