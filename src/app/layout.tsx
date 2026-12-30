import type { Metadata, Viewport } from "next";
import { Red_Hat_Display, Red_Hat_Text } from "next/font/google";
import "./globals.css";

const head = Red_Hat_Display({ subsets: ["latin"], weight: ["800", "900"], variable: "--font-head" });
const text = Red_Hat_Text({ subsets: ["latin"], weight: ["400", "600", "700"], variable: "--font-text" });

export const metadata: Metadata = {
  title: { default: "Sixfold: custom print, designed online", template: "%s | Sixfold" },
  description: "Labels, race numbers, MTB boards, stamps, trophies and laser-cut work. Get an instant price, design it in your browser and approve a proof before we print.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#eceef0" };

// Pages read the session cookie; the catalogue behind them is cached (see services/catalogue.ts).
export const dynamic = "force-dynamic";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="en" data-scroll-behavior="smooth" className={`${head.variable} ${text.variable}`}><body className="flex min-h-dvh flex-col antialiased">{children}</body></html>;
}
