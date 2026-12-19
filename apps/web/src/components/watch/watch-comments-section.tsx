"use client";

import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { ChannelAvatarCircle } from "@/components/videos/channel-avatar-circle";
import { WatchRichText } from "@/components/watch/watch-rich-text";
import { formatCompactCount } from "@/lib/video-display";
import type { CommentSort } from "@/server/catalog/types";
import { trpc } from "@/trpc/react";

type WatchCommentsSectionProps = {
  videoId: string;
};

const SORT_OPTIONS: { id: CommentSort; label: string }[] = [
  { id: "top", label: "Top" },
  { id: "new", label: "New" },
];

function CommentRow({
  videoId,
  comment,
  isReply = false,
}: {
  videoId: string;
  comment: {
    commentId: string;
    author: string;
    authorId?: string;
    text: string;
    publishedText?: string;
    authorAvatarUrl?: string;
    likeCount?: number;
    isPinned?: boolean;
    isHearted?: boolean;
    isVerified?: boolean;
    replyCount?: number;
    repliesContinuation?: string;
  };
  isReply?: boolean;
}) {
  const likes = formatCompactCount(comment.likeCount);
  const [repliesOpen, setRepliesOpen] = useState(false);
  const token = comment.repliesContinuation;
  const repliesQuery = trpc.video.commentReplies.useInfiniteQuery(
    { token: token ?? "" },
    {
      enabled: repliesOpen && !!token,
      getNextPageParam: (last) => last.continuation ?? undefined,
    },
  );
  const replies = useMemo(
    () => repliesQuery.data?.pages.flatMap((p) => p.comments) ?? [],
    [repliesQuery.data?.pages],
  );
  const authorInner = (
    <span className="line-clamp-1 text-sm font-semibold text-[hsl(var(--foreground))]">
      {comment.author}
      {comment.isVerified ? (
        <span
          className="ml-1 inline-block text-[hsl(var(--primary))]"
          title="Verified"
          aria-hidden
        >
          ✓
        </span>
      ) : null}
    </span>
  );

  const avatar = (
    <ChannelAvatarCircle
      imageUrl={comment.authorAvatarUrl}
      label={comment.author}
      size={isReply ? "sm" : "md"}
    />
  );

  return (
    <li className="flex gap-3 py-3">
      {comment.authorId ? (
        <Link
          href={`/channel/${encodeURIComponent(comment.authorId)}`}
          className="shrink-0"
        >
          {avatar}
        </Link>
      ) : (
        avatar
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          {comment.authorId ? (
            <Link
              href={`/channel/${encodeURIComponent(comment.authorId)}`}
              className="hover:underline"
            >
              {authorInner}
            </Link>
          ) : (
            authorInner
          )}
          {comment.publishedText ? (
            <span className="text-xs text-[hsl(var(--muted-foreground))]">
              {comment.publishedText}
            </span>
          ) : null}
          {comment.isPinned ? (
            <span className="rounded-full bg-[hsl(var(--muted))] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]">
              Pinned
            </span>
          ) : null}
          {comment.isHearted ? (
            <span
              className="text-xs text-[hsl(var(--primary))]"
              title="Hearted by creator"
            >
              ♥
            </span>
          ) : null}
        </div>
        <p className="whitespace-pre-wrap break-words text-sm leading-relaxed text-[hsl(var(--foreground))]">
          <WatchRichText videoId={videoId} text={comment.text} />
        </p>
        <div className="flex flex-wrap items-center gap-3 text-xs text-[hsl(var(--muted-foreground))]">
          {likes ? <span>{likes} likes</span> : null}
          {!isReply &&
          token &&
          comment.replyCount != null &&
          comment.replyCount > 0 ? (
            <button
              type="button"
              className="font-medium transition hover:text-[hsl(var(--foreground))]"
              aria-expanded={repliesOpen}
              onClick={() => setRepliesOpen((open) => !open)}
            >
              {repliesOpen ? "Hide replies" : "Show replies"}
              {" \u00b7 "}
              {formatCompactCount(comment.replyCount) ?? comment.replyCount}{" "}
              repl{comment.replyCount === 1 ? "y" : "ies"}
            </button>
          ) : null}
        </div>
        {!isReply && repliesOpen && token ? (
          <div className="mt-1 border-l border-[hsl(var(--border))] pl-4">
            {repliesQuery.isPending ? (
              <p className="py-2 text-xs text-[hsl(var(--muted-foreground))]">
                Loading replies…
              </p>
            ) : null}
            {repliesQuery.isError ? (
              <p className="py-2 text-xs text-[hsl(var(--muted-foreground))]">
                Could not load replies.
              </p>
            ) : null}
            {replies.length > 0 ? (
              <ul className="divide-y divide-[hsl(var(--border))]">
                {replies.map((reply) => (
                  <CommentRow
                    key={reply.commentId}
                    videoId={videoId}
                    comment={reply}
                    isReply
                  />
                ))}
              </ul>
            ) : null}
            {repliesQuery.hasNextPage ? (
              <div className="py-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={repliesQuery.isFetchingNextPage}
                  onClick={() => void repliesQuery.fetchNextPage()}
                >
                  {repliesQuery.isFetchingNextPage
                    ? "Loading more replies…"
                    : "More replies"}
                </Button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </li>
  );
}

export function WatchCommentsSection({ videoId }: WatchCommentsSectionProps) {
  const [sortBy, setSortBy] = useState<CommentSort>("top");
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  const query = trpc.video.comments.useInfiniteQuery(
    { videoId, sortBy },
    {
      getNextPageParam: (last) => last.continuation ?? undefined,
    },
  );

  const comments = useMemo(
    () => query.data?.pages.flatMap((p) => p.comments) ?? [],
    [query.data?.pages],
  );

  const firstPage = query.data?.pages[0];
  const disabled = firstPage?.disabled === true;
  const commentCount = firstPage?.commentCount;

  useEffect(() => {
    if (!query.hasNextPage || disabled) return;
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        if (!query.hasNextPage || query.isFetchingNextPage) return;
        void query.fetchNextPage();
      },
      { root: null, rootMargin: "480px 0px", threshold: 0 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [query, disabled]);

  const onSortChange = (next: CommentSort) => {
    if (next === sortBy) return;
    setSortBy(next);
  };

  return (
    <section className="space-y-3" aria-labelledby="watch-comments-heading">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2
          id="watch-comments-heading"
          className="text-lg font-medium text-[hsl(var(--foreground))]"
        >
          Comments
          {typeof commentCount === "number" && commentCount > 0
            ? ` · ${formatCompactCount(commentCount) ?? commentCount}`
            : comments.length > 0
              ? ` · ${comments.length}${query.hasNextPage ? "+" : ""}`
              : ""}
        </h2>
        <div
          className="flex gap-1 rounded-lg border border-[hsl(var(--border))] p-0.5"
          role="tablist"
          aria-label="Comment sort"
        >
          {SORT_OPTIONS.map((opt) => {
            const active = sortBy === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={active}
                className={
                  active
                    ? "rounded-md bg-[hsl(var(--muted))] px-3 py-1.5 text-xs font-semibold text-[hsl(var(--foreground))]"
                    : "rounded-md px-3 py-1.5 text-xs font-medium text-[hsl(var(--muted-foreground))] transition hover:text-[hsl(var(--foreground))]"
                }
                onClick={() => onSortChange(opt.id)}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {query.isPending ? (
        <p className="text-sm text-[hsl(var(--muted-foreground))]">
          Loading comments…
        </p>
      ) : null}

      {query.isError ? (
        <p className="rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] px-4 py-6 text-center text-sm text-[hsl(var(--muted-foreground))]">
          Could not load comments. Try again later.
        </p>
      ) : null}

      {!query.isPending && !query.isError && disabled ? (
        <p className="rounded-xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] px-4 py-8 text-center text-sm text-[hsl(var(--muted-foreground))]">
          Comments are disabled on this video.
        </p>
      ) : null}

      {!query.isPending &&
      !query.isError &&
      !disabled &&
      comments.length === 0 ? (
        <p className="rounded-xl border border-dashed border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] px-4 py-8 text-center text-sm text-[hsl(var(--muted-foreground))]">
          No comments yet.
        </p>
      ) : null}

      {firstPage?.warning && comments.length > 0 ? (
        <p className="text-xs text-[hsl(var(--muted-foreground))]">
          {firstPage.warning}
        </p>
      ) : null}

      {comments.length > 0 ? (
        <ul className="divide-y divide-[hsl(var(--border))] rounded-xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] px-4">
          {comments.map((comment) => (
            <CommentRow
              key={comment.commentId}
              videoId={videoId}
              comment={comment}
            />
          ))}
        </ul>
      ) : null}

      {query.hasNextPage && !disabled ? (
        <div ref={sentinelRef} className="h-1 w-full shrink-0" aria-hidden />
      ) : null}

      {query.isFetchingNextPage ? (
        <p className="text-center text-sm text-[hsl(var(--muted-foreground))]">
          Loading more comments…
        </p>
      ) : null}

      {query.hasNextPage && !query.isFetchingNextPage && !disabled ? (
        <div className="flex justify-center">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void query.fetchNextPage()}
          >
            Load more comments
          </Button>
        </div>
      ) : null}
    </section>
  );
}
