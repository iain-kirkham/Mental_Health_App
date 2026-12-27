import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import React from "react";
import { Toaster } from "sonner";
import {
  ClerkProvider
} from '@clerk/nextjs'

import { Navbar } from '@/components/Navbar'
import { ThemeProvider } from '@/components/theme-provider'
import { FocusReflection } from '@/components/focus/FocusReflection'
import { TaskStoreBridge } from '@/components/TaskStoreBridge'
import { TimerStoreBridge } from '@/components/TimerStoreBridge'
import { QueryProvider } from '@/components/QueryProvider'

const geistSans = localFont({
  src: "./fonts/GeistVF.woff",
  variable: "--font-geist-sans",
  weight: "100 900",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  variable: "--font-geist-mono",
  weight: "100 900",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://planner.iainkirkham.dev"),
  title: "ADHD Focus Companion",
  description: "A planner and focus timer designed with ADHD in mind",
  // The card shown when a link is shared. Its picture is opengraph-image.png. There is no title or
  // description here, because every page would inherit them instead of using its own.
  openGraph: { type: "website", siteName: "ADHD Focus Companion", locale: "en_GB" },
  twitter: { card: "summary_large_image" },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} font-sans antialiased`}
      >
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          <ClerkProvider>
            <QueryProvider>
              <TaskStoreBridge />
              <TimerStoreBridge />
              <Navbar />
              {children}
              <FocusReflection />
            </QueryProvider>
          </ClerkProvider>
        </ThemeProvider>
        <Toaster richColors closeButton />
      </body>
    </html>
  );
}
