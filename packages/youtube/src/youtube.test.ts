import { describe, expect, it } from "vitest";
import { Player } from "youtubei.js";
import type { Egress } from "./egress.ts";
import type { PoTokenProvider } from "./potoken.ts";
import { SessionPool } from "./session.ts";
import { YouTube, type YouTubeOptions } from "./youtube.ts";

/** A YouTube whose /player answers per client, from a table. */
function youtube(
  answers: Record<string, unknown>,
  options: YouTubeOptions = {},
) {
  const asked: string[] = [];
  const poTokens: Record<string, string | undefined> = {};
  const fetch: typeof globalThis.fetch = async (_input, init) => {
    const body = JSON.parse(String(init?.body)) as {
      context: { client: { clientName: string } };
      serviceIntegrityDimensions?: { poToken?: string };
    };
    const client = body.context.client.clientName;
    asked.push(client);
    poTokens[client] = body.serviceIntegrityDimensions?.poToken;
    return new Response(
      JSON.stringify(
        answers[client] ?? { playabilityStatus: { status: "ERROR" } },
      ),
    );
  };
  const egress: Egress = { fetch: () => fetch, close: async () => {} };
  const pool = new SessionPool({
    egress,
    createVisitorData: async () => "VD",
    loadPlayer: async () => new Player("p", 1),
  });
  return { yt: new YouTube(pool, options), asked, poTokens };
}

const ok = {
  playabilityStatus: { status: "OK" },
  streamingData: { adaptiveFormats: [] },
};

describe("YouTube.playable", () => {
  it("asks WEB when VISIONOS says a video is not available", async () => {
    const { yt, asked } = youtube({
      VISIONOS: {
        playabilityStatus: {
          status: "UNPLAYABLE",
          reason: "This video is not available",
        },
      },
      WEB: ok,
    });
    const result = await yt.playable("ElMphbjQTf0");
    expect(result.unplayable).toBeNull();
    expect(result.identity.name).toBe("WEB");
    expect(asked).toEqual(["VISIONOS", "WEB"]);
  });

  it("does not try another client for members-only, age or bot answers", async () => {
    const { yt, asked } = youtube({
      VISIONOS: {
        playabilityStatus: {
          status: "UNPLAYABLE",
          reason: "Join this channel to get access to members-only content",
        },
      },
      WEB: ok,
    });
    expect((await yt.playable("qiLUvCt3k6g")).unplayable?.kind).toBe(
      "members-only",
    );
    expect(asked).toEqual(["VISIONOS"]);
  });

  it("keeps VISIONOS's answer when WEB cannot play it either", async () => {
    const { yt } = youtube({
      VISIONOS: {
        playabilityStatus: {
          status: "UNPLAYABLE",
          reason: "This video is not available",
        },
      },
      WEB: {
        playabilityStatus: { status: "ERROR", reason: "Video unavailable" },
      },
    });
    const result = await yt.playable("xxxxxxxxxxx");
    expect(result.identity.name).toBe("VISIONOS");
    expect(result.unplayable?.kind).toBe("unplayable");
  });

  it("says WEB's bot check when WEB was the one that could play it", async () => {
    const { yt } = youtube({
      VISIONOS: {
        playabilityStatus: {
          status: "UNPLAYABLE",
          reason: "This video is not available",
        },
      },
      WEB: {
        playabilityStatus: {
          status: "LOGIN_REQUIRED",
          reason: "Sign in to confirm you're not a bot",
        },
      },
    });
    const result = await yt.playable("KSzKwXPb82c");
    expect(result.identity.name).toBe("WEB");
    expect(result.unplayable?.kind).toBe("bot-check");
  });

  it("sends WEB a PO token bound to the video", async () => {
    const minted: string[] = [];
    const provider: PoTokenProvider = {
      mint: async (binding) => {
        minted.push(binding);
        return `po-${binding}`;
      },
      close: async () => {},
    };
    const { yt, poTokens } = youtube(
      {
        VISIONOS: {
          playabilityStatus: {
            status: "ERROR",
            reason: "This content isn't available, try again later.",
          },
        },
        WEB: ok,
      },
      { poTokens: provider },
    );
    const result = await yt.playable("jNQXAC9IVRw");
    expect(result.identity.name).toBe("WEB");
    expect(minted).toEqual(["jNQXAC9IVRw"]);
    expect(poTokens).toEqual({ VISIONOS: undefined, WEB: "po-jNQXAC9IVRw" });
  });

  it("still asks WEB, without a token, when minting fails", async () => {
    const lines: string[] = [];
    const { yt, asked, poTokens } = youtube(
      {
        VISIONOS: {
          playabilityStatus: {
            status: "UNPLAYABLE",
            reason: "This video is not available",
          },
        },
        WEB: ok,
      },
      {
        poTokens: {
          mint: async () => {
            throw new Error("no browser");
          },
          close: async () => {},
        },
        log: (line) => lines.push(line),
      },
    );
    expect((await yt.playable("ElMphbjQTf0")).unplayable).toBeNull();
    expect(asked).toEqual(["VISIONOS", "WEB"]);
    expect(poTokens.WEB).toBeUndefined();
    expect(lines).toEqual(["po token for ElMphbjQTf0 failed: no browser"]);
  });
});

describe("YouTube.playable sharing", () => {
  const botCheck = {
    playabilityStatus: {
      status: "LOGIN_REQUIRED",
      reason: "Sign in to confirm you're not a bot",
    },
  };

  it("hands out one answer per video to concurrent and later callers", async () => {
    let now = 0;
    const { yt, asked } = youtube({ VISIONOS: ok }, { now: () => now });
    const [a, b] = await Promise.all([
      yt.playable("aaaaaaaaaaa"),
      yt.playable("aaaaaaaaaaa"),
    ]);
    expect(a).toBe(b);
    now = 9 * 60_000;
    expect(await yt.playable("aaaaaaaaaaa")).toBe(a);
    expect(asked).toEqual(["VISIONOS"]);
    now = 11 * 60_000;
    await yt.playable("aaaaaaaaaaa");
    expect(asked).toEqual(["VISIONOS", "VISIONOS"]);
  });

  it("asks again when told to, for new stream URLs", async () => {
    const { yt, asked } = youtube({ VISIONOS: ok });
    await yt.playable("aaaaaaaaaaa");
    await yt.playable("aaaaaaaaaaa", { fresh: true });
    await yt.playable("aaaaaaaaaaa", { reloadToken: "t" });
    expect(asked).toEqual(["VISIONOS", "VISIONOS", "VISIONOS"]);
  });

  it("keeps a refusal of the video for 90 s, a live answer for 30 s", async () => {
    let now = 0;
    const { yt, asked } = youtube(
      {
        VISIONOS: {
          playabilityStatus: {
            status: "UNPLAYABLE",
            reason: "Join this channel to get access to members-only content",
          },
        },
      },
      { now: () => now },
    );
    await yt.playable("mmmmmmmmmmm");
    now = 80_000;
    await yt.playable("mmmmmmmmmmm");
    expect(asked).toEqual(["VISIONOS"]);
    now = 100_000;
    await yt.playable("mmmmmmmmmmm");
    expect(asked).toEqual(["VISIONOS", "VISIONOS"]);

    const live = youtube(
      { VISIONOS: { ...ok, videoDetails: { isLive: true } } },
      { now: () => now },
    );
    await live.yt.playable("lllllllllll");
    now += 40_000;
    await live.yt.playable("lllllllllll");
    expect(live.asked).toEqual(["VISIONOS", "VISIONOS"]);
  });

  it("stops asking for a while after bot checks in a row, longer each time", async () => {
    let now = 0;
    const lines: string[] = [];
    const answers: Record<string, unknown> = { VISIONOS: botCheck };
    const { yt, asked } = youtube(answers, {
      now: () => now,
      log: (line) => lines.push(line),
    });
    // Each refusal is asked again once, on a new session, before it counts.
    for (const id of ["v1xxxxxxxxx", "v2xxxxxxxxx", "v3xxxxxxxxx"])
      await yt.playable(id);
    expect(asked).toHaveLength(6);
    // Paused: the last refusal answers, nothing is asked.
    expect((await yt.playable("v4xxxxxxxxx")).unplayable?.kind).toBe(
      "bot-check",
    );
    expect(asked).toHaveLength(6);
    // After the pause one more refusal pauses again, for twice as long.
    now = 61_000;
    await yt.playable("v5xxxxxxxxx");
    expect(asked).toHaveLength(8);
    now = 61_000 + 119_000;
    await yt.playable("v6xxxxxxxxx");
    expect(asked).toHaveLength(8);
    expect(lines.filter((l) => l.includes("not asking"))).toEqual([
      expect.stringContaining("not asking for 60 s"),
      expect.stringContaining("not asking for 120 s"),
    ]);
    // A played answer ends it.
    now = 61_000 + 121_000;
    answers.VISIONOS = ok;
    expect((await yt.playable("v7xxxxxxxxx")).unplayable).toBeNull();
    answers.VISIONOS = botCheck;
    await yt.playable("v8xxxxxxxxx");
    expect((await yt.playable("v9xxxxxxxxx")).unplayable?.kind).toBe(
      "bot-check",
    );
    expect(asked).toHaveLength(13);
  });

  it("asks again on a new session when YouTube refuses the session", async () => {
    let sessions = 0;
    const asked: string[] = [];
    const tryLater = {
      playabilityStatus: {
        status: "UNPLAYABLE",
        reason: "This content isn't available, try again later.",
      },
    };
    const fetch: typeof globalThis.fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body)) as {
        context: { client: { clientName: string; visitorData?: string } };
      };
      const { clientName, visitorData } = body.context.client;
      asked.push(`${clientName}@${visitorData}`);
      return new Response(
        JSON.stringify(visitorData === "VD1" ? tryLater : ok),
      );
    };
    const lines: string[] = [];
    const yt = new YouTube(
      new SessionPool({
        egress: { fetch: () => fetch, close: async () => {} },
        createVisitorData: async () => `VD${++sessions}`,
        loadPlayer: async () => new Player("p", 1),
      }),
      { log: (line) => lines.push(line) },
    );
    const result = await yt.playable("rrrrrrrrrrr");
    expect(result.unplayable).toBeNull();
    expect(result.session.visitorData).toBe("VD2");
    expect(asked).toEqual(["VISIONOS@VD1", "WEB@VD1", "VISIONOS@VD2"]);
    expect(lines).toEqual([
      expect.stringContaining("asking again on a new session"),
    ]);
  });

  it("does not ask again when YouTube refuses the video", async () => {
    const { yt, asked } = youtube({
      VISIONOS: {
        playabilityStatus: {
          status: "UNPLAYABLE",
          reason: "Join this channel to get access to members-only content",
        },
      },
    });
    await yt.playable("mmmmmmmmmmm");
    expect(asked).toEqual(["VISIONOS"]);
  });
});
