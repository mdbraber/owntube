/**
 * YouTube's automatic captions pin every cue to the left edge: each timing
 * line ends `align:start position:0%`. Players that honour cue settings
 * (ExoPlayer on Android TV, AVPlayer on tvOS) then draw them flush left. Drop
 * the horizontal settings so cues fall back to the WebVTT default, centred;
 * vertical ones (`line:`) stay.
 */
export function centerCues(vtt: string): string {
  return vtt.replace(/^(\S+ --> \S+)([^\n]*)$/gm, (_, timing, settings) => {
    const kept = (settings as string)
      .trim()
      .split(/\s+/)
      .filter((s) => s && !/^(align|position|size):/.test(s));
    return kept.length ? `${timing} ${kept.join(" ")}` : timing;
  });
}
