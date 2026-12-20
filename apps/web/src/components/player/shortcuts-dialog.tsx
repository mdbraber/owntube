"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { SHORTCUT_SECTIONS } from "@/components/player/player-shortcuts";

/** The `?` overview of the player's keyboard shortcuts. */
export function ShortcutsDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus({ preventScroll: true });
    // Esc and ? close it; capture, so the player's own keys don't also act.
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key === "?") {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-end justify-center sm:items-center">
      <button
        type="button"
        aria-label="Close"
        className="absolute inset-0 bg-black/45 animate-[ot-fade-in_180ms_ease-out] motion-reduce:animate-none"
        onClick={onClose}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="relative z-10 max-h-[85dvh] w-full overflow-y-auto rounded-t-2xl border border-[hsl(var(--border))] bg-[hsl(var(--card))] p-5 pb-[max(env(safe-area-inset-bottom),1.25rem)] shadow-xl animate-[ot-sheet-in_220ms_cubic-bezier(0.32,0.72,0.22,1)] motion-reduce:animate-none sm:max-w-2xl sm:rounded-2xl sm:pb-5 sm:animate-[ot-fade-in_180ms_ease-out]"
      >
        <div className="flex items-center justify-between">
          <h2 id={titleId} className="m-0 text-base font-semibold">
            Keyboard shortcuts
          </h2>
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="rounded-lg px-2 py-1 text-sm text-[hsl(var(--muted-foreground))] hover:bg-[hsl(var(--accent))] hover:text-[hsl(var(--foreground))]"
          >
            Close
          </button>
        </div>
        <div className="mt-4 grid gap-x-8 gap-y-5 sm:grid-cols-2">
          {SHORTCUT_SECTIONS.map((section) => (
            <section key={section.title}>
              <h3 className="m-0 mb-2 text-xs font-semibold uppercase tracking-wide text-[hsl(var(--muted-foreground))]">
                {section.title}
              </h3>
              <dl className="m-0 space-y-1.5">
                {section.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex items-center justify-between gap-4 text-sm"
                  >
                    <dt className="text-[hsl(var(--foreground))]">
                      {item.label}
                    </dt>
                    <dd className="m-0 flex shrink-0 items-center gap-1">
                      {item.keys.map((combo, i) => (
                        <span
                          key={combo.join("+")}
                          className="flex items-center gap-1"
                        >
                          {i > 0 &&
                          combo[0] !== "…" &&
                          item.keys[i - 1]?.[0] !== "…" ? (
                            <span className="text-xs text-[hsl(var(--muted-foreground))]">
                              or
                            </span>
                          ) : null}
                          {combo.map((k) =>
                            k === "…" ? (
                              <span
                                key={k}
                                className="text-xs text-[hsl(var(--muted-foreground))]"
                              >
                                …
                              </span>
                            ) : (
                              <kbd
                                key={k}
                                className="min-w-[1.75rem] rounded-md border border-[hsl(var(--border))] bg-[hsl(var(--muted)_/_0.5)] px-1.5 py-0.5 text-center font-mono text-xs text-[hsl(var(--foreground))]"
                              >
                                {k}
                              </kbd>
                            ),
                          )}
                        </span>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </div>
    </div>,
    // In full screen only the full-screen element shows.
    document.fullscreenElement ?? document.body,
  );
}
