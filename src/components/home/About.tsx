import { ArrowUpRight } from "lucide-react";

import { site } from "@/lib/site";

/** Short facts beside the bio: label in mono, value in plain text. */
const facts = [
  { label: "Based in", value: "Tokyo, Japan" },
  { label: "Now", value: "UX Designer, EPAM Systems" },
  { label: "Experience", value: "6+ years in product, UI and UX" },
  { label: "Languages", value: "English, Japanese (JLPT N2), Mandarin, Cantonese, Malay" },
];

/**
 * About: who designs and builds these projects, laid out like a case-study section (mono label,
 * Faculty Glyphic takeaway in a sticky left column, detail on the right), with ways to get in
 * touch and the resume.
 */
export function About() {
  const links = [
    { label: "Resume (PDF)", href: site.resume, external: true },
    ...site.links.filter((link) => link.href).map((link) => ({ ...link, external: true })),
    ...(site.email ? [{ label: site.email, href: `mailto:${site.email}`, external: false }] : []),
  ];

  return (
    <section
      id="about"
      aria-labelledby="about-title"
      className="scroll-mt-20 border-t border-white/10 px-6 py-20 md:px-12 md:py-28"
    >
      <div className="grid gap-10 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16">
        <div className="lg:sticky lg:top-28 lg:self-start">
          <p
            id="about-title"
            className="font-mono text-[11px] tracking-[0.22em] text-neutral-400 uppercase"
          >
            About
          </p>
          <p className="mt-4 bg-linear-to-b from-white to-neutral-400 bg-clip-text pb-[0.14em] font-[family-name:var(--font-faculty)] text-[clamp(26px,2.8vw,40px)] leading-[1.18] font-normal tracking-[-0.02em] text-balance text-transparent">
            I design AI products, then ship the code that runs them.
          </p>
        </div>

        <div className="min-w-0">
          <div className="max-w-[62ch] space-y-5 text-[17px] leading-[1.65] text-neutral-300">
            <p>
              I&apos;m a product designer and design engineer with 6+ years across UI, UX and
              creative leadership. At EPAM Systems in Tokyo, I design and build AI-assisted services
              for Japanese banks, insurers and real-estate groups, from the first flow to the
              production front end.
            </p>
            <p>
              On my own, I designed and built GPTChart.ai and KeibaGo.ai. Across all of it, my focus
              is the same: AI that people trust because they can see its working.
            </p>
          </div>

          <dl className="mt-12 grid gap-x-10 gap-y-6 border-t border-white/10 pt-8 sm:grid-cols-2">
            {facts.map((fact) => (
              <div key={fact.label}>
                <dt className="font-mono text-[10px] tracking-[0.22em] text-neutral-500 uppercase">
                  {fact.label}
                </dt>
                <dd className="mt-2 text-[15px] text-neutral-200">{fact.value}</dd>
              </div>
            ))}
          </dl>

          <ul className="mt-12 flex flex-wrap gap-3">
            {links.map((link) => (
              <li key={link.label}>
                <a
                  href={link.href}
                  {...(link.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                  className="group inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] px-4 py-2 text-[14px] text-neutral-200 ring-1 ring-white/15 transition hover:bg-white/10 hover:text-white"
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
      </div>
    </section>
  );
}
