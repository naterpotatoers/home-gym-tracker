import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { unstable_rethrow } from "next/navigation";
import { Suspense } from "react";
import { Analytics } from "@vercel/analytics/next"
import { Nav } from "@/components/nav";
import { SeedBanner } from "@/components/ui";
import { loadGymData } from "@/lib/db/snapshot";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Every page names itself ("Plan · Nates Gym") — in the tab, the history
  // list, and to a screen reader on each navigation.
  title: { template: "%s · Nates Gym", default: "Nates Gym" },
  description: "Programs, workouts, and strength metrics for the garage gym",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f6f9" },
    { media: "(prefers-color-scheme: dark)", color: "#161a21" },
  ],
};

/**
 * The setup banner, on every route that needs it. Per-request cache() means
 * this loadGymData() call is the page's own, not a second fetch.
 *
 * Its own component, behind Suspense, and it swallows a failed load: the
 * layout sits ABOVE error.tsx's boundary, so a snapshot that fails here would
 * skip the app's error screen altogether. Returning nothing leaves the page's
 * own failed load to land in error.tsx, with the nav still on screen.
 */
async function SeedBannerSlot() {
  try {
    const data = await loadGymData();
    if (data.source !== "seed") return null;
  } catch (e) {
    unstable_rethrow(e); // Next's own signals (dynamic rendering) pass through
    return null;
  }
  return (
    <div className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-6">
      <SeedBanner />
    </div>
  );
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans">
        <Nav />
        <Suspense fallback={null}>
          <SeedBannerSlot />
        </Suspense>
        {children}
        <Analytics />
      </body>
    </html>
  );
}
