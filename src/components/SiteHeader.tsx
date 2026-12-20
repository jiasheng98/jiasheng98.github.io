"use client";

import { motion, useScroll, useSpring } from "motion/react";

import { ArrowUpRight } from "lucide-react";
import Link from "next/link";

import { site } from "@/lib/site";

/**
 * Global header: floats over the scene on a soft fade instead of a bar, with a hairline that
 * fills as you scroll through the page. The name always leads home; `external` adds a link out to
 * the live product on a project page.
 */
export function SiteHeader({ external }: { external?: { label: string; href: string } } = {}) {
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30 });

  return (
    <header className="fixed inset-x-0 top-0 z-50">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-linear-to-b from-[#060709]/80 to-transparent"
      />
      <div className="relative flex h-16 items-center justify-between px-6 text-[13px] md:px-12">
        <Link href="/" className="group flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element -- static export, pre-sized asset */}
          <img
            src="/logo.webp"
            alt=""
            width={32}
            height={32}
            className="h-8 w-8 rounded-full ring-1 ring-white/15"
          />
          <span className="font-[family-name:var(--font-faculty)] text-[15px] tracking-tight whitespace-nowrap text-white">
            {site.name}
          </span>
          <span aria-hidden="true" className="hidden h-3 w-px bg-white/20 sm:block" />
          <span className="hidden font-[family-name:var(--font-faculty)] text-[15px] text-neutral-400 transition group-hover:text-neutral-200 sm:block">
            {site.role}
          </span>
        </Link>
        <nav className="flex items-center gap-2">
          {external && (
            <a
              href={external.href}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-neutral-300 transition hover:bg-white/5 hover:text-white"
            >
              {external.label}
              <ArrowUpRight
                aria-hidden="true"
                className="size-[14px] shrink-0 opacity-70 transition group-hover:opacity-100"
                strokeWidth={1.75}
              />
            </a>
          )}
          <Link
            href="/#about"
            className="hidden rounded-full px-3 py-1.5 text-neutral-300 transition hover:bg-white/5 hover:text-white sm:inline-flex"
          >
            About
          </Link>
          <a
            href={site.resume}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden rounded-full px-3 py-1.5 text-neutral-300 transition hover:bg-white/5 hover:text-white sm:inline-flex"
          >
            Resume
          </a>
          {site.email && (
            <a
              href={`mailto:${site.email}`}
              className="rounded-full bg-white/10 px-4 py-1.5 whitespace-nowrap text-white ring-1 ring-white/15 backdrop-blur-md transition hover:bg-white/15"
            >
              Get in touch
            </a>
          )}
        </nav>
      </div>
      {/* Scroll progress. */}
      <motion.div
        aria-hidden="true"
        style={{ scaleX: progress }}
        className="absolute inset-x-0 top-0 h-px origin-left bg-white/50"
      />
    </header>
  );
}
