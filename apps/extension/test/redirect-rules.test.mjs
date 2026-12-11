import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildRedirectRules,
  normalizeInstanceUrl,
} from "../src/redirect-rules.js";

function applyRules(rules, url) {
  const sorted = [...rules].sort((a, b) => b.priority - a.priority);
  for (const rule of sorted) {
    const regex = new RegExp(rule.condition.regexFilter);
    if (regex.test(url)) {
      const replacement = rule.action.redirect.regexSubstitution.replace(
        /\\(\d+)/g,
        "$$$1",
      );
      return url.replace(regex, replacement);
    }
  }
  return url;
}

describe("normalizeInstanceUrl", () => {
  it("normalizes trailing slashes and defaults bare hostnames to https", () => {
    assert.equal(
      normalizeInstanceUrl("https://owntube.example.com/"),
      "https://owntube.example.com",
    );
    assert.equal(
      normalizeInstanceUrl("owntube.example.com///"),
      "https://owntube.example.com",
    );
    assert.equal(
      normalizeInstanceUrl("http://localhost:3000/"),
      "http://localhost:3000",
    );
  });

  it("rejects empty or non-http(s) URLs", () => {
    assert.equal(normalizeInstanceUrl(""), null);
    assert.equal(normalizeInstanceUrl("   "), null);
    assert.equal(normalizeInstanceUrl("javascript:alert(1)"), null);
    assert.equal(normalizeInstanceUrl("ftp://owntube.example.com"), null);
  });
});

describe("buildRedirectRules", () => {
  it("returns no rules when disabled or URL is empty", () => {
    assert.deepEqual(buildRedirectRules("", { enabled: true }), []);
    assert.deepEqual(
      buildRedirectRules("https://owntube.example.com", { enabled: false }),
      [],
    );
  });

  it("redirects standard, mobile, short, shorts, embed, live, and nocookie URLs", () => {
    const rules = buildRedirectRules("https://owntube.example.com/");

    const cases = [
      [
        "https://www.youtube.com/watch?v=uwNG-jpglJU",
        "https://owntube.example.com/watch?v=uwNG-jpglJU",
      ],
      [
        "https://youtube.com/watch?v=uwNG-jpglJU&t=120s",
        "https://owntube.example.com/watch?v=uwNG-jpglJU&t=120s",
      ],
      [
        "http://m.youtube.com/watch?v=uwNG-jpglJU",
        "https://owntube.example.com/watch?v=uwNG-jpglJU",
      ],
      [
        "https://youtu.be/uwNG-jpglJU",
        "https://owntube.example.com/watch?v=uwNG-jpglJU",
      ],
      [
        "https://youtu.be/uwNG-jpglJU?t=45&si=abc",
        "https://owntube.example.com/watch?v=uwNG-jpglJU&t=45&si=abc",
      ],
      [
        "https://www.youtube.com/shorts/uwNG-jpglJU",
        "https://owntube.example.com/watch?v=uwNG-jpglJU",
      ],
      [
        "https://www.youtube.com/shorts/uwNG-jpglJU?feature=share",
        "https://owntube.example.com/watch?v=uwNG-jpglJU&feature=share",
      ],
      [
        "https://www.youtube.com/embed/uwNG-jpglJU",
        "https://owntube.example.com/watch?v=uwNG-jpglJU",
      ],
      [
        "https://www.youtube.com/live/uwNG-jpglJU",
        "https://owntube.example.com/watch?v=uwNG-jpglJU",
      ],
      [
        "https://www.youtube-nocookie.com/embed/uwNG-jpglJU",
        "https://owntube.example.com/watch?v=uwNG-jpglJU",
      ],
      ["https://www.youtube.com/@mkbhd", "https://owntube.example.com/@mkbhd"],
      [
        "https://www.youtube.com/results?search_query=owntube",
        "https://owntube.example.com/results?search_query=owntube",
      ],
      [
        "https://music.youtube.com/watch?v=uwNG-jpglJU",
        "https://music.youtube.com/watch?v=uwNG-jpglJU",
      ],
      [
        "https://owntube.example.com/watch?v=uwNG-jpglJU",
        "https://owntube.example.com/watch?v=uwNG-jpglJU",
      ],
      [
        "https://github.com/mdbraber/owntube",
        "https://github.com/mdbraber/owntube",
      ],
    ];

    for (const [input, expected] of cases) {
      assert.equal(applyRules(rules, input), expected, `Failed for ${input}`);
    }
  });

  it("redirects music.youtube.com when redirectMusic is enabled", () => {
    const rules = buildRedirectRules("https://owntube.example.com", {
      enabled: true,
      redirectMusic: true,
    });
    assert.equal(
      applyRules(rules, "https://music.youtube.com/watch?v=uwNG-jpglJU"),
      "https://owntube.example.com/watch?v=uwNG-jpglJU",
    );
  });
});
