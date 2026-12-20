import { describe, expect, it } from "vitest";
import { isSafari } from "./use-dash-playback";

const UA = {
  safariMac:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15",
  chromeMac:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
  edge: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
  firefoxMac:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0",
  chromeAndroid:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
};

describe("isSafari", () => {
  it("is Safari on a Mac", () => {
    expect(isSafari(UA.safariMac)).toBe(true);
  });
  it("is not a browser that only mentions Safari", () => {
    expect(isSafari(UA.chromeMac)).toBe(false);
    expect(isSafari(UA.edge)).toBe(false);
    expect(isSafari(UA.chromeAndroid)).toBe(false);
    expect(isSafari(UA.firefoxMac)).toBe(false);
  });
});
