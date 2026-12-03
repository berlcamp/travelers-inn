import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { Geist_Mono, Inter } from "next/font/google";
import { Providers } from "@/components/providers";
import { NavProgress } from "@/components/layout/nav-progress";
import { SITE_URL } from "@/lib/site";
import { fallbackOgImage } from "@/lib/og-image";
import "./globals.css";

// The variable names are load-bearing: globals.css maps --font-sans/--font-mono
// straight through, so the family only exists if next/font defines that exact
// name here.
//
// Inter is the face of the car-rental project; staff app and portal now share
// it, along with that project's blue banking-app look.
const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin"],
  display: "swap",
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const viewport: Viewport = {
  themeColor: "#071d4f",
  viewportFit: "cover",
  width: "device-width",
  initialScale: 1,
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "Bañares Traveler's Inn",
    template: "%s · Bañares Traveler's Inn",
  },
  description: "Booking & Reservation Management System for Bañares Traveler's Inn",
  // Social share card (Facebook / Open Graph). Uses the public, guest-facing
  // copy rather than the internal system description.
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "Bañares Traveler's Inn",
    title: "Bañares Traveler's Inn",
    description:
      "Nightly stays and short day-use rooms in the heart of town. Check availability, book in seconds",
    // Dimensions matter even for a static file: they are what lets Facebook
    // draw the thumbnail on its first scrape. See lib/og-image.ts.
    images: [fallbackOgImage()],
  },
  twitter: {
    card: "summary_large_image",
    title: "Bañares Traveler's Inn",
    description:
      "Nightly stays and short day-use rooms in the heart of town. Check availability, book in seconds",
    images: ["/og-couple.jpg"],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="flex min-h-full flex-col">
        <Suspense>
          <NavProgress />
        </Suspense>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
