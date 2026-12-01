/* The Music player's control icons (24px, currentColor). */

export function PlayGlyph({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M8 5.5v13l10.5-6.5z" fill="currentColor" />
    </svg>
  );
}

export function PauseGlyph({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M7 5h3.5v14H7zm6.5 0H17v14h-3.5z" fill="currentColor" />
    </svg>
  );
}

export function PrevGlyph({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M6 5h2v14H6zm3.5 7L19 5v14z" fill="currentColor" />
    </svg>
  );
}

export function NextGlyph({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d="M16 5h2v14h-2zM5 5l9.5 7L5 19z" fill="currentColor" />
    </svg>
  );
}

export function ShuffleGlyph({
  className = "h-5 w-5",
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M4 7h3.5c2 0 3.2 1 4.3 2.7l1.4 2.2c1.1 1.8 2.3 3.1 4.3 3.1H20M4 17h3.5c1.4 0 2.4-.6 3.2-1.6M13.3 8.6c.8-1 1.8-1.6 3.2-1.6H20M17.5 4.5 20 7l-2.5 2.5M17.5 14.5 20 17l-2.5 2.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function RepeatGlyph({
  one = false,
  className = "h-5 w-5",
}: {
  one?: boolean;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="M5 11V9a2 2 0 0 1 2-2h11.5M16 4.5 18.5 7 16 9.5M19 13v2a2 2 0 0 1-2 2H5.5M8 19.5 5.5 17 8 14.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {one ? (
        <text
          x="12"
          y="14.2"
          textAnchor="middle"
          fontSize="6.5"
          fontWeight="700"
          fill="currentColor"
        >
          1
        </text>
      ) : null}
    </svg>
  );
}

export function ChevronDownGlyph({
  className = "h-6 w-6",
}: {
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path
        d="m6 9 6 6 6-6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
