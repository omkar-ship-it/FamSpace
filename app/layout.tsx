import type { Metadata, Viewport } from "next";
import { Figtree } from "next/font/google";
import "mapbox-gl/dist/mapbox-gl.css";
import "./globals.css";

const ui = Figtree({ subsets: ["latin"], variable: "--font-ui", display: "swap" });

export const metadata: Metadata = {
  title: "SafeFam",
  description: "Your family, close. See where everyone is, and share the little moments of the day.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "SafeFam", statusBarStyle: "default" },
  icons: { icon: "/icon.svg", apple: "/apple-icon.png" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#f5f3ee" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={ui.variable}>
      <body>{children}</body>
    </html>
  );
}
