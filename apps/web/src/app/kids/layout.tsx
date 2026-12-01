import type { Metadata, Viewport } from "next";
import { Nunito } from "next/font/google";
import type { ReactNode } from "react";

const nunito = Nunito({
  variable: "--font-kids",
  subsets: ["latin"],
  weight: ["600", "700", "800", "900"],
});

/** Installable on its own: "OwnTube Kids" opens at /kids, with its own icon. */
export const metadata: Metadata = {
  manifest: "/kids.webmanifest",
  applicationName: "OwnTube Kids",
  appleWebApp: {
    capable: true,
    title: "OwnTube Kids",
    statusBarStyle: "default",
  },
  icons: {
    icon: [{ url: "/kids-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/kids-apple-touch-icon.png", sizes: "180x180" }],
  },
};

export const viewport: Viewport = { themeColor: "#2E5FD8" };

/** Kids mode: its own font and colours; the app shell leaves its chrome out here. */
export default function KidsLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${nunito.variable} kids-font min-h-full`}>{children}</div>
  );
}
