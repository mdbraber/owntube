"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect, useState } from "react";
import {
  LibraryButton,
  useLibrarySaved,
} from "@/components/music-app/library-buttons";
import {
  type MusicPlayer,
  MusicPlayerProvider,
  useMusicPlayer,
} from "@/components/music-app/music-player";
import { NowPlaying } from "@/components/music-app/now-playing";
import {
  NextGlyph,
  PauseGlyph,
  PlayGlyph,
  PrevGlyph,
  RepeatGlyph,
  ShuffleGlyph,
} from "@/components/music-app/player-glyphs";
import { formatDuration } from "@/lib/video-display";

const NAV: Array<{
  href: string;
  label: string;
  icon: ReactNode;
  match: (p: string) => boolean;
}> = [
  {
    href: "/music",
    label: "Home",
    icon: <HomeGlyph />,
    match: (p) => p === "/music",
  },
  {
    href: "/music/explore",
    label: "Explore",
    icon: <ExploreGlyph />,
    match: (p) => p.startsWith("/music/explore") || p.startsWith("/music/mood"),
  },
  {
    href: "/music/library",
    label: "Library",
    icon: <LibraryNavGlyph />,
    match: (p) => p.startsWith("/music/library"),
  },
];

/**
 * OwnTube Music's own frame, YouTube Music style: dark, a rail (desktop) or
 * tabs (phone) for Home, Explore and Library, search on top, and the player
 * bar at the bottom that stays while pages change. None of OwnTube's chrome.
 */
export function MusicAppShell({ children }: { children: ReactNode }) {
  return (
    <MusicPlayerProvider>
      <Frame>{children}</Frame>
    </MusicPlayerProvider>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const player = useMusicPlayer();
  const pathname = usePathname();
  const hasPlayer = player.current !== null;
  return (
    <div className="music-app min-h-[100dvh] bg-[hsl(var(--background))] text-[hsl(var(--foreground))]">
      <div className="flex">
        <aside className="sticky top-0 hidden h-[100dvh] w-60 shrink-0 flex-col gap-1 border-white/10 border-r px-3 pt-4 md:flex">
          <MusicLogo />
          <nav className="mt-6 flex flex-col gap-1">
            {NAV.map((n) => (
              <Link
                key={n.href}
                href={n.href}
                className={`flex items-center gap-4 rounded-lg px-4 py-3 font-medium text-[15px] transition ${n.match(pathname) ? "bg-white/10 text-white" : "text-white/70 hover:bg-white/5 hover:text-white"}`}
              >
                {n.icon}
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="mt-auto mb-28 px-4 text-white/40 text-xs">
            <Link href="/" className="hover:text-white/80">
              ← OwnTube
            </Link>
          </div>
        </aside>
        <div className="min-w-0 flex-1">
          <TopBar />
          <main
            className={`px-4 pt-2 sm:px-8 ${hasPlayer ? "pb-44 md:pb-32" : "pb-24 md:pb-12"}`}
          >
            {children}
          </main>
        </div>
      </div>
      {hasPlayer ? <PlayerBar /> : null}
      <BottomTabs />
      {player.expanded && hasPlayer ? <NowPlaying /> : null}
    </div>
  );
}

export function MusicLogo() {
  return (
    <Link href="/music" className="flex items-center gap-2 px-3">
      {/* biome-ignore lint/performance/noImgElement: a static icon. */}
      <img src="/music-192.png" alt="" className="h-8 w-8 rounded-full" />
      <span className="whitespace-nowrap font-bold text-lg tracking-tight">
        owntube <span className="font-medium text-white/80">music</span>
      </span>
    </Link>
  );
}

function TopBar() {
  const router = useRouter();
  const pathname = usePathname();
  const [q, setQ] = useState("");
  useEffect(() => {
    if (!pathname.startsWith("/music/search")) setQ("");
  }, [pathname]);
  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 bg-[hsl(var(--background)_/_0.92)] px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 backdrop-blur sm:px-8">
      <div className="md:hidden">
        <MusicLogo />
      </div>
      <Link
        href="/music/search"
        aria-label="Search"
        className="ml-auto flex h-10 w-10 items-center justify-center rounded-full hover:bg-white/10 md:hidden"
      >
        <SearchGlyph />
      </Link>
      <form
        className="hidden w-full max-w-xl md:block"
        onSubmit={(e) => {
          e.preventDefault();
          const query = q.trim();
          if (query)
            router.push(`/music/search?q=${encodeURIComponent(query)}`);
        }}
      >
        <label className="flex items-center gap-3 rounded-lg bg-white/10 px-4 py-2.5 focus-within:bg-white/15">
          <SearchGlyph />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search songs, albums, artists, podcasts"
            aria-label="Search music"
            enterKeyHint="search"
            className="w-full bg-transparent text-[15px] text-white outline-none placeholder:text-white/50"
          />
        </label>
      </form>
    </header>
  );
}

function BottomTabs() {
  const pathname = usePathname();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex border-white/10 border-t bg-[hsl(var(--background))] pb-[env(safe-area-inset-bottom)] md:hidden">
      {NAV.map((n) => (
        <Link
          key={n.href}
          href={n.href}
          className={`flex flex-1 flex-col items-center gap-1 py-2 text-[11px] ${n.match(pathname) ? "text-white" : "text-white/60"}`}
        >
          {n.icon}
          {n.label}
        </Link>
      ))}
    </nav>
  );
}

function Artwork({ player, size }: { player: MusicPlayer; size: string }) {
  const url = player.current?.thumbnailUrl;
  return url ? (
    // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
    <img src={url} alt="" className={`${size} shrink-0 rounded object-cover`} />
  ) : (
    <span className={`${size} shrink-0 rounded bg-white/10`} />
  );
}

/** The bottom bar: controls, progress, the song, and Now playing. */
function PlayerBar() {
  const player = useMusicPlayer();
  const current = player.current;
  const { saved } = useLibrarySaved(current ? [current] : []);
  if (!current) return null;
  const progress =
    player.duration > 0
      ? Math.min(100, (player.position / player.duration) * 100)
      : 0;
  const artists = current.artists.map((a) => a.name).join(", ");
  return (
    <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-40 bg-[#212121] md:bottom-0">
      <SeekBar player={player} progress={progress} />
      <div className="flex h-16 items-center gap-3 px-3 md:h-[72px] md:gap-6 md:px-4">
        <div className="hidden items-center gap-2 md:flex">
          <IconButton label="Previous" onClick={player.previous}>
            <PrevGlyph />
          </IconButton>
          <IconButton
            label={player.playing ? "Pause" : "Play"}
            onClick={player.toggle}
            big
          >
            {player.playing ? <PauseGlyph /> : <PlayGlyph />}
          </IconButton>
          <IconButton label="Next" onClick={player.next}>
            <NextGlyph />
          </IconButton>
          <span className="ml-2 font-mono text-white/60 text-xs tabular-nums">
            {formatDuration(Math.floor(player.position)) ?? "0:00"} /{" "}
            {formatDuration(Math.floor(player.duration)) ?? "0:00"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => player.setExpanded(true)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left md:justify-center"
          aria-label="Open Now playing"
        >
          <Artwork player={player} size="h-11 w-11" />
          <span className="min-w-0">
            <span className="block truncate font-medium text-[15px]">
              {current.title}
            </span>
            <span className="block truncate text-sm text-white/60">
              {artists}
              {current.album ? ` • ${current.album.name}` : ""}
            </span>
          </span>
        </button>
        <LibraryButton item={current} saved={saved.has(`song:${current.id}`)} />
        <div className="hidden items-center gap-1 md:flex">
          <IconButton
            label={`Repeat: ${player.repeat}`}
            onClick={() =>
              player.setRepeat(
                player.repeat === "off"
                  ? "all"
                  : player.repeat === "all"
                    ? "one"
                    : "off",
              )
            }
            active={player.repeat !== "off"}
          >
            <RepeatGlyph one={player.repeat === "one"} />
          </IconButton>
          <IconButton
            label="Shuffle"
            onClick={player.toggleShuffle}
            active={player.shuffle}
          >
            <ShuffleGlyph />
          </IconButton>
        </div>
        <div className="flex items-center md:hidden">
          <IconButton
            label={player.playing ? "Pause" : "Play"}
            onClick={player.toggle}
          >
            {player.playing ? <PauseGlyph /> : <PlayGlyph />}
          </IconButton>
          <IconButton label="Next" onClick={player.next}>
            <NextGlyph />
          </IconButton>
        </div>
      </div>
    </div>
  );
}

export function SeekBar({
  player,
  progress,
  thick = false,
}: {
  player: MusicPlayer;
  progress: number;
  thick?: boolean;
}) {
  return (
    <input
      type="range"
      min={0}
      max={Math.max(1, Math.floor(player.duration))}
      step={1}
      value={Math.floor(player.position)}
      onChange={(e) => player.seek(Number(e.target.value))}
      aria-label="Seek"
      className={`music-seek block w-full cursor-pointer ${thick ? "h-1.5" : "h-1"}`}
      style={{ "--progress": `${progress}%` } as React.CSSProperties}
    />
  );
}

export function IconButton({
  label,
  onClick,
  children,
  big = false,
  active = false,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  big?: boolean;
  active?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex shrink-0 items-center justify-center rounded-full transition hover:bg-white/10 ${big ? "h-12 w-12" : "h-10 w-10"} ${active ? "text-white" : "text-white/80 hover:text-white"}`}
    >
      {children}
    </button>
  );
}

function HomeGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <path d="M4 10.5 12 4l8 6.5V20h-5v-6H9v6H4z" fill="currentColor" />
    </svg>
  );
}
function ExploreGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <circle
        cx="12"
        cy="12"
        r="8.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path d="m15.5 8.5-2 5-5 2 2-5z" fill="currentColor" />
    </svg>
  );
}
function LibraryNavGlyph() {
  return (
    <svg viewBox="0 0 24 24" className="h-6 w-6" aria-hidden="true">
      <path
        d="M4 5h2v14H4zM8 5h2v14H8zm4.2.6 1.9-.6 4.5 13.4-1.9.6z"
        fill="currentColor"
      />
    </svg>
  );
}
function SearchGlyph() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5 shrink-0 text-white/60"
      aria-hidden="true"
    >
      <circle
        cx="10.5"
        cy="10.5"
        r="6.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
      />
      <path
        d="M15.5 15.5 20 20"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
