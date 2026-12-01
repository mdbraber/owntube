import { describe, expect, it } from "vitest";
import {
  popHistory,
  previousAction,
  pushHistory,
  QUEUE_HISTORY_MAX,
  removeFromQueue,
  requeueFront,
} from "@/lib/watch-queue-nav";

const a = { href: "/watch?v=aaaaaaaaaaa", title: "A" };
const b = { href: "/watch?v=bbbbbbbbbbb", title: "B" };
const c = { href: "/watch?v=ccccccccccc", title: "C" };

describe("previousAction", () => {
  it("restarts after the first few seconds, even with history", () => {
    expect(previousAction(3.5, [a])).toBe("restart");
  });
  it("goes back near the start when there is history", () => {
    expect(previousAction(1, [a])).toBe("back");
    expect(previousAction(3, [a])).toBe("back");
  });
  it("restarts near the start when there is nothing to go back to", () => {
    expect(previousAction(0, [])).toBe("restart");
  });
});

describe("history", () => {
  it("pushes most recent last and pops it first", () => {
    const h = pushHistory(pushHistory([], a), b);
    expect(h).toEqual([a, b]);
    expect(popHistory(h)).toEqual([b, [a]]);
  });
  it("does not repeat an entry, moving it to the end instead", () => {
    expect(pushHistory([a, b], a)).toEqual([b, a]);
  });
  it("keeps only the most recent entries", () => {
    let h: { href: string; title: string }[] = [];
    for (let i = 0; i < QUEUE_HISTORY_MAX + 5; i++) {
      h = pushHistory(h, { href: `/watch?v=${i}`, title: String(i) });
    }
    expect(h).toHaveLength(QUEUE_HISTORY_MAX);
    expect(h[0]?.title).toBe("5");
  });
  it("pops nothing from an empty history", () => {
    expect(popHistory([])).toEqual([null, []]);
  });
});

describe("queue edits", () => {
  it("requeues at the front, moving an existing entry", () => {
    expect(requeueFront([b, c], a)).toEqual([a, b, c]);
    expect(requeueFront([b, a, c], a)).toEqual([a, b, c]);
  });
  it("removes by href", () => {
    expect(removeFromQueue([a, b, c], b.href)).toEqual([a, c]);
  });
});
