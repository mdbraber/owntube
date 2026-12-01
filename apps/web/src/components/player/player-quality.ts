"use client";

import type { DashQualityState } from "@/hooks/use-dash-playback";
import type { HlsQualityState } from "@/hooks/use-hls-vod-playback";

export type QualityModel =
  | {
      kind: "progressive";
      index: number;
      setIndex: (i: number, seekSeconds?: number) => void;
      items: { label: string }[];
      /**
       * When item 0 is "Auto": the quality it is playing right now ("720p"),
       * shown as "Auto (720p)". Kept apart from `items` so the menu's item
       * list (and anything keyed on it) stays stable while ABR switches.
       */
      autoPlaying?: string;
    }
  | { kind: "none" };

/** A menu row's text: "Auto (720p)" for the Auto row while it is playing something. */
export function qualityItemLabel(quality: QualityModel, i: number): string {
  if (quality.kind !== "progressive") return "";
  const label = quality.items[i]?.label ?? "";
  return i === 0 && quality.autoPlaying
    ? `${label} (${quality.autoPlaying})`
    : label;
}

/**
 * The quality menu for a dash.js stream: a synthetic "Auto" (capped ABR) at
 * index 0, then dash.js's own representations. QualityModel is index-based
 * (menu position) while useDashPlayback works in representation ids (stable
 * regardless of dash.js's bitrate-filtered array reordering) — this is the
 * translation between the two. No selector before the manifest has parsed.
 */
export function dashQualityModel(dash: DashQualityState): QualityModel {
  if (dash.items.length === 0) return { kind: "none" };
  const activeItemIndex = dash.items.findIndex((it) => it.id === dash.activeId);
  return {
    kind: "progressive",
    items: [{ label: "Auto" }, ...dash.items],
    autoPlaying: dash.items[activeItemIndex]?.label,
    index:
      dash.mode === "auto" ? 0 : activeItemIndex >= 0 ? activeItemIndex + 1 : 0,
    setIndex: (i: number) => {
      if (i === 0) {
        dash.setQuality(null);
        return;
      }
      const picked = dash.items[i - 1];
      if (picked) dash.setQuality(picked.id);
    },
  };
}

/**
 * The quality menu for hls.js: "Auto" (hls.js ABR) at index 0, then its
 * levels. Native HLS (iPhone/iPad) has no level API, so no selector there.
 */
export function hlsQualityModel(hls: HlsQualityState): QualityModel {
  if (hls.items.length < 2) return { kind: "none" };
  const activeItemIndex = hls.items.findIndex(
    (it) => it.level === hls.activeLevel,
  );
  return {
    kind: "progressive",
    items: [{ label: "Auto" }, ...hls.items],
    autoPlaying: hls.items[activeItemIndex]?.label,
    index: hls.auto ? 0 : activeItemIndex >= 0 ? activeItemIndex + 1 : 0,
    setIndex: (i: number) => {
      if (i === 0) {
        hls.setLevel(null);
        return;
      }
      const picked = hls.items[i - 1];
      if (picked) hls.setLevel(picked.level);
    },
  };
}

export type AudioModel =
  | {
      kind: "tracks";
      index: number;
      setIndex: (i: number) => void;
      items: { label: string }[];
    }
  | { kind: "none" };

export function qualityShortLabel(quality: QualityModel): string {
  if (quality.kind === "progressive") {
    const raw = qualityItemLabel(quality, quality.index);
    const head = raw.split(/\s*·\s*/)[0]?.trim() ?? raw;
    return head || "—";
  }
  return "—";
}
