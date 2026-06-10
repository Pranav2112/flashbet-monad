import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Providers } from "@/components/Providers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  display: "swap",
  variable: "--font-inter",
});

export const metadata: Metadata = {
  title: "FlashBet",
  description: "Live on-chain prediction markets — Monad",
  icons: { icon: "/favicon.svg" },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`h-full bg-black ${inter.variable}`}>
      <body className={`h-full bg-black ${inter.className}`}>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
