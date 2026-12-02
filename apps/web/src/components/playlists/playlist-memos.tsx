"use client";

import { useState } from "react";
import { MemoHeader } from "@/components/watch/memo-header";
import { MemoMarkdown } from "@/components/watch/memo-markdown";
import { type MemoSourceView, memoDisplayText } from "@/lib/memos";
import { cn } from "@/lib/utils";

export type PlaylistMemo = {
  id: number;
  text: string;
  occurredAt: number;
  source: MemoSourceView;
};

/** Past this, a memo is clamped to three lines until opened. */
const LONG_MEMO_CHARS = 240;

/**
 * A video's memos in its playlist row, under the byline: the latest one as a
 * quiet note (memo-colored rule, who/where/when, up to three lines), the
 * others a click away. Read-only; memos are edited on the watch page.
 */
export function PlaylistMemos({
  videoId,
  memos,
}: {
  videoId: string;
  memos: readonly PlaylistMemo[];
}) {
  const [all, setAll] = useState(false);
  if (memos.length === 0) return null;
  // Newest first (memos.byVideos): the latest is the first.
  const shown = all ? memos : memos.slice(0, 1);
  const more = memos.length - shown.length;
  return (
    // Selecting or clicking a link in a memo must not start a row drag.
    <div
      className="mt-2 max-w-2xl cursor-auto select-text space-y-2.5"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {shown.map((memo) => (
        <MemoNote key={memo.id} memo={memo} videoId={videoId} />
      ))}
      {more > 0 || (all && memos.length > 1) ? (
        <button
          type="button"
          onClick={() => setAll((v) => !v)}
          className="pl-3 text-xs font-medium text-[hsl(var(--muted-foreground))] transition hover:text-[hsl(var(--foreground))]"
        >
          {all
            ? "Show only the latest memo"
            : `+ ${more} earlier ${more === 1 ? "memo" : "memos"}`}
        </button>
      ) : null}
    </div>
  );
}

function MemoNote({ memo, videoId }: { memo: PlaylistMemo; videoId: string }) {
  const [open, setOpen] = useState(false);
  const text = memoDisplayText(memo.text, videoId);
  const long = text.length > LONG_MEMO_CHARS || text.split("\n").length > 3;
  return (
    <div className="border-l-2 border-[hsl(45_93%_55%_/_0.8)] pl-3">
      <MemoHeader memo={memo} actions={0} tone="page" />
      {text ? (
        <div
          className={cn(
            "mt-0.5 text-[hsl(var(--foreground)_/_0.85)] [&_.leading-6]:leading-5 [&_.space-y-2]:space-y-1",
            // Phones show a memo in full; wider screens clamp a long one.
            long && !open && "sm:line-clamp-3",
          )}
        >
          <MemoMarkdown text={text} />
        </div>
      ) : null}
      {long ? (
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="mt-0.5 text-xs font-medium max-sm:hidden text-[hsl(var(--muted-foreground))] transition hover:text-[hsl(var(--foreground))]"
        >
          {open ? "Less" : "More"}
        </button>
      ) : null}
    </div>
  );
}
