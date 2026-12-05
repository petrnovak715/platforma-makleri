import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";

const inter = Inter({ subsets: ["latin", "latin-ext"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "Platforma pro nemovitosti", template: "%s · Platforma pro nemovitosti" },
  description: "Kompletní prezentace nemovitosti z mobilu: půdorysy, AI fotografie, videa a fotografové na jednom místě.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="cs" className={inter.variable}>
      <body className="min-h-dvh font-sans antialiased" style={{ fontFamily: "var(--font-inter), var(--font-sans)" }}>
        {children}
      </body>
    </html>
  );
}
