import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { THEME_BOOT } from "@/lib/theme-boot";
import "./globals.css";

// The optical size axis gives the big timer Inter's tighter display cut automatically.
const inter = Inter({
  subsets: ["latin"],
  axes: ["opsz"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "12×30",
  description: "Set a daily work goal and track your streak with friends.",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "12×30", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f3f4f6" },
    { media: "(prefers-color-scheme: dark)", color: "#15171c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={inter.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
