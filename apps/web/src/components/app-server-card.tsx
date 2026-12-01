"use client";

import { useEffect, useState } from "react";
import { askAppForServer, canAskAppForServer } from "@/lib/native-app";

/**
 * Inside the OwnTube Kids or Music app: which server the app uses, and its
 * "Change server" (the app shows its own server screen). Nothing elsewhere.
 */
export function AppServerCard({ className = "" }: { className?: string }) {
  const [inApp, setInApp] = useState(false);
  useEffect(() => setInApp(canAskAppForServer()), []);
  if (!inApp) return null;
  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-current/15 p-4 ${className}`}
    >
      <div className="min-w-0">
        <p className="m-0 font-bold">This app&apos;s server</p>
        <p className="m-0 truncate text-sm opacity-70">
          {window.location.host}
        </p>
      </div>
      <button
        type="button"
        onClick={askAppForServer}
        className="rounded-full border border-current/30 px-4 py-2 font-bold text-sm"
      >
        Change server
      </button>
    </div>
  );
}
