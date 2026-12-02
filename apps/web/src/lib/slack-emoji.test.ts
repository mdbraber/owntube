import { describe, expect, it } from "vitest";
import { slackEmoji } from "@/lib/slack-emoji";

describe("slackEmoji", () => {
  it("turns Slack's shortcodes into emoji", () => {
    expect(slackEmoji("wow :heart:")).toBe("wow ❤️");
    expect(slackEmoji(":joy::sob:")).toBe("😂😭");
    expect(slackEmoji("Doe mij deze :heart_eyes:")).toBe("Doe mij deze 😍");
  });

  it("uses Slack's names, not GitHub's", () => {
    expect(slackEmoji(":smiling_face_with_3_hearts:")).toBe("🥰");
    expect(slackEmoji(":thinking_face: :face_vomiting:")).toBe("🤔 🤮");
  });

  it("applies a skin tone", () => {
    expect(slackEmoji(":+1::skin-tone-3:")).toBe("👍🏼");
  });

  it("leaves custom emoji, times and URLs alone", () => {
    expect(slackEmoji(":megusta: om 12:30:45")).toBe(":megusta: om 12:30:45");
    expect(slackEmoji("https://example.com:8080/a")).toBe(
      "https://example.com:8080/a",
    );
  });
});
