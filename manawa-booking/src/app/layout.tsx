import type { Metadata } from "next";
import { Anuphan, Cormorant_Garamond } from "next/font/google";
import { AppHeader } from "@/components/AppHeader";
import { LiffAuthProvider } from "@/components/LiffAuthProvider";
import "./globals.css";

const anuphan = Anuphan({
  variable: "--font-anuphan",
  subsets: ["thai", "latin"],
  weight: ["400", "500", "600", "700"],
});

const cormorant = Cormorant_Garamond({
  variable: "--font-cormorant",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  style: ["normal", "italic"],
});

export const metadata: Metadata = {
  title: "Manawa Lakeside — Booking & Calculator",
  description:
    "Internal booking calendar and price calculator for Manawa Lakeside pool villa",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="th">
      <head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
      </head>
      <body
        className={`${anuphan.variable} ${cormorant.variable} min-h-screen antialiased selection:bg-[#C2A66E]/30 selection:text-[#132E25]`}
      >
        <LiffAuthProvider>
          <AppHeader />
          <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
            {children}
          </main>
        </LiffAuthProvider>
      </body>
    </html>
  );
}
