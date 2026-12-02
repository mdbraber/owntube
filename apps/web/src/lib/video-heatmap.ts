import type { VideoHeatmap } from "@/server/catalog/types";

/** The heatmap's SVG drawing box; stretched to the bar with `preserveAspectRatio="none"`. */
export const HEATMAP_VIEW_WIDTH = 1000;
export const HEATMAP_VIEW_HEIGHT = 100;
/** Unreplayed stretches keep a thin base, as on youtube.com (its 4dp of 40dp). */
const BASE_HEIGHT = 10;

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * The "Most replayed" graph as a closed SVG path over the bar's width: a
 * smooth curve through each bucket's middle, filled down to the bottom edge.
 * Buckets past the end (YouTube rounds their length up) are cut off; null
 * when there is nothing to draw.
 */
export function heatmapPath(
  heatmap: VideoHeatmap,
  durationSeconds: number,
): string | null {
  const durationMs = durationSeconds * 1000;
  if (!(durationMs > 0) || !(heatmap.bucketMs > 0)) return null;
  const points = heatmap.intensities.flatMap((intensity, i) => {
    const startMs = i * heatmap.bucketMs;
    if (startMs >= durationMs) return [];
    const midMs = Math.min(startMs + heatmap.bucketMs / 2, durationMs);
    const level = Math.min(1, Math.max(0, intensity));
    return [
      {
        x: (midMs / durationMs) * HEATMAP_VIEW_WIDTH,
        y:
          HEATMAP_VIEW_HEIGHT -
          (BASE_HEIGHT + level * (HEATMAP_VIEW_HEIGHT - BASE_HEIGHT)),
      },
    ];
  });
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) return null;
  const parts = [`M0 ${HEATMAP_VIEW_HEIGHT}`, `L0 ${round(first.y)}`];
  parts.push(`L${round(first.x)} ${round(first.y)}`);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;
    // Horizontal tangents at every point: smooth, and never overshooting.
    const mid = round((a.x + b.x) / 2);
    parts.push(
      `C${mid} ${round(a.y)} ${mid} ${round(b.y)} ${round(b.x)} ${round(b.y)}`,
    );
  }
  parts.push(
    `L${HEATMAP_VIEW_WIDTH} ${round(last.y)}`,
    `L${HEATMAP_VIEW_WIDTH} ${HEATMAP_VIEW_HEIGHT}`,
    "Z",
  );
  return parts.join(" ");
}
