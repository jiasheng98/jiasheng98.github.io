import { ExplodedView } from "@/components/exploded/ExplodedView";
import { SiteHeader } from "@/components/SiteHeader";
import { site } from "@/lib/site";

export default function HomePage() {
  return (
    <>
      <SiteHeader />
      <main id="top" className="bg-[#0A0908] text-[#F4F4F0]">
        {/* The whole first view — desk, push-in, teardown, closing line — is one scroll scene. */}
        <ExplodedView />
      </main>
      <footer className="border-t border-white/5 bg-[#0A0908]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-6 py-10 text-[13px] text-neutral-500">
          <span>© 2026 {site.name}</span>
          {site.email && (
            <a href={`mailto:${site.email}`} className="transition hover:text-white">
              {site.email}
            </a>
          )}
        </div>
      </footer>
    </>
  );
}
