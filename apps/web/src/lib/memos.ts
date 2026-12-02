/** Longest memo text accepted (plain text). */
export const MEMO_TEXT_MAX_LEN = 5000;

/** Cards shown before "Show N earlier memos". */
export const MEMOS_VISIBLE_DEFAULT = 3;

export type MemoSourceView = {
  kind: "direct" | "slack" | "link";
  url: string | null;
  label: string | null;
  author: string | null;
};

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Short local time for a memo header: "27 Nov 14:32", with the year added
 * when it isn't the current one ("27 Nov 2025 14:32").
 */
export function formatMemoTime(
  unixSec: number,
  now: Date = new Date(),
): string {
  const d = new Date(unixSec * 1000);
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]}`;
  const year =
    d.getFullYear() === now.getFullYear() ? "" : ` ${d.getFullYear()}`;
  return `${day}${year} ${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

/** Full local date and time, for the hover title. */
export function formatMemoTimeFull(unixSec: number): string {
  return new Date(unixSec * 1000).toLocaleString(undefined, {
    dateStyle: "full",
    timeStyle: "short",
  });
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/**
 * Who / where a memo came from, as its header shows it: "You" for a memo typed
 * here, "Anna in #design" for Slack (falling back to whichever part is known),
 * and the label or host name for any other link.
 */
export function memoSourceLabel(source: MemoSourceView): string {
  if (source.kind === "direct") return "You";
  if (source.kind === "slack") {
    if (source.author && source.label) {
      return `${source.author} in ${source.label}`;
    }
    return source.author ?? source.label ?? "Slack";
  }
  if (source.label) return source.label;
  return source.url ? hostOf(source.url) : "Link";
}

/**
 * A memo's Markdown as plain text, for a tooltip or a podcast description:
 * emphasis and code marks go, a link keeps its text (and, with `urls`, its
 * address in brackets).
 */
export function memoPlainText(
  markdown: string,
  opts: { urls?: boolean } = {},
): string {
  return markdown
    .replace(/!?\[([^\]]*)\]\((\S+?)\)/g, (_, text: string, url: string) =>
      opts.urls && text !== url && /^https?:/.test(url)
        ? `${text} (${url})`
        : text || url,
    )
    .replace(/<(https?:\/\/[^>\s]+)>/g, "$1")
    .replace(/```[a-z]*\n?/gi, "")
    .replace(/(\*\*|__|~~|`)/g, "")
    .replace(/(^|[\s(])[*_](\S(?:.*?\S)?)[*_](?=[\s).,;:!?]|$)/gm, "$1$2")
    .trim();
}

/** Seconds from a YouTube `t` / `start` value: "151", "151s", "2m31s", "1h2m3s". */
function startSeconds(url: string): number | null {
  const m = url.match(/[?&#](?:t|start)=([0-9hms]+)/);
  if (!m?.[1]) return null;
  const v = m[1];
  if (/^\d+s?$/.test(v)) return Number.parseInt(v, 10) || null;
  const p = v.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/);
  if (!p) return null;
  const sec =
    Number(p[1] ?? 0) * 3600 + Number(p[2] ?? 0) * 60 + Number(p[3] ?? 0);
  return sec > 0 ? sec : null;
}

function clock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h > 0 ? `${h}:${pad2(m)}:${pad2(s)}` : `${m}:${pad2(s)}`;
}

/**
 * What a link to the memo's own video becomes: nothing (the memo already sits
 * on that video), or, when it points at a moment, that moment as a short
 * link ("2:31").
 */
function ownVideoLink(url: string, videoId: string): string {
  const sec = startSeconds(url);
  return sec ? `[${clock(sec)}](/watch?v=${videoId}&t=${sec})` : "";
}

const MD_LINK = /\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g;
const AUTO_LINK = /<(https?:\/\/[^>\s]+)>/g;
const BARE_URL = /(?<![(<[])\bhttps?:\/\/[^\s)>\]]+/g;
/** Link text that is just an address (`https://…`, `youtu.be/…`, `www.…`). */
const LINK_TEXT_IS_URL =
  /^(?:https?:\/\/|www\.|(?:m\.|music\.)?youtu(?:\.be|be\.com)\/)\S*$/i;
const SLACK_LINK = /\[View (?:in|on) Slack\]\([^)\s]+\)/gi;

/**
 * A memo's Markdown as shown beside or under its video: links to that same
 * video go (or shrink to the moment they point at); words linked to it stay
 * as plain words, and so does a "View in
 * Slack" link (the memo's header links to the message). May be empty: a
 * memo that was only the link still shows who shared it and when.
 */
export function memoDisplayText(markdown: string, videoId: string): string {
  const own = (url: string) => url.includes(videoId);
  return markdown
    .replace(SLACK_LINK, "")
    .replace(MD_LINK, (all, text: string, url: string) => {
      if (!own(url) && !own(text)) return all;
      // The link's text is the address itself: it goes with the link.
      if (LINK_TEXT_IS_URL.test(text.trim()) || own(text))
        return ownVideoLink(url, videoId);
      // Words linked to the video ("deze"): keep the words, drop the link,
      // or point them at the moment the link pointed at.
      const sec = startSeconds(url);
      return sec ? `[${text}](/watch?v=${videoId}&t=${sec})` : text;
    })
    .replace(AUTO_LINK, (all, url: string) =>
      own(url) ? ownVideoLink(url, videoId) : all,
    )
    .replace(BARE_URL, (url) => (own(url) ? ownVideoLink(url, videoId) : url))
    .split("\n")
    .map((line) =>
      line
        .replace(/[ \t]{2,}/g, " ")
        // Only punctuation that ends a word ("gezet ." from a removed link),
        // not the colon opening a Slack emoji code (" :megusta:").
        .replace(/ +([.,;:!?)])(?=\s|$)/g, "$1")
        .replace(/\( *\)/g, "")
        .trimEnd(),
    )
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
