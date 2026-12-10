/**
 * Autoplay that survives the browser's autoplay policy.
 *
 * Safari (iPhone and iPad above all) refuses unmuted autoplay without a recent
 * user gesture, and a watch page reached by a client-side navigation has
 * usually lost it by the time the source is ready. The video then sat paused
 * at 0:00 until the viewer touched it. Like YouTube, start it muted instead and
 * offer to unmute: the element dispatches `AUTOPLAY_MUTED_EVENT`, which the
 * player adapter turns into a "Tap to unmute" prompt.
 */

/** Dispatched on the media element after it started muted because of the policy. */
export const AUTOPLAY_MUTED_EVENT = "ot:autoplay-muted";

function isAutoplayPolicyError(err: unknown): boolean {
  return (
    typeof err === "object" &&
    err !== null &&
    (err as { name?: unknown }).name === "NotAllowedError"
  );
}

/**
 * Play muted after the browser refused unmuted playback. Leaves the element
 * unmuted again when even muted playback is refused.
 */
export function retryAutoplayMuted(el: HTMLMediaElement): Promise<void> {
  if (el.muted) return Promise.resolve();
  el.muted = true;
  return el.play().then(
    () => {
      el.dispatchEvent(new Event(AUTOPLAY_MUTED_EVENT));
    },
    () => {
      el.muted = false;
    },
  );
}

/**
 * `el.play()` for autoplay: unmuted first, muted when the autoplay policy
 * refuses that. Never rejects; other failures (an aborted load, a source
 * error) are left to the element's own error handling.
 */
export function autoplayWithMutedFallback(el: HTMLMediaElement): Promise<void> {
  return el.play().catch((err: unknown) => {
    if (isAutoplayPolicyError(err)) return retryAutoplayMuted(el);
  });
}
