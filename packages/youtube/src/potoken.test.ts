import { describe, expect, it } from "vitest";
import { homeChallenge, homeConfig, unescapeJsString } from "./potoken.ts";

// The shape of youtube.com's home page (2026-12-02): ytcfg.set({...}) and a
// ytAtN call whose 'R' is JSON in a single-quoted JS string with \x escapes.
const challenge = {
  responseContext: {},
  bgChallenge: {
    interpreterUrl: {
      privateDoNotAccessOrElseTrustedResourceUrlWrappedValue:
        "//www.google.com/js/th/abc.js",
    },
    program: "PROGRAM",
    globalName: "trayride",
  },
};
const escaped = JSON.stringify(challenge)
  .replace(/[{}"[\]]/g, (c) => `\\x${c.charCodeAt(0).toString(16)}`)
  .replace(/\//g, "\\/");
const html = `<script>ytcfg.set({"VISITOR_DATA":"Cgt","INNERTUBE_CLIENT_VERSION":"2.20261130.09.00"});</script>
<script>(function(){window.ytAtN({'R': '${escaped}','T': 'AZd7'});})();</script>`;

describe("home page parsing", () => {
  it("reads ytcfg", () => {
    expect(homeConfig(html)).toEqual({
      VISITOR_DATA: "Cgt",
      INNERTUBE_CLIENT_VERSION: "2.20261130.09.00",
    });
  });

  it("reads the BotGuard challenge out of its escaped JS string", () => {
    expect(homeChallenge(html)).toEqual({
      interpreterUrl: "//www.google.com/js/th/abc.js",
      program: "PROGRAM",
      globalName: "trayride",
    });
  });

  it("fails clearly when the page has no challenge (a consent page)", () => {
    expect(() => homeChallenge("<html></html>")).toThrow(/no BotGuard/);
  });

  it("unescapes JS string escapes", () => {
    expect(unescapeJsString("\\x7b\\u0041\\/\\'\\n\\\\")).toBe("{A/'\n\\");
  });
});
