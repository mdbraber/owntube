"use client";

/** "More!" at the end of a list that YouTube Kids can continue. */
export function KidsMoreButton({
  onClick,
  busy,
}: {
  onClick: () => void;
  busy: boolean;
}) {
  return (
    <div className="mt-10 flex justify-center">
      <button
        type="button"
        onClick={onClick}
        disabled={busy}
        className="rounded-full bg-white px-8 py-3 font-black text-lg text-slate-900 shadow-[0_5px_0_rgb(0_0_0/0.12)] transition hover:scale-105 active:translate-y-0.5 disabled:opacity-60"
      >
        {busy ? "Loading…" : "More!"}
      </button>
    </div>
  );
}
