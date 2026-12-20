// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { SponsorBlockSegment } from "@/lib/sponsorblock";
import type { SponsorBlockPrefs } from "@/lib/sponsorblock-prefs";
import { useSponsorBlockAutoSkip } from "./use-sponsorblock-auto-skip";

(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

const intro = {
  uuid: "intro",
  category: "intro",
  startSeconds: 0,
  endSeconds: 84.6,
} as SponsorBlockSegment;
const prefs = { enabled: true, autoSkip: true } as SponsorBlockPrefs;

type State = { currentTime: number; canPlay: boolean };

function Harness(props: State & { seek: (t: number) => void }) {
  useSponsorBlockAutoSkip({
    adapter: {
      currentTime: props.currentTime,
      canPlay: props.canPlay,
      paused: false,
      seek: props.seek,
    },
    segments: [intro],
    prefs,
    isScrubbing: false,
    videoId: "PkZNo7MFNFg",
  });
  return null;
}

let root: Root;
let seek: ReturnType<typeof vi.fn<(t: number) => void>>;
const render = (s: State) =>
  act(() => root.render(createElement(Harness, { ...s, seek })));

beforeEach(() => {
  vi.useFakeTimers();
  seek = vi.fn();
  root = createRoot(document.createElement("div"));
});
afterEach(() => {
  act(() => root.unmount());
  vi.useRealTimers();
});

describe("useSponsorBlockAutoSkip", () => {
  it("waits until the video can play", () => {
    render({ currentTime: 0, canPlay: false });
    expect(seek).not.toHaveBeenCalled();
    render({ currentTime: 0.1, canPlay: true });
    expect(seek).toHaveBeenCalledTimes(1);
  });

  it("skips again when the player started over at 0:00", () => {
    render({ currentTime: 0.1, canPlay: true });
    expect(seek).toHaveBeenCalledTimes(1);
    // The player loads and starts from 0, undoing the skip.
    render({ currentTime: 0.2, canPlay: true });
    expect(seek).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(2000);
    render({ currentTime: 0.5, canPlay: true });
    expect(seek).toHaveBeenCalledTimes(2);
  });

  it("leaves a segment alone once the skip landed", () => {
    render({ currentTime: 0.1, canPlay: true });
    render({ currentTime: 85, canPlay: true });
    vi.advanceTimersByTime(2000);
    // The viewer went back into the intro on purpose.
    render({ currentTime: 10, canPlay: true });
    expect(seek).toHaveBeenCalledTimes(1);
  });

  it("gives up after a few tries", () => {
    for (let i = 0; i < 6; i++) {
      render({ currentTime: 1 + i * 0.1, canPlay: true });
      vi.advanceTimersByTime(2000);
    }
    expect(seek).toHaveBeenCalledTimes(3);
  });
});
