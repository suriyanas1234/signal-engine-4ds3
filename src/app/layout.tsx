import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
});

export const metadata: Metadata = {
  title: "SignalEngine 4DS3 — High-Frequency Financial Screener & Signal Engine",
  description:
    "Interactive DSA portfolio featuring Segment Tree range queries, Monotonic Deque rolling extrema, and Bounded Min-Heap Top-K volatility screening.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen overflow-x-hidden bg-[#080a0f] font-sans text-slate-200 antialiased">
        {children}
      </body>
    </html>
  );
}
