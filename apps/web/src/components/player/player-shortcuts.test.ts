import { describe, expect, it } from "vitest";
import { chapterTarget, stepRate } from "./player-shortcuts";

describe("stepRate", () => {
  it("steps through the speeds the menu offers", () => {
    expect(stepRate(1, 1)).toBe(1.25);
    expect(stepRate(1, -1)).toBe(0.75);
  });
  it("stays put at either end", () => {
    expect(stepRate(2, 1)).toBe(2);
    expect(stepRate(0.5, -1)).toBe(0.5);
  });
  it("snaps an off-list speed to its neighbour", () => {
    expect(stepRate(1.1, 1)).toBe(1.25);
    expect(stepRate(1.1, -1)).toBe(1);
  });
});

describe("chapterTarget", () => {
  const chapters = [
    { startSeconds: 0, title: "Intro" },
    { startSeconds: 60, title: "One" },
    { startSeconds: 120, title: "Two" },
  ];
  it("goes to the next chapter", () => {
    expect(chapterTarget(chapters, 30, 1)).toBe(60);
    expect(chapterTarget(chapters, 60, 1)).toBe(120);
  });
  it("has no next chapter after the last", () => {
    expect(chapterTarget(chapters, 130, 1)).toBeNull();
  });
  it("goes back to the start of this chapter", () => {
    expect(chapterTarget(chapters, 90, -1)).toBe(60);
  });
  it("goes to the chapter before just after a chapter starts", () => {
    expect(chapterTarget(chapters, 61, -1)).toBe(0);
  });
  it("needs chapters", () => {
    expect(chapterTarget([], 10, 1)).toBeNull();
  });
});
