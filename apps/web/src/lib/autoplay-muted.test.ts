import { describe, expect, it } from "vitest";
import {
  AUTOPLAY_MUTED_EVENT,
  autoplayWithMutedFallback,
} from "@/lib/autoplay-muted";

/** A media element whose play() is refused while `refuse(muted)` says so. */
function fakeMedia(refuse: (muted: boolean) => string | null) {
  const events: string[] = [];
  const el = {
    muted: false,
    plays: 0,
    play() {
      el.plays += 1;
      const name = refuse(el.muted);
      return name
        ? Promise.reject(Object.assign(new Error(name), { name }))
        : Promise.resolve();
    },
    dispatchEvent(e: Event) {
      events.push(e.type);
      return true;
    },
  };
  return { el, events, media: el as unknown as HTMLMediaElement };
}

describe("autoplayWithMutedFallback", () => {
  it("plays unmuted when the browser allows it", async () => {
    const { el, events, media } = fakeMedia(() => null);
    await autoplayWithMutedFallback(media);
    expect(el.muted).toBe(false);
    expect(el.plays).toBe(1);
    expect(events).toEqual([]);
  });

  it("starts muted and says so when unmuted autoplay is refused", async () => {
    const { el, events, media } = fakeMedia((muted) =>
      muted ? null : "NotAllowedError",
    );
    await autoplayWithMutedFallback(media);
    expect(el.muted).toBe(true);
    expect(el.plays).toBe(2);
    expect(events).toEqual([AUTOPLAY_MUTED_EVENT]);
  });

  it("leaves the element unmuted when muted playback is refused too", async () => {
    const { el, events, media } = fakeMedia(() => "NotAllowedError");
    await autoplayWithMutedFallback(media);
    expect(el.muted).toBe(false);
    expect(events).toEqual([]);
  });

  it("doesn't mute for failures other than the autoplay policy", async () => {
    const { el, events, media } = fakeMedia(() => "AbortError");
    await autoplayWithMutedFallback(media);
    expect(el.muted).toBe(false);
    expect(el.plays).toBe(1);
    expect(events).toEqual([]);
  });

  it("leaves an element the viewer muted alone", async () => {
    const { el, events, media } = fakeMedia(() => "NotAllowedError");
    el.muted = true;
    await autoplayWithMutedFallback(media);
    expect(el.muted).toBe(true);
    expect(el.plays).toBe(1);
    expect(events).toEqual([]);
  });
});
