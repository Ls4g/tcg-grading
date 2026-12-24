import type { Metadata } from "next";
import { ClerkProvider } from "@clerk/nextjs";
import localFont from "next/font/local";
import "./globals.css";

// Fonts live in the repo (Google Fonts, OFL): fetching them during the build failed deployments at random.
const display = localFont({ src: "./fonts/bricolage-grotesque-latin.woff2", weight: "600 800", variable: "--font-display", display: "swap" });
const body = localFont({ src: "./fonts/nunito-latin.woff2", weight: "500 800", variable: "--font-body", display: "swap" });

export const metadata: Metadata = {
  title: "Slabrador",
  description: "Graded sold prices by company and grade, and whether grading a card pays.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <ClerkProvider signInUrl="/sign-in" signUpUrl="/sign-up" signInFallbackRedirectUrl="/" signUpFallbackRedirectUrl="/" appearance={{ variables: { colorPrimary: "#5b3fd9", borderRadius: "14px", fontFamily: "var(--font-body)" } }}>
      <html lang="en" className={`${display.variable} ${body.variable}`}>
        <body>{children}</body>
      </html>
    </ClerkProvider>
  );
}
