import { site } from "@/lib/site";

/** Slim, translucent global header that sits over the scene. */
export function SiteHeader() {
  return (
    <header className="fixed inset-x-0 top-0 z-50 border-b border-white/5 bg-[#0A0908]/40 backdrop-blur-md">
      <div className="mx-auto flex h-12 max-w-6xl items-center justify-between px-6 text-[13px]">
        <a href="#top" className="font-medium tracking-tight text-neutral-200">
          {site.name}
        </a>
        <nav className="flex items-center gap-6 text-neutral-400">
          <a
            href="https://gptchart.ai"
            target="_blank"
            rel="noopener noreferrer"
            className="transition hover:text-white"
          >
            GPTChart.ai ↗
          </a>
          {site.email && (
            <a href={`mailto:${site.email}`} className="transition hover:text-white">
              Contact
            </a>
          )}
        </nav>
      </div>
    </header>
  );
}
