import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./theme-light.css";
import { PRELOAD_HREF } from "@/lib/fonts/hosting";
import { Toaster } from "@/components/ui/toaster";
import { TranslateSafe } from "@/components/TranslateSafe";

export const metadata: Metadata = {
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL
        ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
        : "https://design-studio-pink.vercel.app"),
  ),
  title: "Design Studio — استوديو التصميم",
  description:
    "Design Studio is your creative workspace for social posts, presentations, posters, logos and more.",
  keywords: [
    "design studio",
    "design tool",
    "open source",
    "canva alternative",
    "graphic design",
    "templates",
    "drag and drop editor",
  ],
  authors: [{ name: "Ashiq Hussain Mir" }],
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/brand/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/brand/ds-icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/brand/apple-touch-icon.png", sizes: "180x180" }],
  },
  openGraph: {
    title: "Design Studio — استوديو التصميم",
    description:
      "Free & open-source graphic design tool. A community-built Canva alternative.",
    siteName: "Design Studio",
    type: "website",
    images: [{ url: "/brand/og-image.png", width: 1200, height: 630, alt: "Design Studio" }],
  },
  twitter: { card: "summary_large_image", images: ["/brand/og-image.png"] },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0F1015",
  colorScheme: "dark light",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <head>
        {/* apply the saved theme before first paint (no flash). Default = dark. */}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "try{if(localStorage.getItem('ds-theme')==='light'){var e=document.documentElement;e.classList.remove('dark');e.classList.add('light');e.style.colorScheme='light'}}catch(e){}",
          }}
        />
        {/* design font library — served first-party via /api/fonts/css (a CDN-cached relay of Google Fonts) */}
        {/* eslint-disable-next-line @next/next/no-page-custom-font -- App Router root layout applies to all pages */}
        <link
          href={PRELOAD_HREF}
          rel="stylesheet"
        />
      </head>
      <body className="antialiased bg-background text-foreground">
        <TranslateSafe />
        {children}
        <Toaster />
      </body>
    </html>
  );
}
