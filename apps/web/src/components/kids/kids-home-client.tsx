"use client";

import { useState } from "react";
import { KidsShell } from "@/components/kids/kids-shell";
import {
  KidsItemsGrid,
  KidsMessage,
  KidsTilesSkeleton,
} from "@/components/kids/kids-tiles";
import { useKidsAudience } from "@/components/kids/use-kids-audience";
import { trpc } from "@/trpc/react";

/** The home screen: YouTube Kids' categories as big buttons, and the open one's videos. */
export function KidsHomeClient() {
  const [category, setCategory] = useState<string | undefined>(undefined);
  const audience = useKidsAudience();
  const home = trpc.kids.home.useQuery(
    { ...(category ? { category } : {}), audience },
    {
      enabled: audience !== undefined,
      staleTime: 10 * 60_000,
      placeholderData: (previous) => previous,
    },
  );
  const data = home.data;
  const open = data?.categories.find((c) => c.key === data.category);

  return (
    <KidsShell accent={open?.color}>
      {data && data.categories.length > 0 ? (
        <nav
          aria-label="Categories"
          className="mb-8 flex justify-center gap-3 overflow-x-auto pt-2 pb-3 sm:gap-6"
        >
          {data.categories.map((c) => {
            const active = c.key === data.category;
            return (
              <button
                key={c.key}
                type="button"
                aria-pressed={active}
                onClick={() => setCategory(c.params)}
                className="group flex shrink-0 flex-col items-center gap-2 outline-none"
              >
                <span
                  className={`flex h-20 w-20 items-center justify-center rounded-full border-[5px] text-white shadow-[0_6px_0_rgb(0_0_0/0.15)] transition sm:h-24 sm:w-24 ${active ? "scale-110 border-white" : "border-white/0 opacity-90 group-hover:scale-105 group-hover:opacity-100"} group-focus-visible:ring-4 group-focus-visible:ring-white`}
                  style={{ backgroundColor: c.color ?? "#64748b" }}
                >
                  <CategoryGlyph name={c.key} />
                </span>
                <span
                  className={`rounded-full px-3 py-0.5 font-black text-sm sm:text-base ${active ? "bg-white text-slate-900" : "text-slate-900/80"}`}
                >
                  {c.title}
                </span>
              </button>
            );
          })}
        </nav>
      ) : null}
      {home.isError && !data ? (
        <KidsMessage title="Oops!">
          YouTube Kids didn&apos;t answer. Try again in a moment.
        </KidsMessage>
      ) : !data ? (
        <KidsTilesSkeleton />
      ) : (
        <div
          className={
            home.isFetching && home.isPlaceholderData ? "opacity-60" : ""
          }
        >
          <KidsItemsGrid
            videos={data.videos}
            channels={data.channels}
            playlists={data.playlists}
          />
        </div>
      )}
    </KidsShell>
  );
}

function CategoryGlyph({ name }: { name: string }) {
  const common = {
    width: 44,
    height: 44,
    viewBox: "0 0 24 24",
    "aria-hidden": true,
  } as const;
  switch (name) {
    case "shows":
      return (
        <svg {...common}>
          <title>Shows</title>
          <rect x="3" y="6" width="18" height="13" rx="3" fill="currentColor" />
          <path
            d="m8 2.5 4 3.5 4-3.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path d="M10 9.5v6l5-3z" fill="rgb(0 0 0 / 0.35)" />
        </svg>
      );
    case "music":
      return (
        <svg {...common}>
          <title>Music</title>
          <path
            d="M9 17.5V5.5l11-2.5v12"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          <circle cx="6" cy="17.5" r="3.2" fill="currentColor" />
          <circle cx="17" cy="15" r="3.2" fill="currentColor" />
        </svg>
      );
    case "learning":
      return (
        <svg {...common}>
          <title>Learning</title>
          <path
            d="M12 2.5a7 7 0 0 0-4 12.7V18h8v-2.8A7 7 0 0 0 12 2.5z"
            fill="currentColor"
          />
          <rect
            x="8.5"
            y="19"
            width="7"
            height="2.5"
            rx="1.2"
            fill="currentColor"
          />
        </svg>
      );
    case "explore":
      return (
        <svg {...common}>
          <title>Explore</title>
          <circle
            cx="12"
            cy="12"
            r="9"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
          />
          <path d="m15.5 8.5-2 5-5 2 2-5z" fill="currentColor" />
        </svg>
      );
    case "gaming":
      return (
        <svg {...common}>
          <title>Gaming</title>
          <path
            d="M7 7h10a5 5 0 0 1 4.8 6.3l-.8 3a2.6 2.6 0 0 1-4.4 1L14.5 15h-5l-2.1 2.3a2.6 2.6 0 0 1-4.4-1l-.8-3A5 5 0 0 1 7 7z"
            fill="currentColor"
          />
          <path
            d="M7.5 10v3M6 11.5h3"
            stroke="rgb(0 0 0 / 0.35)"
            strokeWidth="1.8"
            strokeLinecap="round"
          />
          <circle cx="16" cy="10.5" r="1" fill="rgb(0 0 0 / 0.35)" />
          <circle cx="17.5" cy="12.5" r="1" fill="rgb(0 0 0 / 0.35)" />
        </svg>
      );
    default:
      return (
        <svg {...common}>
          <title>{name}</title>
          <path
            d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z"
            fill="currentColor"
          />
        </svg>
      );
  }
}
