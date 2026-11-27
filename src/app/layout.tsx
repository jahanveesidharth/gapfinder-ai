import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "GapFinder AI — Diagnostic Study Engine",
    template: "%s | GapFinder AI",
  },
  description:
    "Clinical study diagnostics: upload materials, map exam weightage, take grounded quizzes, diagnose weak topics, and follow a dynamic revision plan.",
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
