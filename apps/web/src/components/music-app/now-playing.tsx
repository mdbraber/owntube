"use client";

import Hls from "hls.js";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { artistHref } from "@/components/music/music-links";
import {
  LibraryButton,
  useLibrarySaved,
} from "@/components/music-app/library-buttons";
import { IconButton, SeekBar } from "@/components/music-app/music-app-shell";
import {
  type MusicPlayer,
  type Track,
  useMusicPlayer,
} from "@/components/music-app/music-player";
import {
  ChevronDownGlyph,
  NextGlyph,
  PauseGlyph,
  PlayGlyph,
  PrevGlyph,
  RepeatGlyph,
  ShuffleGlyph,
} from "@/components/music-app/player-glyphs";
import { formatDuration } from "@/lib/video-display";
import { trpc } from "@/trpc/react";

type Tab = "next" | "lyrics" | "related";

/**
 * Now playing, over the whole app: the cover (or, switched to Video, the
 * song's video in step with it), the controls, and Up next, Lyrics and
 * Related beside it (desktop) or below it (phone).
 */
export function NowPlaying() {
  const player = useMusicPlayer();
  const current = player.current;
  const [tab, setTab] = useState<Tab>("next");
  const { saved } = useLibrarySaved(current ? [current] : []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") player.setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [player]);

  if (!current) return null;
  const progress =
    player.duration > 0
      ? Math.min(100, (player.position / player.duration) * 100)
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Now playing"
      className="music-app fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#030303] text-white"
    >
      {current.thumbnailUrl ? (
        <div
          aria-hidden="true"
          className="absolute inset-0 scale-125 bg-center bg-cover opacity-30 blur-3xl"
          style={{ backgroundImage: `url(${current.thumbnailUrl})` }}
        />
      ) : null}
      <div className="relative flex items-center gap-3 px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-2">
        <IconButton
          label="Close Now playing"
          onClick={() => player.setExpanded(false)}
        >
          <ChevronDownGlyph />
        </IconButton>
        <div className="mx-auto flex rounded-full bg-white/10 p-1 text-sm">
          {(["Song", "Video"] as const).map((m) => {
            const on = (m === "Video") === player.videoMode;
            return (
              <button
                key={m}
                type="button"
                onClick={() => player.setVideoMode(m === "Video")}
                className={`rounded-full px-5 py-1.5 font-medium transition ${on ? "bg-white/25" : "text-white/70 hover:text-white"}`}
              >
                {m}
              </button>
            );
          })}
        </div>
        <span className="w-10" />
      </div>

      <div className="relative flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:flex-row md:gap-12 md:overflow-hidden md:px-12">
        <div className="flex flex-col items-center justify-center gap-6 md:flex-[3]">
          <div className="flex w-full max-w-[min(100%,72vh)] items-center justify-center">
            {player.videoMode ? (
              <VideoPane player={player} />
            ) : current.thumbnailUrl ? (
              // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
              <img
                src={current.thumbnailUrl}
                alt=""
                className="aspect-square w-full rounded-lg object-cover shadow-2xl"
              />
            ) : (
              <div className="aspect-square w-full rounded-lg bg-white/10" />
            )}
          </div>
          <div className="w-full max-w-[min(100%,72vh)] space-y-4">
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="truncate font-bold text-2xl">{current.title}</h2>
                <p className="truncate text-white/70">
                  {current.artists.map((a, i) => (
                    <span key={`${a.name}-${i}`}>
                      {i > 0 ? ", " : ""}
                      {a.channelId ? (
                        <Link
                          href={artistHref(a.channelId)}
                          onClick={() => player.setExpanded(false)}
                          className="hover:underline"
                        >
                          {a.name}
                        </Link>
                      ) : (
                        a.name
                      )}
                    </span>
                  ))}
                  {current.album ? (
                    <>
                      {" • "}
                      <Link
                        href={`/music/album/${encodeURIComponent(current.album.id)}`}
                        onClick={() => player.setExpanded(false)}
                        className="hover:underline"
                      >
                        {current.album.name}
                      </Link>
                    </>
                  ) : null}
                </p>
              </div>
              <LibraryButton
                item={current}
                saved={saved.has(`song:${current.id}`)}
              />
            </div>
            {
              <div>
                <SeekBar player={player} progress={progress} thick />
                <div className="mt-1 flex justify-between font-mono text-white/60 text-xs tabular-nums">
                  <span>
                    {formatDuration(Math.floor(player.position)) ?? "0:00"}
                  </span>
                  <span>
                    {formatDuration(Math.floor(player.duration)) ?? "0:00"}
                  </span>
                </div>
              </div>
            }
            <div className="flex items-center justify-between">
              <IconButton
                label="Shuffle"
                onClick={player.toggleShuffle}
                active={player.shuffle}
              >
                <ShuffleGlyph className="h-6 w-6" />
              </IconButton>
              <IconButton label="Previous" onClick={player.previous}>
                <PrevGlyph className="h-8 w-8" />
              </IconButton>
              {
                <button
                  type="button"
                  onClick={player.toggle}
                  aria-label={player.playing ? "Pause" : "Play"}
                  className="flex h-16 w-16 items-center justify-center rounded-full bg-white text-black transition hover:scale-105"
                >
                  {player.buffering ? (
                    <span className="h-7 w-7 animate-spin rounded-full border-[3px] border-black/20 border-t-black" />
                  ) : player.playing ? (
                    <PauseGlyph className="h-8 w-8" />
                  ) : (
                    <PlayGlyph className="h-8 w-8" />
                  )}
                </button>
              }
              <IconButton label="Next" onClick={player.next}>
                <NextGlyph className="h-8 w-8" />
              </IconButton>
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
                <RepeatGlyph
                  one={player.repeat === "one"}
                  className="h-6 w-6"
                />
              </IconButton>
            </div>
            {player.error ? (
              <p className="text-center text-red-300 text-sm">{player.error}</p>
            ) : null}
          </div>
        </div>

        <div className="flex min-h-[50vh] flex-col md:min-h-0 md:flex-[2]">
          <div className="flex border-white/15 border-b">
            {(
              [
                ["next", "Up next"],
                ["lyrics", "Lyrics"],
                ["related", "Related"],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={`flex-1 py-3 font-medium text-sm uppercase tracking-wide ${tab === key ? "border-white border-b-2 text-white" : "text-white/60 hover:text-white"}`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto py-3">
            {tab === "next" ? (
              <UpNext player={player} />
            ) : tab === "lyrics" ? (
              <Lyrics videoId={current.id} />
            ) : (
              <Related player={player} track={current} />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

/** Drift (seconds) the video is moved back onto the audio for. */
const VIDEO_JUMP_SEC = 0.5;
/** Drift (seconds) under which the video plays at normal speed. */
const VIDEO_IN_STEP_SEC = 0.06;

/**
 * The song's video, as a picture following the audio: the audio keeps
 * playing (and keeps the controls, the queue and the system's media keys), the
 * video plays muted in step with it. So switching Song ⇄ Video never stops or
 * restarts the sound, and a track change, pause or seek simply carries the
 * video along. Small drift is evened out by speeding the video up or slowing
 * it down a little; a large one (a seek) moves it. The cover shows until the
 * first frame does.
 */
function VideoPane({ player }: { player: MusicPlayer }) {
  const current = player.current;
  const ref = useRef<HTMLVideoElement | null>(null);
  const [shown, setShown] = useState(false);
  // player.audio is a new function on every player update (several a second);
  // read it through a ref so the effects below run once per track.
  const audioOf = useRef(player.audio);
  audioOf.current = player.audio;
  const stream = trpc.music.stream.useQuery(
    { videoId: current?.id ?? "" },
    { enabled: Boolean(current), staleTime: 30 * 60_000 },
  );

  // Load the current track's video, starting where the audio is.
  useEffect(() => {
    const video = ref.current;
    const src = stream.data?.hls;
    setShown(false);
    if (!video || !src) return;
    const start = audioOf.current()?.currentTime ?? 0;
    let hls: Hls | null = null;
    // H.264 only: the master's AV1 and VP9 rungs don't decode everywhere.
    // hls.js wherever it runs (Chrome's own HLS would pick any rung);
    // the system's HLS on iPhone, which has no MSE.
    const avc = `${src}&family=avc`;
    if (Hls.isSupported()) {
      hls = new Hls({ startPosition: start });
      hls.loadSource(avc);
      hls.attachMedia(video);
    } else {
      video.src = avc;
      video.addEventListener(
        "loadedmetadata",
        () => {
          video.currentTime = audioOf.current()?.currentTime ?? start;
        },
        { once: true },
      );
    }
    const onPlaying = () => setShown(true);
    video.addEventListener("playing", onPlaying);
    return () => {
      video.removeEventListener("playing", onPlaying);
      hls?.destroy();
      video.removeAttribute("src");
      video.load();
    };
  }, [stream.data?.hls]);

  // Keep it in step with the audio.
  useEffect(() => {
    const id = setInterval(() => {
      const video = ref.current;
      const audio = audioOf.current();
      if (!video || !audio || video.readyState < 2) return;
      if (audio.paused) {
        if (!video.paused) video.pause();
        if (Math.abs(video.currentTime - audio.currentTime) > VIDEO_JUMP_SEC)
          video.currentTime = audio.currentTime;
        return;
      }
      const drift = video.currentTime - audio.currentTime;
      if (Math.abs(drift) > VIDEO_JUMP_SEC) {
        // A little ahead: the seek itself takes a moment.
        video.currentTime = audio.currentTime + 0.15;
        video.playbackRate = 1;
      } else if (Math.abs(drift) > VIDEO_IN_STEP_SEC) {
        video.playbackRate = drift > 0 ? 0.95 : 1.05;
      } else {
        video.playbackRate = 1;
      }
      if (video.paused) void video.play().catch(() => {});
    }, 250);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-lg bg-black shadow-2xl">
      {current?.thumbnailUrl ? (
        // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
        <img
          src={current.thumbnailUrl}
          alt=""
          className={`absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ${shown ? "opacity-0" : "opacity-100"}`}
        />
      ) : null}
      {/* Muted: the sound is the audio's. Lyrics are beside it. */}
      <video
        ref={ref}
        muted
        playsInline
        className={`h-full w-full transition-opacity duration-300 ${shown ? "opacity-100" : "opacity-0"}`}
      />
    </div>
  );
}

function TrackRow({
  track,
  active,
  onPlay,
  onRemove,
}: {
  track: Track;
  active?: boolean;
  onPlay: () => void;
  onRemove?: () => void;
}) {
  return (
    <li className="group flex items-center gap-3 rounded-md px-2 py-2 hover:bg-white/10">
      <button
        type="button"
        onClick={onPlay}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        {track.thumbnailUrl ? (
          // biome-ignore lint/performance/noImgElement: gateway-proxied image, sized by CSS.
          <img
            src={track.thumbnailUrl}
            alt=""
            loading="lazy"
            className="h-11 w-11 shrink-0 rounded object-cover"
          />
        ) : (
          <span className="h-11 w-11 shrink-0 rounded bg-white/10" />
        )}
        <span className="min-w-0 flex-1">
          <span
            className={`block truncate text-[15px] ${active ? "font-semibold text-white" : "text-white/90"}`}
          >
            {track.title}
          </span>
          <span className="block truncate text-sm text-white/60">
            {track.artists.map((a) => a.name).join(", ")}
          </span>
        </span>
      </button>
      <span className="font-mono text-white/50 text-xs tabular-nums">
        {track.durationSec ? formatDuration(track.durationSec) : ""}
      </span>
      {onRemove ? (
        <button
          type="button"
          onClick={onRemove}
          aria-label={`Remove ${track.title} from the queue`}
          className="rounded-full p-1 text-white/50 opacity-0 hover:bg-white/10 hover:text-white group-hover:opacity-100 max-md:opacity-100"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
            <path
              d="M6 6l12 12M18 6 6 18"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
            />
          </svg>
        </button>
      ) : null}
    </li>
  );
}

function UpNext({ player }: { player: MusicPlayer }) {
  return (
    <ol className="m-0 list-none p-0">
      {player.queue.map((t, i) => (
        <TrackRow
          key={`${t.id}-${i}`}
          track={t}
          active={i === player.index}
          onPlay={() => player.playAt(i)}
          onRemove={i === player.index ? undefined : () => player.removeAt(i)}
        />
      ))}
    </ol>
  );
}

function Lyrics({ videoId }: { videoId: string }) {
  const lyrics = trpc.music.lyrics.useQuery(
    { videoId },
    { staleTime: Infinity },
  );
  if (lyrics.isLoading)
    return <p className="px-2 text-white/60">Loading lyrics…</p>;
  if (!lyrics.data)
    return <p className="px-2 text-white/60">No lyrics for this song.</p>;
  return (
    <div className="px-2">
      <p className="whitespace-pre-line text-lg leading-relaxed text-white/90">
        {lyrics.data.text}
      </p>
      {lyrics.data.source ? (
        <p className="mt-6 text-white/50 text-xs">{lyrics.data.source}</p>
      ) : null}
    </div>
  );
}

function Related({ player, track }: { player: MusicPlayer; track: Track }) {
  const related = trpc.music.upNext.useQuery(
    { videoId: track.id },
    { staleTime: 30 * 60_000 },
  );
  const tracks = (related.data?.tracks ?? []).filter((t) => t.id !== track.id);
  if (related.isLoading) return <p className="px-2 text-white/60">Loading…</p>;
  if (tracks.length === 0)
    return <p className="px-2 text-white/60">Nothing related.</p>;
  return (
    <ol className="m-0 list-none p-0">
      {tracks.map((t, i) => (
        <TrackRow
          key={`${t.id}-${i}`}
          track={t}
          onPlay={() => player.playTracks(tracks, i)}
        />
      ))}
    </ol>
  );
}
