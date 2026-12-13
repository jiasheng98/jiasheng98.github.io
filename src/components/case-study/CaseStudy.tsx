import { ArrowDown, ArrowRight, ArrowUpRight, Check } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";

import {
  architecture,
  decisions,
  evolution,
  insights,
  overview,
  problem,
  results,
  type Section,
  type Shot,
  solution,
  system,
} from "@/content/gptchart";

import { CaseStudyNav } from "./CaseStudyNav";

const SECTIONS: Section[] = [
  problem,
  solution,
  insights,
  decisions,
  system,
  architecture,
  evolution,
  results,
];
const num = (s: Section) => String(SECTIONS.indexOf(s) + 1).padStart(2, "0");

/**
 * The written half of the case study: overview, then problem → solution → why → how → results.
 * Every section leads with one bold line, and shows rather than tells wherever it can.
 */
export function CaseStudy() {
  return (
    <section
      id="case-study"
      aria-labelledby="case-study-title"
      className="relative scroll-mt-16 border-t border-white/10 bg-[#0A0908] px-6 md:px-12"
    >
      {/* Overview ----------------------------------------------------------------------- */}
      <header className="mx-auto max-w-[1180px] pt-24 pb-16 md:pt-32">
        <Label>Case study</Label>
        <h2
          id="case-study-title"
          className="mt-4 max-w-[22ch] text-[clamp(32px,4vw,56px)] leading-[1.05] font-semibold tracking-[-0.035em] text-balance text-white"
        >
          {overview.title}
        </h2>
        <p className="mt-6 max-w-[60ch] text-[17px] leading-relaxed text-neutral-400">
          {overview.summary}
        </p>

        <div className="mt-10 flex flex-wrap items-end gap-x-12 gap-y-6 border-t border-white/10 pt-6">
          <dl className="flex flex-wrap gap-x-12 gap-y-5">
            {overview.meta.map((m) => (
              <div key={m.k}>
                <Label as="dt">{m.k}</Label>
                <dd className="mt-1.5 text-sm text-neutral-200">{m.v}</dd>
              </div>
            ))}
          </dl>
          <ExternalLink href="https://gptchart.ai" strong className="sm:ml-auto">
            Visit gptchart.ai
          </ExternalLink>
        </div>

        <div className="mt-12">
          <Frame shot={overview.hero} sizes="(min-width: 1240px) 1180px, 100vw" />
        </div>
      </header>

      {/* Sections ----------------------------------------------------------------------- */}
      <div className="pb-32">
        <CaseStudyNav items={SECTIONS.map((s) => ({ id: s.id, label: s.label }))} />

        <div className="mx-auto max-w-[1180px] divide-y divide-white/10">
          <Block s={problem}>
            <p className="max-w-[60ch] text-base leading-relaxed text-neutral-400">
              {problem.body}
            </p>
            <dl className="mt-8 grid gap-6 sm:grid-cols-3">
              {problem.audience.map((a) => (
                <div key={a.k} className="border-l border-white/15 pl-4">
                  <Label as="dt">{a.k}</Label>
                  <dd className="mt-2 text-sm leading-relaxed text-neutral-200">{a.v}</dd>
                </div>
              ))}
            </dl>
          </Block>

          <Block s={solution} wide>
            <ol className="grid gap-x-4 gap-y-8 md:grid-cols-2">
              {solution.steps.map((step, i) => (
                <li key={step.src}>
                  <Frame
                    shot={step}
                    sizes="(min-width: 1240px) 580px, (min-width: 768px) 50vw, 100vw"
                    ratio="16/9"
                    contain
                  />
                  <p className="mt-3 flex items-baseline gap-3">
                    <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                      {String(i + 1).padStart(2, "0")}
                    </span>
                    <span className="text-[15px] font-medium text-white">{step.caption}</span>
                  </p>
                </li>
              ))}
            </ol>
          </Block>

          <Block s={insights}>
            <ul className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2">
              {insights.items.map((e) => (
                <li key={e.v} className="bg-[#0D0C0B] p-6">
                  <p className="text-[clamp(34px,3.6vw,46px)] leading-none font-semibold tracking-tight text-white tabular-nums">
                    {e.v}
                  </p>
                  <p className="mt-3 text-[15px] text-neutral-300">{e.t}</p>
                  <p className="mt-1 text-[13px] text-neutral-500">→ {e.b}</p>
                </li>
              ))}
            </ul>
          </Block>

          <Block s={decisions} wide>
            <ol className="grid gap-4 md:grid-cols-3">
              {decisions.items.map((d, i) => (
                <li key={d.title} className="flex flex-col rounded-xl border border-white/10 p-5">
                  <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h4 className="mt-2 text-lg leading-snug font-semibold tracking-tight text-white">
                    {d.title}
                  </h4>
                  <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="Options considered">
                    {d.considered.map((o) => (
                      <li
                        key={o.name}
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[12px] ${
                          o.chosen
                            ? "border-white/50 bg-white/10 text-white"
                            : "border-white/10 text-neutral-500 line-through decoration-white/20"
                        }`}
                      >
                        {o.chosen && (
                          <Check aria-hidden="true" className="size-3.5" strokeWidth={2.25} />
                        )}
                        {o.name}
                        <span className="sr-only">{o.chosen ? "(chosen)" : "(rejected)"}</span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-4 text-sm leading-relaxed text-neutral-400">{d.why}</p>
                </li>
              ))}
            </ol>
            <div className="mt-10 grid gap-4 md:grid-cols-2">
              {decisions.beforeAfter.map((shot) => (
                <figure key={shot.src}>
                  <Frame
                    shot={shot}
                    sizes="(min-width: 1240px) 580px, (min-width: 768px) 50vw, 100vw"
                    ratio="16/10"
                    top
                  />
                  <Caption>{shot.caption}</Caption>
                </figure>
              ))}
            </div>
          </Block>

          <Block s={system} wide>
            <div className="grid gap-4 md:grid-cols-2">
              {system.sheets.map((shot) => (
                <figure key={shot.src}>
                  <Frame
                    shot={shot}
                    sizes="(min-width: 1240px) 580px, (min-width: 768px) 50vw, 100vw"
                  />
                  <Caption>{shot.caption}</Caption>
                </figure>
              ))}
            </div>
            <dl className="mt-10 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-5">
              {system.rules.map((r) => (
                <div key={r.k} className="bg-[#0D0C0B] p-4">
                  <Label as="dt">{r.k}</Label>
                  <dd className="mt-2 text-[13.5px] leading-snug text-neutral-300">{r.v}</dd>
                </div>
              ))}
            </dl>
          </Block>

          <Block s={architecture}>
            <div className="space-y-3">
              {architecture.lanes.map((lane) => (
                <div
                  key={lane.k}
                  className="grid items-center gap-3 rounded-xl border border-white/10 p-4 md:grid-cols-[72px_1fr]"
                >
                  <Label>{lane.k}</Label>
                  <ol className="flex flex-col items-stretch gap-1.5 md:flex-row md:items-center">
                    {lane.steps.map((step, i) => (
                      <li
                        key={step}
                        className="flex flex-col items-center gap-1.5 md:flex-1 md:flex-row"
                      >
                        <span className="w-full rounded-md border border-white/15 bg-white/[0.03] px-2.5 py-2 text-center font-mono text-[11px] leading-snug text-neutral-200">
                          {step}
                        </span>
                        {i < lane.steps.length - 1 && (
                          <>
                            <ArrowRight
                              aria-hidden="true"
                              className="hidden size-3.5 shrink-0 text-neutral-600 md:block"
                            />
                            <ArrowDown
                              aria-hidden="true"
                              className="size-3.5 shrink-0 text-neutral-600 md:hidden"
                            />
                          </>
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              ))}
            </div>
            <div className="mt-6 grid gap-3 md:grid-cols-2">
              {architecture.problems.map((p) => (
                <article key={p.t} className="rounded-xl border border-white/10 p-5">
                  <Label>Problem solved</Label>
                  <p className="mt-2 font-medium text-white">{p.t}</p>
                  <p className="mt-2 text-sm leading-relaxed text-neutral-400">{p.fix}</p>
                </article>
              ))}
            </div>
          </Block>

          <Block s={evolution} wide>
            <ol className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {evolution.film.map((f) => (
                <li key={f.src}>
                  <Frame shot={f} sizes="(min-width: 1024px) 280px, 50vw" ratio="16/10" top />
                  <Caption>{f.caption}</Caption>
                </li>
              ))}
            </ol>
          </Block>

          <Block s={results}>
            <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10">
              {results.metrics.map((m) => (
                <div key={m.k} className="flex flex-col-reverse bg-[#0D0C0B] p-5 md:p-6">
                  <dt className="mt-2 text-[13px] leading-snug text-neutral-500">{m.k}</dt>
                  <dd className="text-[clamp(34px,3.8vw,48px)] leading-none font-semibold tracking-tight text-white tabular-nums">
                    {m.v}
                  </dd>
                </div>
              ))}
            </dl>
            <ol className="mt-10 space-y-5">
              {results.learnings.map((l) => (
                <li key={l.t}>
                  <p className="font-medium text-white">{l.t}</p>
                  <p className="mt-1 text-[15px] leading-relaxed text-neutral-400">{l.b}</p>
                </li>
              ))}
            </ol>
          </Block>
        </div>
      </div>
    </section>
  );
}

/* Building blocks ------------------------------------------------------------------------- */

/**
 * One section. Default: the takeaway in a sticky left column beside the content. `wide`: the
 * takeaway above, so pictures can use the full width.
 */
function Block({ s, wide, children }: { s: Section; wide?: boolean; children: ReactNode }) {
  const head = (
    <>
      <p className="flex items-center gap-3">
        <span className="font-mono text-[11px] text-neutral-500 tabular-nums">{num(s)}</span>
        <span
          id={`${s.id}-title`}
          className="font-mono text-[11px] tracking-[0.22em] text-neutral-400 uppercase"
        >
          {s.title}
        </span>
      </p>
      <p
        className={`mt-4 leading-[1.22] font-semibold tracking-[-0.02em] text-balance text-white ${
          wide ? "max-w-[30ch] text-[clamp(24px,2.6vw,34px)]" : "text-[clamp(22px,2.2vw,28px)]"
        }`}
      >
        {s.takeaway}
      </p>
    </>
  );
  return (
    <section
      id={s.id}
      aria-labelledby={`${s.id}-title`}
      className={`scroll-mt-36 py-20 lg:py-24 ${
        wide ? "" : "grid gap-8 lg:grid-cols-[minmax(0,4fr)_minmax(0,7fr)] lg:gap-16"
      }`}
    >
      {wide ? (
        <div className="mb-10">{head}</div>
      ) : (
        <div className="lg:sticky lg:top-40 lg:self-start">{head}</div>
      )}
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** A screenshot in a hairline frame. */
function Frame({
  shot,
  sizes,
  ratio,
  top,
  contain,
}: {
  shot: Shot;
  sizes: string;
  /** Force an aspect ratio; default keeps the image's own. */
  ratio?: string;
  /** When cropping, keep the top rather than the centre. */
  top?: boolean;
  /** Show the whole image, letterboxed, instead of cropping it. */
  contain?: boolean;
}) {
  return (
    <div
      className="relative overflow-hidden rounded-lg border border-white/10 bg-[#111113]"
      style={{ aspectRatio: ratio ?? `${shot.w}/${shot.h}` }}
    >
      <Image
        src={shot.src}
        alt={shot.alt}
        fill
        sizes={sizes}
        className={contain ? "object-contain" : `object-cover ${top ? "object-top" : ""}`}
      />
    </div>
  );
}

function Caption({ children }: { children: ReactNode }) {
  return (
    <figcaption className="mt-2.5 font-mono text-[10.5px] tracking-[0.12em] text-neutral-500 uppercase">
      {children}
    </figcaption>
  );
}

function Label({
  children,
  as: Tag = "p",
  className = "",
}: {
  children: ReactNode;
  as?: "p" | "dt";
  className?: string;
}) {
  return (
    <Tag
      className={`font-mono text-[10px] tracking-[0.22em] text-neutral-500 uppercase ${className}`}
    >
      {children}
    </Tag>
  );
}

function ExternalLink({
  href,
  strong,
  className = "",
  children,
}: {
  href: string;
  strong?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={`group inline-flex shrink-0 items-center gap-2 transition ${
        strong
          ? "rounded-full bg-white px-5 py-2.5 text-sm font-medium text-black hover:bg-neutral-200"
          : "text-neutral-300 underline decoration-white/25 underline-offset-4 hover:text-white"
      } ${className}`}
    >
      {children}
      <ArrowUpRight
        aria-hidden="true"
        className="size-[14px] shrink-0 opacity-70 transition group-hover:opacity-100"
        strokeWidth={1.75}
      />
    </a>
  );
}
