import { describe, expect, it } from "vitest";
import {
  formatMemoTime,
  memoDisplayText,
  memoPlainText,
  memoSourceLabel,
} from "@/lib/memos";

const local = (y: number, m: number, d: number, h: number, min: number) =>
  Math.floor(new Date(y, m, d, h, min).getTime() / 1000);

describe("formatMemoTime", () => {
  const now = new Date(2026, 10, 27, 18, 0);
  it("is day, month and time this year", () => {
    expect(formatMemoTime(local(2026, 10, 27, 14, 32), now)).toBe(
      "27 Nov 14:32",
    );
    expect(formatMemoTime(local(2026, 0, 3, 9, 5), now)).toBe("3 Jan 09:05");
  });
  it("adds the year for other years", () => {
    expect(formatMemoTime(local(2025, 10, 27, 14, 32), now)).toBe(
      "27 Nov 2025 14:32",
    );
  });
});

describe("memoSourceLabel", () => {
  const base = { url: null, label: null, author: null };
  it("says You for a memo typed here", () => {
    expect(memoSourceLabel({ ...base, kind: "direct" })).toBe("You");
  });
  it("names who and where for Slack, with what is known", () => {
    const slack = {
      kind: "slack" as const,
      url: "https://acme.slack.com/archives/C1/p1",
    };
    expect(
      memoSourceLabel({ ...slack, label: "#design", author: "Anna" }),
    ).toBe("Anna in #design");
    expect(memoSourceLabel({ ...slack, label: "#design", author: null })).toBe(
      "#design",
    );
    expect(memoSourceLabel({ ...slack, label: null, author: "Anna" })).toBe(
      "Anna",
    );
    expect(memoSourceLabel({ ...slack, label: null, author: null })).toBe(
      "Slack",
    );
  });
  it("uses a link's label, else its host", () => {
    const link = {
      kind: "link" as const,
      url: "https://www.example.com/a/b",
      author: null,
    };
    expect(memoSourceLabel({ ...link, label: "Blog post" })).toBe("Blog post");
    expect(memoSourceLabel({ ...link, label: null })).toBe("example.com");
  });
});

describe("memoPlainText", () => {
  it("drops emphasis and code marks", () => {
    expect(memoPlainText("**Bold** and _it_ and *it* and ~~gone~~ `x`")).toBe(
      "Bold and it and it and gone x",
    );
  });
  it("keeps link text, with the address when asked", () => {
    const md =
      "See [the thread](https://acme.slack.com/p1) and <https://x.org/a>";
    expect(memoPlainText(md)).toBe("See the thread and https://x.org/a");
    expect(memoPlainText(md, { urls: true })).toBe(
      "See the thread (https://acme.slack.com/p1) and https://x.org/a",
    );
  });
  it("leaves underscores inside words and URLs alone", () => {
    expect(memoPlainText("snake_case https://x.org/a_b_c")).toBe(
      "snake_case https://x.org/a_b_c",
    );
  });
});

describe("memoDisplayText", () => {
  const V = "GmsF3KhH7pU";
  it("drops a line that only links to the same video, and the Slack link", () => {
    expect(
      memoDisplayText(
        `<https://www.youtube.com/watch?v=${V}>\n\nWhat a sound\n\n[View in Slack](https://x.slack.com/archives/C1/p1)`,
        V,
      ),
    ).toBe("What a sound");
    expect(memoDisplayText(`https://youtu.be/${V}\nNice`, V)).toBe("Nice");
    expect(
      memoDisplayText(`[youtu.be/${V}](https://youtu.be/${V})\nNice`, V),
    ).toBe("Nice");
  });
  it("drops the video's own link inside a sentence too, but not other links", () => {
    expect(
      memoDisplayText(
        `Hele presentatie online gezet [https://youtu.be/${V}](https://youtu.be/${V}?si=abc)\n\nKlopt dat?`,
        V,
      ),
    ).toBe("Hele presentatie online gezet\n\nKlopt dat?");
    expect(
      memoDisplayText(
        `Great channel: <https://www.youtube.com/watch?v=${V}>.`,
        V,
      ),
    ).toBe("Great channel:.");
    expect(memoDisplayText("https://youtu.be/aaaaaaaaaaa", V)).toBe(
      "https://youtu.be/aaaaaaaaaaa",
    );
    const other = "See [this](https://example.com/x) first";
    expect(memoDisplayText(other, V)).toBe(other);
  });
  it("keeps words linked to the video, without the link", () => {
    expect(
      memoDisplayText(
        `Hoop dat [deze](https://www.youtube.com/watch?v=${V}) zo slecht wordt\n\n[View in Slack](https://x.slack.com/p1)`,
        V,
      ),
    ).toBe("Hoop dat deze zo slecht wordt");
    expect(
      memoDisplayText(
        `Hoop dat [deze](https://youtu.be/${V}) goed is :sweat_smile: :megusta:`,
        V,
      ),
    ).toBe("Hoop dat deze goed is :sweat_smile: :megusta:");
    expect(
      memoDisplayText(`Kijk [hier](https://youtu.be/${V}?t=90) even`, V),
    ).toBe(`Kijk [hier](/watch?v=${V}&t=90) even`);
  });
  it("keeps the moment a link points at, as a short link", () => {
    expect(
      memoDisplayText(
        `ja, makkelijk parkeren! [youtu.be/${V}?si=…&t=151](https://youtu.be/${V}?si=GSg&t=151)\n\n[View in Slack](https://x.slack.com/archives/C1/p1)`,
        V,
      ),
    ).toBe(`ja, makkelijk parkeren! [2:31](/watch?v=${V}&t=151)`);
    expect(memoDisplayText(`https://youtu.be/${V}?t=1h2m3s`, V)).toBe(
      `[1:02:03](/watch?v=${V}&t=3723)`,
    );
  });
  it("can end up empty", () => {
    expect(
      memoDisplayText(
        `https://youtu.be/${V}\n\n[View in Slack](https://x.slack.com/p1)`,
        V,
      ),
    ).toBe("");
  });
});
