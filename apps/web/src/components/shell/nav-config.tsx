import type { ReactNode } from "react";

export type NavKey =
  | "home"
  | "recommended"
  | "shorts"
  | "explore"
  | "music"
  | "kids"
  | "subs"
  | "favorites"
  | "library"
  | "algorithm"
  | "playlists"
  | "queue"
  | "saved";

type NavItem = {
  key: NavKey;
  href: string;
  label: string;
  icon: ReactNode;
  /** Filled variant shown when the item is the current page. */
  iconActive?: ReactNode;
};

const HomeIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Home</title>
    <path d="M3 9.6 12 3l9 6.6V20a1.5 1.5 0 0 1-1.5 1.5H15v-6.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v6.5H4.5A1.5 1.5 0 0 1 3 20z" />
  </svg>
);

const HomeIconActive = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Home</title>
    <path
      d="M3 9.6 12 3l9 6.6V20a1.5 1.5 0 0 1-1.5 1.5H15v-6.5a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v6.5H4.5A1.5 1.5 0 0 1 3 20z"
      fill="currentColor"
    />
  </svg>
);

const ShortsIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Shorts</title>
    <rect x="6.5" y="2.5" width="11" height="19" rx="3.5" />
    <path d="M10.4 8.7 15.4 12l-5 3.3z" fill="currentColor" stroke="none" />
  </svg>
);

const ShortsIconActive = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden>
    <title>Shorts</title>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
      d="M10 2.5h4A3.5 3.5 0 0 1 17.5 6v12a3.5 3.5 0 0 1-3.5 3.5h-4A3.5 3.5 0 0 1 6.5 18V6A3.5 3.5 0 0 1 10 2.5Zm.4 6.2 5 3.3-5 3.3z"
    />
  </svg>
);

const ExploreIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Live</title>
    <circle cx="12" cy="12" r="9" />
    <path d="m15.6 8.4-2.1 5.1-5.1 2.1 2.1-5.1z" />
    <path d="M11.6 12.4h.01" />
  </svg>
);

const ExploreIconActive = (
  <svg viewBox="0 0 24 24" fill="none" aria-hidden>
    <title>Live</title>
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
      d="M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Zm3.6 5.4-2.1 5.1-5.1 2.1 2.1-5.1z"
    />
  </svg>
);

const SubscriptionsIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Subscriptions</title>
    <path d="M6 4.5h12" />
    <path d="M4 8h16" />
    <rect x="2.5" y="11.5" width="19" height="9.5" rx="2.5" />
    <path d="M10 14.6 14 16.75l-4 2.15z" fill="currentColor" stroke="none" />
  </svg>
);

const SubscriptionsIconActive = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Subscriptions</title>
    <path d="M6 4.5h12" />
    <path d="M4 8h16" />
    <path
      fillRule="evenodd"
      clipRule="evenodd"
      fill="currentColor"
      stroke="none"
      d="M5 11.5h14a2.5 2.5 0 0 1 2.5 2.5v4.5a2.5 2.5 0 0 1-2.5 2.5H5a2.5 2.5 0 0 1-2.5-2.5V14A2.5 2.5 0 0 1 5 11.5Zm5 3.1 4 2.15-4 2.15z"
    />
  </svg>
);

const HistoryIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>History</title>
    <path d="M3 3v5h5" />
    <path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3 8" />
    <path d="M12 7.5V12l3.5 2" />
  </svg>
);

const AlgorithmIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Algorithm</title>
    <path d="M5 3v6.2M5 13.8V21" />
    <circle cx="5" cy="11.5" r="2.3" />
    <path d="M12 3v3.2M12 10.8V21" />
    <circle cx="12" cy="8.5" r="2.3" />
    <path d="M19 3v9.2M19 16.8V21" />
    <circle cx="19" cy="14.5" r="2.3" />
  </svg>
);

const PlaylistsIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Playlists</title>
    <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />
  </svg>
);

const SettingsIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Settings</title>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
  </svg>
);

/** Full primary navigation list rendered in the desktop sidebar. */
const SavedIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Saved</title>
    <path d="M6 3h12a1 1 0 0 1 1 1v17l-7-4-7 4V4a1 1 0 0 1 1-1z" />
  </svg>
);

const QueueIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Queue</title>
    <path d="M4 6h11M4 12h11M4 18h7M17 15v6M20 18h-6" />
  </svg>
);

const FavoritesIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Favorites</title>
    <path d="m12 3.2 2.7 5.5 6 .9-4.35 4.25 1.03 6-5.38-2.83-5.38 2.83 1.03-6L3.3 9.6l6-.9z" />
  </svg>
);

const FavoritesIconActive = (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinejoin="round"
    aria-hidden
  >
    <title>Favorites</title>
    <path d="m12 3.2 2.7 5.5 6 .9-4.35 4.25 1.03 6-5.38-2.83-5.38 2.83 1.03-6L3.3 9.6l6-.9z" />
  </svg>
);

const SUBSCRIPTIONS_ITEM: NavItem = {
  key: "subs",
  href: "/subscriptions",
  label: "Subscriptions",
  icon: SubscriptionsIcon,
  iconActive: SubscriptionsIconActive,
};

const RecommendedIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <title>Recommended</title>
    <path d="M12 3l2.1 5.4L20 10.5l-5.9 2.1L12 18l-2.1-5.4L4 10.5l5.9-2.1z" />
    <path d="M19 15.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
  </svg>
);

const RecommendedIconActive = (
  <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <title>Recommended</title>
    <path d="M12 3l2.1 5.4L20 10.5l-5.9 2.1L12 18l-2.1-5.4L4 10.5l5.9-2.1z" />
    <path d="M19 15.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9z" />
  </svg>
);

const MusicIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <title>Music</title>
    <path d="M9 18V5l11-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="17" cy="16" r="3" />
  </svg>
);

const MusicIconActive = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <title>Music</title>
    <path d="M9 18V5l11-2v13" />
    <circle cx="6" cy="18" r="3" fill="currentColor" />
    <circle cx="17" cy="16" r="3" fill="currentColor" />
  </svg>
);

const KidsIcon = (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <title>Kids</title>
    <circle cx="12" cy="12" r="9" />
    <circle cx="9" cy="10" r="0.6" fill="currentColor" />
    <circle cx="15" cy="10" r="0.6" fill="currentColor" />
    <path d="M8.5 14.5c1 1.2 2.1 1.8 3.5 1.8s2.5-.6 3.5-1.8" />
  </svg>
);

const KidsIconActive = (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <title>Kids</title>
    <circle cx="12" cy="12" r="10" fill="currentColor" />
    <circle cx="9" cy="10" r="1.2" fill="hsl(var(--background))" />
    <circle cx="15" cy="10" r="1.2" fill="hsl(var(--background))" />
    <path
      d="M8.5 14.5c1 1.2 2.1 1.8 3.5 1.8s2.5-.6 3.5-1.8"
      fill="none"
      stroke="hsl(var(--background))"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

/** Browse group — above the sidebar divider. */
export const SIDEBAR_NAV: NavItem[] = [
  {
    key: "home",
    href: "/",
    label: "Home",
    icon: HomeIcon,
    iconActive: HomeIconActive,
  },
  {
    key: "recommended",
    href: "/recommended",
    label: "Recommended",
    icon: RecommendedIcon,
    iconActive: RecommendedIconActive,
  },
  {
    key: "shorts",
    href: "/shorts",
    label: "Shorts",
    icon: ShortsIcon,
    iconActive: ShortsIconActive,
  },
  {
    key: "explore",
    href: "/live",
    label: "Live",
    icon: ExploreIcon,
    iconActive: ExploreIconActive,
  },
  {
    key: "music",
    href: "/music",
    label: "Music",
    icon: MusicIcon,
    iconActive: MusicIconActive,
  },
  {
    key: "kids",
    href: "/kids",
    label: "Kids",
    icon: KidsIcon,
    iconActive: KidsIconActive,
  },
];

/**
 * Personal library group — below the divider. Settings and Algorithm live in
 * the account menu (top-right avatar) only.
 */
export const SECONDARY_NAV: NavItem[] = [
  // History stays outline when active: the glyph is an arc + arrow with no
  // fillable body, so a filled variant would lose its identity.
  { key: "library", href: "/history", label: "History", icon: HistoryIcon },
  SUBSCRIPTIONS_ITEM,
  {
    key: "favorites",
    href: "/favorites",
    label: "Favorites",
    icon: FavoritesIcon,
    iconActive: FavoritesIconActive,
  },
  {
    key: "playlists",
    href: "/playlists",
    label: "Playlists",
    icon: PlaylistsIcon,
  },
  {
    key: "queue",
    href: "/queue",
    label: "Queue",
    icon: QueueIcon,
  },
  {
    key: "saved",
    href: "/saved",
    label: "Saved",
    icon: SavedIcon,
  },
];

/**
 * Tabs in the mobile bottom bar (account button is added separately):
 * Home, Subscriptions, Recommended, Saved. Everything else stays reachable via
 * the sidebar/sheet.
 */
const bottomNavItem = (key: string): NavItem => {
  const item = [...SIDEBAR_NAV, SUBSCRIPTIONS_ITEM, ...SECONDARY_NAV].find(
    (n) => n.key === key,
  );
  if (!item) throw new Error(`BOTTOM_NAV: unknown nav key "${key}"`);
  return item;
};

export const BOTTOM_NAV: NavItem[] = [
  bottomNavItem("home"),
  bottomNavItem("subs"),
  bottomNavItem("recommended"),
  bottomNavItem("saved"),
];

/**
 * Every destination that can be assigned to the mobile bottom bar (or fall
 * through to the Account button). Order here is the editor's "available" order.
 */
export const ASSIGNABLE_NAV: NavItem[] = [
  ...SIDEBAR_NAV,
  SUBSCRIPTIONS_ITEM,
  ...SECONDARY_NAV.filter((n) => n.key !== "subs"),
];

const NAV_ITEM_BY_KEY = new Map<string, NavItem>(
  ASSIGNABLE_NAV.map((n) => [n.key, n]),
);

/** Resolve a stored bottom-nav key to its item (undefined for unknown keys). */
export function navItemByKey(key: string): NavItem | undefined {
  return NAV_ITEM_BY_KEY.get(key);
}

/** Ordered items for a stored bottom-nav key list (drops unknown keys). */
export function bottomNavItemsFromKeys(keys: readonly string[]): NavItem[] {
  const items: NavItem[] = [];
  for (const key of keys) {
    const item = NAV_ITEM_BY_KEY.get(key);
    if (item) items.push(item);
  }
  return items;
}

/**
 * Links in the desktop avatar dropdown — only what the sidebar does *not*
 * carry (plus Sign out, rendered by the menu itself).
 */
export const ACCOUNT_LINKS: { href: string; label: string; icon: ReactNode }[] =
  [
    { href: "/settings", label: "Settings", icon: SettingsIcon },
    { href: "/dashboard", label: "Algorithm", icon: AlgorithmIcon },
  ];

/**
 * The mobile account sheet doubles as the sidebar's stand-in (the sidebar is
 * hidden under 901px): library group + account links. Subscriptions stays out
 * — it has a bottom-bar tab.
 */
export const MOBILE_SHEET_LINKS: {
  href: string;
  label: string;
  icon: ReactNode;
}[] = [
  // Recommended lost its bottom-bar slot (5-tab limit) — keep it reachable here.
  { href: "/recommended", label: "Recommended", icon: RecommendedIcon },
  ...SECONDARY_NAV.filter((n) => n.key !== "subs").map((n) => ({
    href: n.href,
    label: n.label,
    icon: n.icon,
  })),
  ...ACCOUNT_LINKS,
];

export function activeForPath(
  pathname: string,
  href: string,
  key: NavKey,
): boolean {
  if (href === "/") return pathname === "/";
  if (key === "explore") {
    return pathname === "/live" || pathname.startsWith("/live/");
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
