import {
  decisions,
  evolution,
  overview,
  problem,
  type Section,
  solution,
  system,
  takeaways,
} from "@/content/gptchart";

import { CaseStudyNav } from "./CaseStudyNav";
import { Block, Caption, Frame, Label, sectionNumber } from "./parts";

const SECTIONS: Section[] = [problem, solution, decisions, system, evolution, takeaways];
const num = (s: Section) => sectionNumber(SECTIONS, s);

/**
 * The written half of the case study: overview, then problem → solution → decisions → design →
 * evolution → takeaways.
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
      <header className="mx-auto max-w-[1180px] pt-16 pb-12 md:pt-32 md:pb-16">
        <Label>Case study</Label>
        <h2
          id="case-study-title"
          className="mt-4 max-w-[22ch] font-[family-name:var(--font-faculty)] text-[clamp(32px,4vw,56px)] leading-[1.05] font-normal tracking-[-0.035em] text-balance text-white"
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
        </div>

        <div className="mt-12">
          <Frame shot={overview.hero} sizes="(min-width: 1240px) 1180px, 100vw" />
        </div>
      </header>

      {/* Sections ----------------------------------------------------------------------- */}
      <div className="pb-20 md:pb-32">
        <CaseStudyNav items={SECTIONS.map((s) => ({ id: s.id, label: s.label }))} />

        <div className="mx-auto max-w-[1180px] divide-y divide-white/10">
          <Block s={problem} n={num(problem)}>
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

          <Block s={solution} n={num(solution)} wide>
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

          <Block s={decisions} n={num(decisions)} wide>
            <ol className="grid gap-4 md:grid-cols-3">
              {decisions.items.map((d, i) => (
                // Subgrid keeps title, "instead of" and reason aligned across the three cards.
                <li
                  key={d.title}
                  className="grid gap-0 rounded-xl border border-white/10 p-6 md:row-span-4 md:grid-rows-subgrid"
                >
                  <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <h4 className="mt-3 font-[family-name:var(--font-faculty)] text-xl leading-snug font-normal tracking-tight text-balance text-white">
                    {d.title}
                  </h4>
                  <p className="mt-2 text-[13px] text-neutral-400">
                    Instead of {d.instead.charAt(0).toLowerCase() + d.instead.slice(1)}
                  </p>
                  <p className="mt-5 border-t border-white/10 pt-5 text-[15px] leading-relaxed text-neutral-300">
                    {d.why}
                  </p>
                </li>
              ))}
            </ol>
            <p className="mt-10 mb-4 font-mono text-[11px] tracking-[0.22em] text-neutral-400 uppercase md:mt-14">
              Decision 03 · Before and after
            </p>
            <div className="grid gap-4 md:grid-cols-2">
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

          <Block s={system} n={num(system)} wide>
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
            <dl className="mt-10 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-3">
              {system.rules.map((r) => (
                <div key={r.k} className="bg-[#0D0C0B] p-4">
                  <Label as="dt">{r.k}</Label>
                  <dd className="mt-2 text-[13.5px] leading-snug text-neutral-300">{r.v}</dd>
                </div>
              ))}
            </dl>
          </Block>

          <Block s={evolution} n={num(evolution)} wide>
            <ol className="grid grid-cols-2 gap-4 lg:grid-cols-4">
              {evolution.film.map((f) => (
                <li key={f.src}>
                  <Frame shot={f} sizes="(min-width: 1024px) 280px, 50vw" ratio="16/10" top />
                  <Caption>{f.caption}</Caption>
                </li>
              ))}
            </ol>
          </Block>

          <Block s={takeaways} n={num(takeaways)}>
            <ol className="space-y-6">
              {takeaways.items.map((l, i) => (
                <li key={l.t} className="grid grid-cols-[28px_1fr] gap-3">
                  <span className="pt-1 font-mono text-[11px] text-neutral-500 tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <p className="text-lg font-medium tracking-tight text-white">{l.t}</p>
                    <p className="mt-1 text-[15px] leading-relaxed text-neutral-400">{l.b}</p>
                  </div>
                </li>
              ))}
            </ol>
          </Block>
        </div>
      </div>
    </section>
  );
}
