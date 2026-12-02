import iamcal from "emojibase-data/en/shortcodes/iamcal.json";

/**
 * Slack writes emoji as shortcodes (`:heart:`, `:+1::skin-tone-3:`) in the
 * text it hands out, and memos from Slack keep them. These are Slack's own
 * names (iamcal's emoji-data, via emojibase). A workspace's custom emoji
 * (`:parrot:`) have no Unicode form and stay as written.
 */
const BY_NAME = new Map<string, string>();
for (const [hexcode, names] of Object.entries(
  iamcal as Record<string, string | string[]>,
)) {
  const points = hexcode.split("-").map((h) => Number.parseInt(h, 16));
  // A lone BMP symbol (U+2764 ❤) shows as text without the emoji selector.
  if (points.length === 1 && (points[0] ?? 0) < 0x10000) points.push(0xfe0f);
  const emoji = String.fromCodePoint(...points);
  for (const name of Array.isArray(names) ? names : [names])
    BY_NAME.set(name, emoji);
}

/** Slack's skin-tone-2 … skin-tone-6: the Fitzpatrick modifiers U+1F3FB … U+1F3FF. */
const SKIN_TONE = /^skin-tone-([2-6])$/;

const SHORTCODE = /:([a-z0-9_+-]+):(?::(skin-tone-[2-6]):)?/g;

/** `text` with Slack's standard emoji shortcodes as the emoji themselves. */
export function slackEmoji(text: string): string {
  if (!text.includes(":")) return text;
  return text.replace(SHORTCODE, (whole, name: string, tone?: string) => {
    const emoji = BY_NAME.get(name);
    if (!emoji) return whole;
    const t = tone?.match(SKIN_TONE)?.[1];
    if (!t) return emoji;
    // The modifier follows the base character, in place of its emoji selector.
    return emoji.replace(/️$/, "") + String.fromCodePoint(0x1f3f9 + Number(t));
  });
}
