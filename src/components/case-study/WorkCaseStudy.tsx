import type { WorkStudy } from "@/content/work";

import { CaseStudyNav } from "./CaseStudyNav";
import { Block, Caption, Frame, Label, type Section, sectionNumber } from "./parts";

/**
 * A client or employer case study (Steelcase, TTRacing, the EPAM continuity planner): overview, then brief → work → mobile
 * (or a second set of desktop screens) → role, in the same blocks and type as the product case studies, without a 3D scene above it.
 */
export function WorkCaseStudy({ study }: { study: WorkStudy }) {
  const { brief, work, mobile, role } = study;
  const sections: Section[] = [brief, work, mobile, role];
  const num = (s: Section) => sectionNumber(sections, s);

  return (
    <section
      id="case-study"
      aria-labelledby="case-study-title"
      className="relative scroll-mt-16 bg-[#0A0908] px-6 md:px-12"
    >
      {/* Overview ----------------------------------------------------------------------- */}
      <header className="mx-auto max-w-[1180px] pt-32 pb-12 md:pt-40 md:pb-16">
        <Label>{study.kicker}</Label>
        <h1
          id="case-study-title"
          className="mt-4 max-w-[22ch] bg-linear-to-b from-white to-neutral-400 bg-clip-text pb-[0.14em] font-[family-name:var(--font-faculty)] text-[clamp(36px,4.6vw,64px)] leading-[1.05] font-normal tracking-[-0.035em] text-balance text-transparent"
        >
          {study.title}
        </h1>
        <p className="mt-6 max-w-[60ch] text-[17px] leading-relaxed text-neutral-400">
          {study.summary}
        </p>

        <dl className="mt-10 flex flex-wrap gap-x-12 gap-y-5 border-t border-white/10 pt-6">
          {study.meta.map((m) => (
            <div key={m.k}>
              <Label as="dt">{m.k}</Label>
              <dd className="mt-1.5 text-sm text-neutral-200">{m.v}</dd>
            </div>
          ))}
        </dl>

        <div className="mt-12">
          <Frame shot={study.hero} sizes="(min-width: 1240px) 1180px, 100vw" />
        </div>
      </header>

      {/* Sections ----------------------------------------------------------------------- */}
      <div className="pb-20 md:pb-32">
        <CaseStudyNav items={sections.map((s) => ({ id: s.id, label: s.label }))} />

        <div className="mx-auto max-w-[1180px] divide-y divide-white/10">
          <Block s={brief} n={num(brief)}>
            <p className="max-w-[60ch] text-base leading-relaxed text-neutral-400">{brief.body}</p>
            <dl className="mt-8 grid gap-6 sm:grid-cols-3">
              {brief.facts.map((f) => (
                <div key={f.k} className="border-l border-white/15 pl-4">
                  <Label as="dt">{f.k}</Label>
                  <dd className="mt-2 text-sm leading-relaxed text-neutral-200">{f.v}</dd>
                </div>
              ))}
            </dl>
          </Block>

          <Block s={work} n={num(work)} wide>
            <div className="grid gap-10">
              {work.shots.map((shot) => (
                <figure key={shot.src}>
                  <Frame shot={shot} sizes="(min-width: 1240px) 1180px, 100vw" />
                  <Caption>{shot.caption}</Caption>
                </figure>
              ))}
            </div>
          </Block>

          {mobile.desktop ? (
            <Block s={mobile} n={num(mobile)} wide>
              <p className="max-w-[60ch] text-base leading-relaxed text-neutral-400">
                {mobile.body}
              </p>
              <div className="mt-8 grid gap-4 md:grid-cols-2">
                {mobile.shots.map((shot) => (
                  <figure key={shot.src}>
                    <Frame
                      shot={shot}
                      sizes="(min-width: 1240px) 580px, (min-width: 768px) 50vw, 100vw"
                    />
                    <Caption>{shot.caption}</Caption>
                  </figure>
                ))}
              </div>
            </Block>
          ) : (
            <Block s={mobile} n={num(mobile)}>
              <p className="max-w-[60ch] text-base leading-relaxed text-neutral-400">
                {mobile.body}
              </p>
              <div className="mt-8 grid grid-cols-2 gap-4">
                {mobile.shots.map((shot) => (
                  <figure key={shot.src}>
                    <Frame
                      shot={shot}
                      sizes="(min-width: 1024px) 330px, 50vw"
                      ratio="9/16"
                      contain
                    />
                    <Caption>{shot.caption}</Caption>
                  </figure>
                ))}
              </div>
            </Block>
          )}

          <Block s={role} n={num(role)}>
            <ol className="space-y-6">
              {role.items.map((item, i) => (
                <li key={item.t} className="grid grid-cols-[28px_1fr] gap-3">
                  <span className="pt-1 font-mono text-[11px] text-neutral-500 tabular-nums">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <div>
                    <p className="text-lg font-medium tracking-tight text-white">{item.t}</p>
                    <p className="mt-1 text-[15px] leading-relaxed text-neutral-400">{item.b}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="mt-10 border-t border-white/10 pt-6">
              <Label>Tools</Label>
              <p className="mt-2 text-sm text-neutral-300">{role.tools}</p>
            </div>
          </Block>
        </div>
      </div>
    </section>
  );
}
