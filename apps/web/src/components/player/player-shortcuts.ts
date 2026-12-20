import { PLAYBACK_RATES } from "@/components/player/player-constants";
import type { VideoChapter } from "@/lib/video-chapters";

/**
 * The player's keyboard shortcuts, as on YouTube, for the `?` overview.
 * `player-keyboard.ts` handles them; keep the two in step.
 */
export const SHORTCUT_SECTIONS: {
  title: string;
  items: { keys: string[][]; label: string }[];
}[] = [
  {
    title: "Playback",
    items: [
      { keys: [["K"], ["Space"]], label: "Play / pause" },
      { keys: [["J"]], label: "Back 10 seconds" },
      { keys: [["L"]], label: "Forward 10 seconds" },
      { keys: [["←"]], label: "Back 5 seconds" },
      { keys: [["→"]], label: "Forward 5 seconds" },
      { keys: [["0"], ["…"], ["9"]], label: "Go to 0% … 90% of the video" },
      { keys: [["Home"]], label: "Go to the start" },
      { keys: [["End"]], label: "Go to the end" },
      {
        keys: [
          ["Ctrl", "←"],
          ["⌥", "←"],
        ],
        label: "Previous chapter",
      },
      {
        keys: [
          ["Ctrl", "→"],
          ["⌥", "→"],
        ],
        label: "Next chapter",
      },
      { keys: [[","]], label: "Previous frame" },
      { keys: [["."]], label: "Next frame" },
      { keys: [["<"]], label: "Slower" },
      { keys: [[">"]], label: "Faster" },
      { keys: [["Shift", "P"]], label: "Previous video" },
      { keys: [["Shift", "N"]], label: "Next video" },
    ],
  },
  {
    title: "General",
    items: [
      { keys: [["F"]], label: "Full screen" },
      { keys: [["T"]], label: "Cinema (theater) mode" },
      { keys: [["I"]], label: "Picture-in-picture" },
      { keys: [["M"]], label: "Mute / unmute" },
      { keys: [["↑"]], label: "Volume up (player focused)" },
      { keys: [["↓"]], label: "Volume down (player focused)" },
      { keys: [["C"]], label: "Captions on / off" },
      { keys: [["/"]], label: "Search" },
      { keys: [["?"]], label: "Keyboard shortcuts" },
      { keys: [["Esc"]], label: "Close a menu or cinema mode" },
    ],
  },
];

/** The speed one step slower or faster than `rate`, or `rate` at the ends. */
export function stepRate(rate: number, dir: -1 | 1): number {
  if (dir > 0) return PLAYBACK_RATES.find((r) => r > rate + 1e-6) ?? rate;
  return [...PLAYBACK_RATES].reverse().find((r) => r < rate - 1e-6) ?? rate;
}

/**
 * Where a chapter key goes from `now`: the next chapter's start, or (back)
 * the start of the current chapter, or of the one before when `now` is
 * within a few seconds of its start (as YouTube does). Null when there is
 * nowhere to go.
 */
export function chapterTarget(
  chapters: VideoChapter[],
  now: number,
  dir: -1 | 1,
): number | null {
  const starts = chapters.map((c) => c.startSeconds).sort((a, b) => a - b);
  if (starts.length === 0) return null;
  if (dir > 0) return starts.find((s) => s > now + 0.5) ?? null;
  const earlier = starts.filter((s) => s < now - 3);
  return earlier.length > 0 ? (earlier[earlier.length - 1] as number) : 0;
}
