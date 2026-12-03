"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { startTransition, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

/** Seconds before each automatic retry; after the last one only the button retries. */
const RETRY_AFTER = [3, 5, 10, 20];

/**
 * Automatic retries so far for this page. Outside the component: a retry
 * that fails again may mount the error page anew. A page that failed long
 * ago starts over.
 */
let tries = { url: "", count: 0, at: 0 };

function nextAttempt(): number {
  const url = window.location.href;
  const now = Date.now();
  if (tries.url !== url || now - tries.at > 5 * 60_000)
    tries = { url, count: 0, at: now };
  return tries.count;
}

/**
 * The watch page failed while rendering. Videos YouTube will not play
 * (removed, age-restricted, upcoming) are shown by the page itself, so what
 * lands here is nearly always YouTube refusing OwnTube for a moment. The
 * error's text is not shown: in production Next.js replaces it with a generic
 * "Server Components render" message, and it would not help anyone anyway.
 */
export default function WatchError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const router = useRouter();
  const [attempt, setAttempt] = useState(0);
  const [countdown, setCountdown] = useState<number | null>(null);

  const retry = useCallback(() => {
    startTransition(() => {
      // The page is a server component: fetch it again, then re-render.
      router.refresh();
      reset();
    });
  }, [router, reset]);

  // Each error (a retry that failed too) schedules the next, longer wait.
  useEffect(() => {
    console.error(error);
    const n = nextAttempt();
    setAttempt(n);
    setCountdown(RETRY_AFTER[n] ?? null);
  }, [error]);

  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) {
      tries = { ...tries, count: tries.count + 1, at: Date.now() };
      setCountdown(null);
      retry();
      return;
    }
    const timer = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(timer);
  }, [countdown, retry]);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-xl flex-col items-center justify-center gap-4 px-4 py-8 text-center">
      <h1 className="text-2xl font-semibold">
        This video won't play right now
      </h1>
      <p className="text-[hsl(var(--muted-foreground))]">
        YouTube is briefly blocking OwnTube. This usually clears up within a
        minute.
      </p>
      <p
        className="text-sm text-[hsl(var(--muted-foreground))]"
        aria-live="polite"
      >
        {countdown === null
          ? attempt < RETRY_AFTER.length
            ? "Trying again…"
            : "Still not working. Try again in a little while."
          : `Trying again in ${countdown} s…`}
      </p>
      <div className="flex gap-2">
        <Button
          onClick={() => {
            setCountdown(null);
            retry();
          }}
        >
          Try again now
        </Button>
        <Button variant="outline" asChild>
          <Link href="/">Home</Link>
        </Button>
      </div>
    </main>
  );
}
