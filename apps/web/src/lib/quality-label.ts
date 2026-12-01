/**
 * The quality name for a video frame size, as YouTube names it: by the 16:9
 * box the frame fills, not its raw height. A 2:1 video at 1920×960 is
 * "1080p" (full-HD width), a 2.39:1 film at 1920×804 too, and a vertical
 * 1080×1920 short is "1080p" as well (its short side).
 */
const LADDER = [144, 240, 360, 480, 720, 1080, 1440, 2160, 4320];

export function qualityLabelHeight(width: number, height: number): number {
  if (!(width > 0) || !(height > 0)) return Math.max(0, Math.round(height));
  const long = Math.max(width, height);
  const short = Math.min(width, height);
  const equivalent = Math.max(short, (long * 9) / 16);
  // Snap to the standard rung it rounds to (encoders trim a few pixels:
  // 426×240 is "240p", 854×428 "480p").
  for (const rung of LADDER) {
    if (equivalent <= rung * 1.04) return rung;
  }
  return Math.round(equivalent);
}

export function qualityLabel(width: number, height: number): string {
  const h = qualityLabelHeight(width, height);
  return h > 0 ? `${h}p` : "?";
}

/** The tallest of an engine's renditions, for "Max available" in stats for nerds (by area, then frame rate). */
export function tallest(
  renditions: readonly {
    width?: number | null;
    height?: number | null;
    frameRate?: number | null;
  }[],
): { width: number; height: number; frameRate?: number } | undefined {
  let best: { width: number; height: number; frameRate?: number } | undefined;
  for (const r of renditions) {
    const width = r.width ?? 0;
    const height = r.height ?? 0;
    if (!(width > 0 && height > 0)) continue;
    const area = width * height;
    const fps = r.frameRate ?? 0;
    if (
      !best ||
      area > best.width * best.height ||
      (area === best.width * best.height && fps > (best.frameRate ?? 0))
    ) {
      best = { width, height, ...(fps > 0 ? { frameRate: fps } : {}) };
    }
  }
  return best;
}
