"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import { enterKidsMode, exitKidsMode } from "@/app/kids/actions";
import { KidsPinDialog } from "@/components/kids/kids-pin-dialog";
import { isKidsAppUserAgent } from "@/lib/native-app";
import { trpc } from "@/trpc/react";

/** The accent when no category paints the page (Shows' blue). */
export const KIDS_DEFAULT_ACCENT = "#2E5FD8";

/**
 * Kids mode's own frame: a bright background in the open category's colour,
 * the logo, search and the parent's corner. Nothing of the rest of OwnTube.
 */
export function KidsShell({
  accent = KIDS_DEFAULT_ACCENT,
  children,
}: {
  accent?: string;
  children: ReactNode;
}) {
  const status = trpc.kids.status.useQuery(undefined, { staleTime: 60_000 });
  return (
    <div
      className="kids-root min-h-[100dvh] pb-16"
      style={{ "--kids-accent": accent } as React.CSSProperties}
    >
      <header className="sticky top-0 z-30 flex items-center gap-3 px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-3 sm:px-8">
        <Link
          href="/kids"
          className="flex items-center gap-2 rounded-full bg-white px-4 py-2 shadow-[0_4px_0_rgb(0_0_0/0.12)] outline-none focus-visible:ring-4 focus-visible:ring-white/70"
        >
          <KidsLogo />
        </Link>
        <div className="flex-1" />
        {status.data?.searchEnabled !== false ? (
          <Link
            href="/kids/search"
            aria-label="Search"
            className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-slate-900 shadow-[0_4px_0_rgb(0_0_0/0.12)] transition hover:scale-105 active:translate-y-0.5"
          >
            <SearchGlyph />
          </Link>
        ) : null}
        {status.data ? (
          <ParentCorner
            locked={status.data.locked}
            signedIn={status.data.signedIn}
            hasPin={status.data.hasPin}
          />
        ) : (
          <span className="h-14 w-14" />
        )}
      </header>
      <div className="px-4 sm:px-8">{children}</div>
    </div>
  );
}

/** Inside the OwnTube Kids iOS app (a web view of these pages only). */
function inKidsApp(): boolean {
  return (
    typeof navigator !== "undefined" && isKidsAppUserAgent(navigator.userAgent)
  );
}

/** Locked: a lock that asks for the PIN. Unlocked: the parent's menu. */
function ParentCorner({
  locked,
  signedIn,
  hasPin,
}: {
  locked: boolean;
  signedIn: boolean;
  hasPin: boolean;
}) {
  const router = useRouter();
  const utils = trpc.useUtils();
  const [asking, setAsking] = useState(false);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("pointerdown", onDown);
    return () => window.removeEventListener("pointerdown", onDown);
  }, [open]);

  const unlock = useCallback(
    async (pin: string) => {
      const result = await exitKidsMode(pin);
      if (!result.ok) return result.error;
      setAsking(false);
      await utils.invalidate();
      // The Kids app has no rest of OwnTube: unlocking is for its settings.
      router.push(inKidsApp() ? "/kids/parent" : "/");
      router.refresh();
      return null;
    },
    [router, utils],
  );

  const lock = async () => {
    setError(null);
    const result = await enterKidsMode();
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setOpen(false);
    await utils.kids.status.invalidate();
    router.refresh();
  };

  return (
    <div ref={menuRef} className="relative">
      <button
        type="button"
        aria-label={locked ? "Parents: unlock" : "Parents"}
        onClick={() => (locked ? setAsking(true) : setOpen((o) => !o))}
        className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-slate-900 shadow-[0_4px_0_rgb(0_0_0/0.12)] transition hover:scale-105 active:translate-y-0.5"
      >
        <LockGlyph open={!locked} />
      </button>
      {open ? (
        <div className="absolute top-16 right-0 z-40 w-64 rounded-3xl bg-white p-2 font-bold text-slate-900 shadow-2xl">
          {signedIn ? (
            <>
              {hasPin ? (
                <MenuButton onClick={lock}>Lock Kids mode</MenuButton>
              ) : null}
              <MenuLink href="/kids/parent">
                {hasPin ? "Parent settings" : "Set up Kids mode"}
              </MenuLink>
            </>
          ) : (
            <MenuLink href="/login?callbackUrl=%2Fkids%2Fparent">
              Sign in to set up Kids mode
            </MenuLink>
          )}
          {inKidsApp() ? null : <MenuLink href="/">Back to OwnTube</MenuLink>}
          {error ? (
            <p className="px-3 py-2 text-red-600 text-sm">{error}</p>
          ) : null}
        </div>
      ) : null}
      {asking ? (
        <KidsPinDialog
          title="Parents only"
          subtitle="Enter your PIN to leave Kids mode."
          onSubmit={unlock}
          onClose={() => setAsking(false)}
        />
      ) : null}
    </div>
  );
}

function MenuButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="block w-full rounded-2xl px-3 py-2.5 text-left hover:bg-slate-100"
    >
      {children}
    </button>
  );
}

function MenuLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="block w-full rounded-2xl px-3 py-2.5 hover:bg-slate-100"
    >
      {children}
    </Link>
  );
}

export function KidsLogo() {
  const letters: Array<[string, string]> = [
    ["k", "#E8453C"],
    ["i", "#F9A825"],
    ["d", "#34A853"],
    ["s", "#2E5FD8"],
  ];
  return (
    <span className="flex items-baseline gap-1.5 leading-none">
      <span className="font-black text-lg text-slate-900 tracking-tight">
        owntube
      </span>
      <span className="font-black text-2xl tracking-tight">
        {letters.map(([l, c]) => (
          <span key={l} style={{ color: c }}>
            {l}
          </span>
        ))}
      </span>
    </span>
  );
}

function SearchGlyph() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
      <title>Search</title>
      <circle
        cx="10.5"
        cy="10.5"
        r="6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
      />
      <path
        d="M15.5 15.5 21 21"
        stroke="currentColor"
        strokeWidth="3.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

function LockGlyph({ open }: { open: boolean }) {
  return (
    <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">
      <title>{open ? "Parents" : "Locked"}</title>
      <rect x="4" y="10.5" width="16" height="11" rx="3" fill="currentColor" />
      <path
        d={open ? "M8 10.5V7a4 4 0 0 1 7.6-1.7" : "M8 10.5V7a4 4 0 0 1 8 0v3.5"}
        fill="none"
        stroke="currentColor"
        strokeWidth="2.6"
        strokeLinecap="round"
      />
    </svg>
  );
}
