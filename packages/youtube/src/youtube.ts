import { Innertube } from "youtubei.js";
import { withKidsAge } from "./browse/kids.ts";
import { type ClientIdentity, VISIONOS, WEB } from "./clients.ts";
import { refusesSession } from "./playability.ts";
import { type PlayerResult, requestPlayer } from "./player.ts";
import type { PoTokenProvider } from "./potoken.ts";
import type { SessionPool, YouTubeSession } from "./session.ts";

export interface YouTubeOptions {
  /**
   * Mints the content-bound PO token WEB's player request carries. Without
   * one, a WEB player request from a distrusted address is refused ("try
   * again later", a bot check) where a browser's would not be.
   */
  poTokens?: PoTokenProvider;
  log?: (line: string) => void;
  now?: () => number;
}

type Playable = PlayerResult & { session: YouTubeSession };

interface Answer {
  at: number;
  answer: Promise<Playable>;
  /** Set once YouTube has answered. */
  settled?: Playable;
}

/** How long a video's answer is handed out again instead of asking YouTube. */
const REUSE = {
  /** A playable VOD: its stream URLs last ~6 h, a playback session ≤ 5 h. */
  played: 10 * 60_000,
  /** A live stream's manifest moves on; only concurrent viewers share it. */
  live: 30_000,
  /** A refusal (removed, members-only, a bot check): asked again after this. */
  refused: 90_000,
};

/**
 * After this many session refusals in a row (bot checks, "try again later"),
 * nothing is asked for a while: retrying a wall only deepens it. The pause
 * doubles with each refusal after it, and a played answer ends it.
 */
const WALL = { strikes: 3, firstMs: 60_000, maxMs: 15 * 60_000 };

/**
 * OwnTube's entry point to YouTube's player API. Requests go out on the pool's
 * current session, and every answer is reported back so the pool can replace
 * a session YouTube has started to distrust.
 */
export class YouTube {
  readonly #pool: SessionPool;
  readonly #poTokens: PoTokenProvider | undefined;
  readonly #log: (line: string) => void;
  readonly #now: () => number;
  #innertube: { sessionId: string; yt: Promise<Innertube> } | undefined;
  /** videoId → its latest answer (or the request for it), shared by every caller. */
  readonly #answers = new Map<string, Answer>();
  #wall: {
    strikes: number;
    pauseMs: number;
    until: number;
    answer: Playable | undefined;
  } = { strikes: 0, pauseMs: WALL.firstMs, until: 0, answer: undefined };

  constructor(pool: SessionPool, options: YouTubeOptions = {}) {
    this.#pool = pool;
    this.#poTokens = options.poTokens;
    this.#log = options.log ?? (() => {});
    this.#now = options.now ?? Date.now;
  }

  /**
   * A video's player response as `identity`. VISIONOS is the default: on
   * 2026-11-26 it was the one client that, without a PO token, gave the full
   * ladder with every dubbed track, captions and live HLS, and whose
   * byte-range URLs were not revoked during playback.
   */
  async player(
    videoId: string,
    identity: ClientIdentity = VISIONOS,
    options: { reloadToken?: string; poToken?: string } = {},
  ): Promise<PlayerResult & { session: YouTubeSession }> {
    const session = await this.#pool.session();
    const player = identity.deciphers ? await this.#pool.player() : undefined;
    const result = await requestPlayer(
      {
        videoId,
        identity,
        visitorData: session.visitorData,
        player,
        ...options,
      },
      session.fetch,
    );
    this.#pool.report(session, result.unplayable);
    // Stream URLs are bound to the session's address: fetch them with `session.fetch`.
    return { ...result, session };
  }

  /**
   * A video's player response from the first client that will play it:
   * VISIONOS, then WEB. VISIONOS (like ANDROID_VR) refuses some videos
   * outright, "made for kids" ones among them ("This video is not available",
   * seen 2026-11-26), which WEB plays; its VOD formats are SABR-only, so a
   * session on WEB streams over SABR. Members-only, age and bot answers are
   * the same for every client and end the search.
   *
   * When WEB refuses too, its answer stands if it is about this session (a
   * bot check, a sign-in): that is why the video won't play, and it is what
   * the gateway must not cache. VISIONOS's "not available" would hide it.
   *
   * Every caller shares one answer per video: the watch page's details and
   * its playback session ask for the same video within seconds, and so do
   * concurrent viewers. A played answer is handed out again for 10 min (a
   * live one for 30 s), a refusal of the video for 90 s, while its session is
   * still in use; `fresh` (new stream URLs) and `reloadToken` always ask.
   * While YouTube keeps refusing OwnTube itself, asking pauses (`WALL`) and
   * the last refusal is the answer. A refusal of the session is asked again
   * once, on a new session, before it counts (see `#ask`).
   */
  async playable(
    videoId: string,
    options: { reloadToken?: string; fresh?: boolean } = {},
  ): Promise<Playable> {
    const wall = this.#wall;
    if (wall.answer && this.#now() < wall.until) return wall.answer;
    const { reloadToken, fresh } = options;
    const kept = this.#answers.get(videoId);
    if (kept && !fresh && !reloadToken) {
      if (!kept.settled) return kept.answer; // being asked: share it
      if (this.#reusable(kept.settled, this.#now() - kept.at))
        return kept.settled;
    }
    const entry: Answer = {
      at: this.#now(),
      answer: this.#ask(videoId, reloadToken ? { reloadToken } : {}),
    };
    this.#answers.set(videoId, entry);
    this.#sweepAnswers();
    try {
      entry.settled = await entry.answer;
    } catch (error) {
      if (this.#answers.get(videoId) === entry) this.#answers.delete(videoId);
      throw error;
    }
    this.#heard(entry.settled);
    return entry.settled;
  }

  /**
   * `#askOnce`, and once more on a new session when YouTube refused the
   * session rather than the video (a bot check, "try again later"). A fresh
   * visitor usually gets through at once; waiting for the pool's strikes
   * failed the next viewers too (2026-12-03: three refused watch pages in
   * 40 s, then the pause, before playback came back).
   */
  async #ask(
    videoId: string,
    options: { reloadToken?: string },
  ): Promise<Playable> {
    const answer = await this.#askOnce(videoId, options);
    if (!refusesSession(answer.unplayable)) return answer;
    this.#log(
      `youtube refused session for ${videoId} (${answer.unplayable?.reason}); asking again on a new session`,
    );
    this.#pool.retire(answer.session);
    return this.#askOnce(videoId, options);
  }

  async #askOnce(
    videoId: string,
    options: { reloadToken?: string },
  ): Promise<Playable> {
    const first = await this.player(videoId, VISIONOS, options);
    if (
      first.unplayable?.kind !== "unplayable" &&
      first.unplayable?.kind !== "unavailable"
    )
      return first;
    const fallback = await this.player(videoId, WEB, {
      ...options,
      ...(await this.#playerPoToken(videoId)),
    });
    const kind = fallback.unplayable?.kind;
    if (!kind || kind === "bot-check" || kind === "login-required")
      return fallback;
    return first;
  }

  /** Whether a kept answer can be handed out again: young enough, and its session still in use. */
  #reusable(answer: Playable, age: number): boolean {
    if (refusesSession(answer.unplayable)) return false;
    if (!this.#pool.isCurrent(answer.session)) return false;
    const details = answer.raw.videoDetails;
    const limit = answer.unplayable
      ? REUSE.refused
      : details?.isLive || details?.isPostLiveDvr
        ? REUSE.live
        : REUSE.played;
    return age < limit;
  }

  /** Counts session refusals in a row; enough of them pause asking (see `WALL`). */
  #heard(answer: Playable): void {
    const wall = this.#wall;
    if (answer.unplayable === null) {
      this.#wall = {
        strikes: 0,
        pauseMs: WALL.firstMs,
        until: 0,
        answer: undefined,
      };
      return;
    }
    if (!refusesSession(answer.unplayable)) return;
    wall.strikes++;
    if (wall.strikes < WALL.strikes) return;
    wall.until = this.#now() + wall.pauseMs;
    // Handed out for other videos too: only the refusal, nothing of this video.
    wall.answer = {
      ...answer,
      raw: { playabilityStatus: answer.raw.playabilityStatus },
    };
    this.#log(
      `youtube refuses OwnTube (${answer.unplayable.reason}); not asking for ${Math.round(wall.pauseMs / 1000)} s`,
    );
    wall.pauseMs = Math.min(wall.pauseMs * 2, WALL.maxMs);
    // The next refusal after the pause starts the next, longer pause at once.
    wall.strikes = WALL.strikes - 1;
  }

  /** Forgets answers no one can reuse any more, so the map stays small. */
  #sweepAnswers(): void {
    if (this.#answers.size < 1_000) return;
    const now = this.#now();
    for (const [id, entry] of this.#answers)
      if (now - entry.at >= REUSE.played) this.#answers.delete(id);
  }

  /** WEB's player PO token, bound to the video; none when minting fails (the request goes out without). */
  async #playerPoToken(videoId: string): Promise<{ poToken?: string }> {
    if (!this.#poTokens) return {};
    try {
      return { poToken: await this.#poTokens.mint(videoId) };
    } catch (error) {
      this.#log(`po token for ${videoId} failed: ${(error as Error).message}`);
      return {};
    }
  }

  /**
   * youtubei.js on the current YouTube session (its address and visitor
   * data), for the catalogue; replaced when the pool replaces the session.
   */
  async innertube(): Promise<Innertube> {
    const session = await this.#pool.session();
    if (this.#innertube?.sessionId !== session.id) {
      const yt = Innertube.create({
        // Kids requests choose their age level (browse/kids.ts).
        fetch: withKidsAge(session.fetch),
        visitor_data: session.visitorData,
        retrieve_player: false,
        enable_session_cache: false,
        lang: "en",
      });
      this.#innertube = { sessionId: session.id, yt };
      yt.catch(() => {
        if (this.#innertube?.yt === yt) this.#innertube = undefined;
      });
    }
    return this.#innertube.yt;
  }

  /** Gives up on a YouTube session (see `SessionPool.retire`). */
  retire(session: YouTubeSession): void {
    this.#pool.retire(session);
  }
}
