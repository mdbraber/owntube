/** Loading and error states for music pages. */
export function MusicLoading({ what }: { what: string }) {
  return (
    <p className="py-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
      Loading {what}…
    </p>
  );
}

export function MusicError({ what }: { what: string }) {
  return (
    <p className="rounded-[var(--radius-card)] border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.35)] py-10 text-center text-sm text-[hsl(var(--muted-foreground))]">
      Could not load {what}. Try again later.
    </p>
  );
}
