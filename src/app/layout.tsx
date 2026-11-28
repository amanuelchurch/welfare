import type { Metadata } from "next";
import { Geist } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

// Every page shows live data from the database, so render on each request, never at build time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Church Welfare",
  description: "Member registration, monthly contributions and welfare expenses",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} h-full antialiased`}>
      <body className="min-h-full bg-stone-100 text-stone-900">{children}</body>
    </html>
  );
}
