import {
  CAPTIONS_FRAME,
  FILLED_ICON_PATHS,
  STROKED_ICON_PATHS,
} from "@/lib/action-icon-paths";
export function PlayIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Play"
    >
      <title>Play</title>
      <path d={FILLED_ICON_PATHS.play} />
    </svg>
  );
}

export function BigPlayOverlayIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Play"
    >
      <title>Play</title>
      <path d={FILLED_ICON_PATHS.play} />
    </svg>
  );
}
export function PauseIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Pause"
    >
      <title>Pause</title>
      <path d={FILLED_ICON_PATHS.pause} />
    </svg>
  );
}
export function MuteIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Muted"
    >
      <title>Muted</title>
      <path d="M16.5 12c0-1.77-1.02-3.29-2.5-4.03v2.21l2.45 2.45c.03-.2.05-.41.05-.63zm2.5 0c0 .94-.2 1.82-.54 2.64l1.51 1.51A8.796 8.796 0 0021 12c0-4.28-2.99-7.86-7-8.77v2.06c2.89.86 5 3.54 5 6.71zM4.27 3L3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.17v2.06a8.99 8.99 0 003.69-1.81L19.73 21 21 19.73l-9-9L4.27 3zM12 4L9.91 6.09 12 8.18V4z" />
    </svg>
  );
}
export function VolHighIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Volume high"
    >
      <title>Volume high</title>
      <path d="M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z" />
    </svg>
  );
}
export function VolLowIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Volume low"
    >
      <title>Volume low</title>
      <path d="M7 9v6h4l5 5V4l-5 5H7zm9.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02z" />
    </svg>
  );
}
export function FsEnterIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Enter fullscreen"
    >
      <title>Enter fullscreen</title>
      <path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z" />
    </svg>
  );
}
export function FsExitIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Exit fullscreen"
    >
      <title>Exit fullscreen</title>
      <path d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z" />
    </svg>
  );
}
export function GearIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Settings"
    >
      <title>Settings</title>
      <path d="M19.14,12.94c.04-.31.06-.62.06-.94 0-.32-.02-.63-.06-.94l2.03-1.58a.49.49,0,0,0,.12-.61L19.36,5.42a.488.488,0,0,0-.59-.22l-2.39.96a7.06,7.06,0,0,0-1.62-.94l-.36-2.54a.488.488,0,0,0-.49-.42H10.09a.488.488,0,0,0-.49.42l-.36,2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.488.488,0,0,0-.59.22L2.71,8.87a.488.488,0,0,0,.12.61L4.86,11.06c-.04.31-.06.63-.06.94,0,.32.02.63.06.94L2.83,14.52a.49.49,0,0,0-.12.61l1.92,3.32a.488.488,0,0,0,.59.22l2.39-.96c.49.38,1.03.7,1.62.94l.36,2.54a.488.488,0,0,0,.49.42h3.84a.488.488,0,0,0,.49-.42l.36-2.54c.59-.24,1.13-.56,1.62-.94l2.39.96a.488.488,0,0,0,.59-.22l1.92-3.32a.488.488,0,0,0-.12-.61L19.14,12.94zM12,15.6A3.6,3.6,0,1,1,15.6,12,3.6,3.6,0,0,1,12,15.6Z" />
    </svg>
  );
}

export function PipIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Picture in picture"
    >
      <title>Picture in picture</title>
      <path d="M19 7H5c-1.1 0-2 .9-2 2v8c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V9c0-1.1-.9-2-2-2zm0 10H5V9h14v8zm-8-7h7v5h-7z" />
    </svg>
  );
}

export function CinemaIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Cinema mode"
    >
      <title>Cinema mode</title>
      <path d="M18 3v2h-2V3H8v2H6V3H4v18h2v-2h2v2h8v-2h2v2h2V3h-2zM8 17H6v-2h2v2zm0-4H6v-2h2v2zm0-4H6V7h2v2zm10 8h-2v-2h2v2zm0-4h-2v-2h2v2zm0-4h-2V7h2v2z" />
    </svg>
  );
}

export function CaptionsIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label="Subtitles"
    >
      <title>Subtitles</title>
      <rect
        x={CAPTIONS_FRAME.x}
        y={CAPTIONS_FRAME.y}
        width={CAPTIONS_FRAME.width}
        height={CAPTIONS_FRAME.height}
        rx={CAPTIONS_FRAME.rx}
      />
      <path d={STROKED_ICON_PATHS.captionsLines} />
    </svg>
  );
}

export function AirPlayIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="AirPlay"
    >
      <title>AirPlay</title>
      <path d="M5 17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-1v-2h1V5H4v10h1v2zm7-2l6 6H6l6-6z" />
    </svg>
  );
}

/** A TV: "Play on a TV" (OwnTube TV apps, AirPlay, Cast). */
export function TvIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="2" y="7" width="20" height="15" rx="2" />
      <polyline points="17 2 12 7 7 2" />
    </svg>
  );
}

/**
 * Google Cast's icon (Material Icons "cast" / "cast_connected", Apache 2.0):
 * the one viewers know from YouTube and Android for "send to a TV".
 */
export function CastIcon({
  className,
  connected = false,
}: {
  className?: string;
  connected?: boolean;
}) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
    >
      <path
        d={
          connected
            ? "M1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm18-7H5v1.63c3.96 1.28 7.09 4.41 8.37 8.37H19V7zM1 10v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11zm20-7H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2z"
            : "M21 3H3c-1.1 0-2 .9-2 2v3h2V5h18v14h-7v2h7c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zM1 18v3h3c0-1.66-1.34-3-3-3zm0-4v2c2.76 0 5 2.24 5 5h2c0-3.87-3.13-7-7-7zm0-4v2c4.97 0 9 4.03 9 9h2c0-6.08-4.93-11-11-11z"
        }
      />
    </svg>
  );
}

export function PreviousIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Previous"
    >
      <title>Previous</title>
      <path d="M6 6h2v12H6zm3.5 6L18 18V6z" />
    </svg>
  );
}

export function NextIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="currentColor"
      role="img"
      aria-label="Next"
    >
      <title>Next</title>
      <path d="M6 18l8.5-6L6 6v12zm10-12v12h2V6z" />
    </svg>
  );
}
