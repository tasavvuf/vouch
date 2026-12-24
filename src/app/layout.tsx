import type { Metadata, Viewport } from "next";
import {
  Instrument_Sans,
  Instrument_Serif,
  JetBrains_Mono,
} from "next/font/google";
import { Analytics } from "@vercel/analytics/next";

import { Providers } from "@/components/providers";

import "./globals.css";

const instrumentSans = Instrument_Sans({
  subsets: ["latin"],
  variable: "--font-instrument-sans",
  display: "swap",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-instrument-serif",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://vouch-beta-rose.vercel.app"),
  title: {
    default: "Vouch — Requests, properly reviewed",
    template: "%s · Vouch",
  },
  description:
    "A focused workspace for creating, submitting, and reviewing requests with enforced workflow rules.",
  applicationName: "Vouch",
  openGraph: {
    title: "Vouch — Requests, properly reviewed",
    description:
      "Create, submit, and review requests through a controlled workflow with role-based permissions.",
    siteName: "Vouch",
    type: "website",
  },
};

export const viewport: Viewport = {
  themeColor: "#08090a",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${instrumentSans.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body className="min-h-full">
        <div aria-hidden className="app-backdrop" />
        <div className="relative z-10 min-h-screen">
          <Providers>{children}</Providers>
        </div>
        <Analytics />
      </body>
    </html>
  );
}
