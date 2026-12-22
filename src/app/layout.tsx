import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Bowlby_One } from "next/font/google";

import "./globals.css";

// Drawn to stay readable from a distance, which is how recipes get read.
const body = Atkinson_Hyperlegible_Next({
  variable: "--font-body",
  subsets: ["latin"],
  // Next.js has no size data for this font to adjust a fallback with.
  adjustFontFallback: false,
});

const display = Bowlby_One({
  variable: "--font-display",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Unfuck your recipe",
  description:
    "Paste a link to a recipe, TikTok or Instagram reel and get only the ingredients and the steps.",
};

export const viewport: Viewport = {
  themeColor: "#ffd84d",
  colorScheme: "light",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${body.variable} ${display.variable}`}>
      <body>{children}</body>
    </html>
  );
}
