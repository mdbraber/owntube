"use client";

import Link from "next/link";
import Markdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { handleTimestampLinkClick } from "@/lib/player-seek-event";
import { slackEmoji } from "@/lib/slack-emoji";

type MdNode = { type: string; value?: string; children?: MdNode[] };

/** Slack's `:heart:` shortcodes as emoji, in text only (not code or URLs). */
function remarkSlackEmoji() {
  const walk = (node: MdNode): void => {
    if (node.type === "text" && node.value) node.value = slackEmoji(node.value);
    node.children?.forEach(walk);
  };
  return walk;
}

/**
 * What a memo may use: text formatting, links, lists, quotes and code. No
 * raw HTML (react-markdown never renders it), no images or headings, which a
 * note on a video doesn't need and an automation shouldn't inject.
 */
const ALLOWED = [
  "p",
  "br",
  "strong",
  "em",
  "del",
  "code",
  "pre",
  "blockquote",
  "ul",
  "ol",
  "li",
  "a",
];

const LINK_CLASS =
  "font-medium underline decoration-[hsl(var(--memo-muted))] underline-offset-2 hover:decoration-current";

const components: Components = {
  a: ({ href, children }) =>
    // A link within OwnTube (a moment in the video, "2:31") stays in the tab.
    href?.startsWith("/") ? (
      <Link
        href={href}
        className={LINK_CLASS}
        onClick={(e) => {
          // A moment in the video that is playing: seek it in place.
          const m = href.match(/^\/watch\?v=([\w-]{11})&t=(\d+)$/);
          if (m?.[1] && m[2])
            handleTimestampLinkClick(e, {
              videoId: m[1],
              seconds: Number(m[2]),
            });
        }}
      >
        {children}
      </Link>
    ) : (
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className={LINK_CLASS}
      >
        {children}
      </a>
    ),
  p: ({ children }) => <p>{children}</p>,
  ul: ({ children }) => <ul className="list-disc pl-5">{children}</ul>,
  ol: ({ children }) => <ol className="list-decimal pl-5">{children}</ol>,
  blockquote: ({ children }) => (
    <blockquote className="border-l-2 border-[hsl(var(--memo-border))] pl-3 text-[hsl(var(--memo-muted))]">
      {children}
    </blockquote>
  ),
  code: ({ children }) => (
    <code className="rounded bg-[hsl(var(--memo-border)_/_0.45)] px-1 py-px font-mono text-[0.85em]">
      {children}
    </code>
  ),
  pre: ({ children }) => (
    <pre className="overflow-x-auto whitespace-pre-wrap rounded bg-[hsl(var(--memo-border)_/_0.3)] p-2 font-mono text-xs [&_code]:bg-transparent [&_code]:p-0">
      {children}
    </pre>
  ),
};

/** A memo's text as Markdown (GitHub flavour: autolinks, ~~strike~~). */
export function MemoMarkdown({ text }: { text: string }) {
  return (
    <div className="space-y-2 break-words text-sm leading-6">
      <Markdown
        remarkPlugins={[remarkGfm, remarkSlackEmoji]}
        allowedElements={ALLOWED}
        unwrapDisallowed
        components={components}
      >
        {text}
      </Markdown>
    </div>
  );
}
