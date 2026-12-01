import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import { MusicAppShell } from "@/components/music-app/music-app-shell";

/** Installable on its own: "OwnTube Music", opening at /music. */
export const metadata: Metadata = {
  title: { default: "Music", template: "%s · OwnTube Music" },
  manifest: "/music.webmanifest",
  applicationName: "OwnTube Music",
  appleWebApp: {
    capable: true,
    title: "OwnTube Music",
    statusBarStyle: "black-translucent",
  },
  icons: {
    icon: [{ url: "/music-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/music-apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = { themeColor: "#030303" };

/** OwnTube Music: its own frame and player; the app shell leaves its chrome out here. */
export default function MusicLayout({ children }: { children: ReactNode }) {
  return <MusicAppShell>{children}</MusicAppShell>;
}
