import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
    : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : "http://localhost:3000");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "GapFinder AI — Diagnostic Study Engine",
    template: "%s | GapFinder AI",
  },
  description:
    "Clinical study diagnostics: upload materials, map exam weightage, take grounded quizzes, diagnose weak topics, and follow a dynamic revision plan.",
  openGraph: {
    type: "website",
    siteName: "GapFinder AI",
    title: "GapFinder AI — Diagnostic Study Engine",
    description:
      "Test against your own syllabus and notes, diagnose weak topics weighted by past-paper importance, and follow a dynamic citation-backed revision plan.",
  },
  twitter: {
    card: "summary_large_image",
    title: "GapFinder AI — Diagnostic Study Engine",
    description:
      "Citation-backed diagnostic quizzes, gap reports, active recall flashcards, and dynamic revision plans.",
  },
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const cookieStore = await cookies();
  const themeCookie = cookieStore.get("gapfinder_theme")?.value;
  const htmlClass =
    themeCookie === "dark" ? "dark" : themeCookie === "light" ? "light" : "";

  return (
    <html lang="en" className={`${inter.variable} ${htmlClass}`}>
      <head>
        <meta name="color-scheme" content="light dark" />
      </head>
      <body className="min-h-dvh antialiased selection:bg-teal-200 selection:text-teal-950 dark:selection:bg-teal-800 dark:selection:text-teal-50">
        {children}
      </body>
    </html>
  );
}
