"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

/**
 * Asks for the four-digit parent PIN on a big keypad (keyboard digits work
 * too). `onSubmit` answers null when the PIN worked, else what to show.
 */
export function KidsPinDialog({
  title,
  subtitle,
  onSubmit,
  onClose,
}: {
  title: string;
  subtitle?: string;
  onSubmit: (pin: string) => Promise<string | null>;
  onClose: () => void;
}) {
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (pin.length !== 4 || busy) return;
    setBusy(true);
    onSubmit(pin)
      .then((message) => {
        if (message) {
          setError(message);
          setPin("");
        }
      })
      .catch(() => {
        setError("Something went wrong. Try again.");
        setPin("");
      })
      .finally(() => setBusy(false));
  }, [pin, busy, onSubmit]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (/^\d$/.test(e.key))
        setPin((p) => (p.length < 4 ? p + e.key : p));
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const press = (digit: string) => {
    setError(null);
    setPin((p) => (p.length < 4 ? p + digit : p));
  };

  // On <body>: the header it opens from is its own stacking context.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-xs rounded-[32px] bg-white p-6 text-center shadow-2xl">
        <p className="font-black text-slate-900 text-xl">{title}</p>
        {subtitle ? (
          <p className="mt-1 font-semibold text-slate-500 text-sm">
            {subtitle}
          </p>
        ) : null}
        <div className="my-5 flex justify-center gap-3" aria-live="polite">
          {[0, 1, 2, 3].map((i) => (
            <span
              key={i}
              className={`h-4 w-4 rounded-full ${i < pin.length ? "bg-slate-900" : "bg-slate-200"}`}
            />
          ))}
        </div>
        <p className="mb-3 min-h-5 font-bold text-red-600 text-sm">
          {error ?? ""}
        </p>
        <div className="grid grid-cols-3 gap-3">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <KeypadButton key={d} onClick={() => press(d)} disabled={busy}>
              {d}
            </KeypadButton>
          ))}
          <KeypadButton onClick={onClose} small>
            Cancel
          </KeypadButton>
          <KeypadButton onClick={() => press("0")} disabled={busy}>
            0
          </KeypadButton>
          <KeypadButton
            onClick={() => setPin((p) => p.slice(0, -1))}
            disabled={busy}
            small
            label="Delete"
          >
            ⌫
          </KeypadButton>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function KeypadButton({
  children,
  onClick,
  disabled,
  small,
  label,
}: {
  children: React.ReactNode;
  onClick: () => void;
  disabled?: boolean;
  small?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      className={`h-14 rounded-2xl bg-slate-100 font-black text-slate-900 transition active:scale-95 active:bg-slate-200 disabled:opacity-50 ${small ? "text-sm" : "text-2xl"}`}
    >
      {children}
    </button>
  );
}
