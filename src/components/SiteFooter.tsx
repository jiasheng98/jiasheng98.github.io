import { ArrowUp, ArrowUpRight } from "lucide-react";

import { site } from "@/lib/site";

/** Closing footer: a quiet sign-off, contact, links, and a way back up. */
export function SiteFooter() {
  const links = site.links.filter((link) => link.href);
  return (
    <footer className="relative border-t border-white/10 bg-[#08090B] text-neutral-400">
      <div className="px-6 pt-20 pb-10 md:px-12">
        <div className="grid gap-12 md:grid-cols-[1fr_auto] md:items-end">
          <div>
            <p className="max-w-[16ch] text-4xl leading-[1.05] font-semibold tracking-[-0.03em] text-white md:text-6xl">
              Products designed and built with care.
            </p>
            {site.email && (
              <a
                href={`mailto:${site.email}`}
                className="group mt-8 inline-flex items-center gap-2 text-lg text-neutral-200 underline decoration-white/20 underline-offset-8 transition hover:text-white hover:decoration-white/60"
              >
                {site.email}
                <ArrowUpRight
                  aria-hidden="true"
                  className="size-[16px] shrink-0 opacity-70 transition group-hover:opacity-100"
                  strokeWidth={1.75}
                />
              </a>
            )}
          </div>
          <ul className="flex flex-col gap-3 text-sm md:items-end">
            {links.map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group inline-flex items-center gap-1.5 transition hover:text-white"
                >
                  {link.label}
                  <ArrowUpRight
                    aria-hidden="true"
                    className="size-[14px] shrink-0 opacity-70 transition group-hover:opacity-100"
                    strokeWidth={1.75}
                  />
                </a>
              </li>
            ))}
          </ul>
        </div>
        <div className="mt-20 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6 text-[13px] text-neutral-500">
          <span>
            © {new Date().getFullYear()} {site.name}
          </span>
          <a
            href="#top"
            className="group inline-flex items-center gap-1.5 transition hover:text-white"
          >
            Back to top
            <ArrowUp
              aria-hidden="true"
              className="size-[14px] shrink-0 opacity-70 transition group-hover:opacity-100"
              strokeWidth={1.75}
            />
          </a>
        </div>
      </div>
    </footer>
  );
}
