import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./theme-light.css";
import { PRELOAD_HREF } from "@/lib/fonts/hosting";
import { Toaster } from "@/components/ui/toaster";
import { TranslateSafe } from "@/components/TranslateSafe";

export const metadata: Metadata = {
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
  icons: { icon: "/design-studio.svg" },
  openGraph: {
    title: "Design Studio — استوديو التصميم",
    description:
      "Free & open-source graphic design tool. A community-built Canva alternative.",
    siteName: "Design Studio",
    type: "website",
  },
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
