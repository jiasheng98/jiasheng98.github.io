import type { Metadata } from "next";
import { Faculty_Glyphic, Geist, Geist_Mono } from "next/font/google";

import { site } from "@/lib/site";

import "./globals.css";

// Geist for text and headings, Geist Mono for labels, counters and numbers.
const sans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const mono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
// Faculty Glyphic for the site header: a display face with a carved, glyphic feel.
const display = Faculty_Glyphic({ variable: "--font-faculty", weight: "400", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: site.name, template: `%s — ${site.name}` },
  description: site.description,
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${sans.variable} ${mono.variable} ${display.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
