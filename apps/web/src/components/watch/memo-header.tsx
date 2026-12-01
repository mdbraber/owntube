import {
  formatMemoTime,
  formatMemoTimeFull,
  type MemoSourceView,
  memoSourceLabel,
} from "@/lib/memos";

const HEADER_PADDING = ["", "pr-7", "pr-14"] as const;

/** A memo's source (linked when it has a URL) and time, as one muted line. */
export function MemoHeader({
  memo,
  actions = 1,
  tone = "card",
}: {
  memo: { source: MemoSourceView; occurredAt: number };
  /** Action buttons at the card's top right to leave room for. */
  actions?: 0 | 1 | 2;
  /** On a memo card's yellow, or on the page's own background. */
  tone?: "card" | "page";
}) {
  const label = memoSourceLabel(memo.source);
  const time = formatMemoTime(memo.occurredAt);
  const source =
    memo.source.kind !== "direct" && memo.source.url ? (
      <a
        href={memo.source.url}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold hover:underline"
        title={memo.source.url}
      >
        {label}
      </a>
    ) : (
      <span className="font-semibold">{label}</span>
    );
  return (
    <p
      className={`m-0 flex min-w-0 items-center gap-1 text-xs ${tone === "card" ? "text-[hsl(var(--memo-muted))]" : "text-[hsl(var(--muted-foreground))] [&_a]:text-[hsl(var(--foreground))]"} ${HEADER_PADDING[actions]}`}
    >
      <span className="truncate">{source}</span>
      <span aria-hidden="true">·</span>
      <time
        dateTime={new Date(memo.occurredAt * 1000).toISOString()}
        title={formatMemoTimeFull(memo.occurredAt)}
        className="shrink-0"
      >
        {time}
      </time>
    </p>
  );
}
