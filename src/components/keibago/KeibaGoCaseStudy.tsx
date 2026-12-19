import { ArrowDown, ArrowRight, ArrowUpRight } from "lucide-react";
import type { ReactNode } from "react";

import { CaseStudyNav } from "@/components/case-study/CaseStudyNav";
import {
  Block,
  Caption,
  Frame,
  Label,
  type Section,
  sectionNumber,
} from "@/components/case-study/parts";
import {
  analysis,
  bots,
  decisions,
  evolution,
  examples,
  overview,
  problem,
  type Stage,
  system,
  takeaways,
} from "@/content/keibago";

import { CellGrid, Chip, Radar, SpecialistHex } from "./charts";
import { BRACKET_COLORS } from "./replay/brackets";

const SECTIONS: Section[] = [problem, analysis, bots, decisions, system, evolution, takeaways];
const num = (s: Section) => sectionNumber(SECTIONS, s);

const FACULTY = "font-[family-name:var(--font-faculty)] font-normal";

/**
 * The written half of the case study: overview, then problem → analysis service → bot system →
 * decisions → design → evolution → takeaways. The two middle sections are the heart of it, and
 * each is drawn as a diagram before it is described.
 */
export function KeibaGoCaseStudy() {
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
          className={`mt-4 max-w-[24ch] ${FACULTY} text-[clamp(32px,4vw,56px)] leading-[1.05] tracking-[-0.035em] text-balance text-white`}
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
          <LiveLink link={overview.site} className="md:ml-auto" />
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
            <Facts items={problem.audience} />
          </Block>

          <Block s={analysis} n={num(analysis)} wide>
            <p className="-mt-4 mb-10 max-w-[60ch] text-base leading-relaxed text-neutral-400">
              {analysis.body}
            </p>
            <Pipeline />
            <Figures items={analysis.cost} note="Measured on one 14-runner race." />

            <SubHead>Two radars the analysis is read by</SubHead>
            <Radars />

            <SubHead>What the reader gets</SubHead>
            <ol className="grid gap-x-4 gap-y-8 md:grid-cols-2">
              {analysis.steps.map((step, i) => (
                <li key={step.src}>
                  <Frame
                    shot={step}
                    sizes="(min-width: 1240px) 580px, (min-width: 768px) 50vw, 100vw"
                    ratio="16/9"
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

          <Block s={bots} n={num(bots)} wide>
            <p className="-mt-4 max-w-[60ch] text-base leading-relaxed text-neutral-400">
              {bots.body}
            </p>
            <LiveLink link={overview.live} live className="mt-6 mb-10" />
            <Countdown />
            <SubHead>The track-bias filter</SubHead>
            <Bias />
            <Rules items={bots.rules} />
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
                  <h4
                    className={`mt-3 ${FACULTY} text-xl leading-snug tracking-tight text-balance text-white`}
                  >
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
            <SubHead>What the tests said</SubHead>
            <ul className="grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 md:grid-cols-3">
              {decisions.evidence.map((e) => (
                <li key={e.figure} className="flex flex-col bg-[#0D0C0B] p-6">
                  <p
                    className={`${FACULTY} text-[40px] leading-none tracking-[-0.03em] text-white`}
                  >
                    {e.figure}
                  </p>
                  <p className="mt-4 text-[15px] leading-relaxed text-neutral-300">{e.text}</p>
                  <p className="mt-auto pt-5 font-mono text-[10.5px] tracking-[0.12em] text-neutral-500 uppercase">
                    {e.source}
                  </p>
                </li>
              ))}
            </ul>
          </Block>

          <Block s={system} n={num(system)} wide>
            <div className="grid gap-4 md:grid-cols-2">
              {system.sheets.map((shot) => (
                <figure key={shot.src}>
                  <Frame
                    shot={shot}
                    sizes="(min-width: 1240px) 580px, (min-width: 768px) 50vw, 100vw"
                    ratio="16/9"
                    top
                  />
                  <Caption>{shot.caption}</Caption>
                </figure>
              ))}
            </div>
            <Rules items={system.rules} />
          </Block>

          <Block s={evolution} n={num(evolution)} wide>
            <ol className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4">
              {evolution.timeline.map((step, i) => (
                <li key={step.when} className="relative border-t border-white/15 pt-5">
                  {/* A tick on the line; the last one is filled, for where it is now. */}
                  <span
                    aria-hidden="true"
                    className={`absolute -top-[5px] left-0 size-[9px] rounded-full border border-white/50 ${
                      i === evolution.timeline.length - 1 ? "bg-white" : "bg-[#0A0908]"
                    }`}
                  />
                  <p className="font-mono text-[11px] tracking-[0.18em] text-neutral-500 uppercase">
                    {step.when}
                  </p>
                  <h4 className={`mt-3 ${FACULTY} text-xl leading-snug tracking-tight text-white`}>
                    {step.title}
                  </h4>
                  <p className="mt-2 text-[15px] leading-relaxed text-neutral-400">{step.text}</p>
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
        <p className="mx-auto mt-10 max-w-[1180px] font-mono text-[10.5px] tracking-[0.1em] text-neutral-600 uppercase">
          3D scene: course outline © OpenStreetMap contributors
        </p>
      </div>
    </section>
  );
}

/** A link out to keibago.ai: the product, or (with the green dot) the bots' live record. */
function LiveLink({
  link,
  live,
  className = "",
}: {
  link: { label: string; href: string };
  live?: boolean;
  className?: string;
}) {
  return (
    <a
      href={link.href}
      target="_blank"
      rel="noopener noreferrer"
      className={`group inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-[13px] text-white ring-1 ring-white/15 transition hover:bg-white/15 ${className}`}
    >
      {live && <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-400" />}
      {link.label}
      <ArrowUpRight
        aria-hidden="true"
        className="size-[14px] shrink-0 opacity-70 transition group-hover:opacity-100"
        strokeWidth={1.75}
      />
    </a>
  );
}

/* Small pieces --------------------------------------------------------------------------- */

function SubHead({ children }: { children: ReactNode }) {
  return (
    <p className="mt-12 mb-4 font-mono text-[11px] tracking-[0.22em] text-neutral-400 uppercase md:mt-16">
      {children}
    </p>
  );
}

function Facts({ items }: { items: readonly { k: string; v: string }[] }) {
  return (
    <dl className="mt-8 grid gap-6 sm:grid-cols-3">
      {items.map((a) => (
        <div key={a.k} className="border-l border-white/15 pl-4">
          <Label as="dt">{a.k}</Label>
          <dd className="mt-2 text-sm leading-relaxed text-neutral-200">{a.v}</dd>
        </div>
      ))}
    </dl>
  );
}

function Rules({ items }: { items: readonly { k: string; v: string }[] }) {
  return (
    <dl className="mt-10 grid gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-3">
      {items.map((r) => (
        <div key={r.k} className="bg-[#0D0C0B] p-4">
          <Label as="dt">{r.k}</Label>
          <dd className="mt-2 text-[13.5px] leading-snug text-neutral-300">{r.v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** A row of measured figures under a diagram. */
function Figures({ items, note }: { items: readonly { k: string; v: string }[]; note: string }) {
  return (
    <div className="mt-6 flex flex-wrap items-baseline gap-x-10 gap-y-4 border-t border-white/10 pt-6">
      {items.map((item) => (
        <p key={item.k} className="flex items-baseline gap-2.5">
          <span className="font-mono text-lg whitespace-nowrap text-white tabular-nums">
            {item.k}
          </span>
          <span className="text-[13.5px] text-neutral-400">{item.v}</span>
        </p>
      ))}
      <p className="font-mono text-[10.5px] tracking-[0.12em] text-neutral-500 uppercase md:ml-auto">
        {note}
      </p>
    </div>
  );
}

/* The analysis pipeline ------------------------------------------------------------------ */

function Node({ stage, children }: { stage: Stage; children?: ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#0D0C0B] p-5">
      <p className="font-mono text-[10px] tracking-[0.2em] text-neutral-500 uppercase">
        {stage.by}
      </p>
      <h4 className={`mt-3 ${FACULTY} text-xl leading-snug tracking-tight text-white`}>
        {stage.title}
      </h4>
      <p className="mt-2 text-[13.5px] leading-relaxed text-neutral-400">{stage.note}</p>
      {children}
    </div>
  );
}

/** The arrow between two stages: across on wide screens, down on narrow ones. */
function Flow() {
  return (
    <div aria-hidden="true" className="flex items-center justify-center text-neutral-600">
      <ArrowRight className="hidden size-4 lg:block" strokeWidth={1.5} />
      <ArrowDown className="size-4 lg:hidden" strokeWidth={1.5} />
    </div>
  );
}

function Pipeline() {
  const { prepare, story, specialists, tickets, page } = analysis.pipeline;
  return (
    <div
      role="group"
      aria-label="The analysis pipeline, from the race card to the page"
      className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_20px_minmax(0,1.25fr)_20px_minmax(0,1fr)_20px_minmax(0,1fr)] lg:items-center"
    >
      <Node stage={prepare} />
      <Flow />
      {/* The story and the specialists run side by side, and neither reads the other. */}
      <div className="relative grid gap-3">
        <Node stage={story} />
        <Node stage={specialists}>
          <ul className="mt-4 flex flex-wrap gap-1.5">
            {analysis.lenses.map((lens) => (
              <li
                key={lens.en}
                className="rounded-full border border-white/10 px-2.5 py-1 text-[12px] text-neutral-300"
              >
                {lens.en}
                <span className="ml-1.5 text-[10px] text-neutral-600">{lens.ja}</span>
              </li>
            ))}
          </ul>
        </Node>
        <p className="font-mono text-[10px] tracking-[0.16em] text-neutral-500 uppercase">
          Side by side. Neither reads the other.
        </p>
      </div>
      <Flow />
      <Node stage={tickets} />
      <Flow />
      <Node stage={page} />
    </div>
  );
}

/* One race, counted down ----------------------------------------------------------------- */

function Countdown() {
  return (
    <ol
      aria-label="One race, from pick-up to settlement"
      className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-4"
    >
      {bots.countdown.map((step, i) => (
        <li key={step.at} className="relative border-t border-white/15 pt-5">
          <span
            aria-hidden="true"
            className={`absolute -top-[5px] left-0 size-[9px] rounded-full border border-white/50 ${
              i === 2 ? "bg-white" : "bg-[#0A0908]"
            }`}
          />
          <p className="font-mono text-[15px] text-white tabular-nums">{step.at}</p>
          <h4 className={`mt-3 ${FACULTY} text-xl leading-snug tracking-tight text-white`}>
            {step.title}
          </h4>
          <p className="mt-2 text-[14.5px] leading-relaxed text-neutral-400">{step.note}</p>
        </li>
      ))}
    </ol>
  );
}

/* The track-bias filter --------------------------------------------------------------------- */

function Bias() {
  return (
    <div className="rounded-xl border border-white/10 p-6 md:p-8">
      <p className="max-w-[68ch] text-[15px] leading-relaxed text-neutral-300">{bots.bias.body}</p>

      <ol className="mt-8 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-4">
        {bots.bias.steps.map((step, i) => (
          <li key={step.title} className="border-t border-white/15 pt-4">
            <span className="font-mono text-[11px] text-neutral-500 tabular-nums">
              {String(i + 1).padStart(2, "0")}
            </span>
            <h4 className={`mt-2 ${FACULTY} text-lg leading-snug tracking-tight text-white`}>
              {step.title}
            </h4>
            <p className="mt-2 text-[14px] leading-relaxed text-neutral-400">{step.note}</p>
          </li>
        ))}
      </ol>

      <p className="mt-10 mb-4 font-mono text-[11px] tracking-[0.22em] text-neutral-400 uppercase">
        Five tracks, five profiles
      </p>
      <ul className="grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-3 lg:grid-cols-5">
        {examples.profiles.map((course) => (
          <li key={course.venue}>
            <CellGrid course={course} />
          </li>
        ))}
      </ul>
      <p className="mt-6 font-mono text-[10.5px] tracking-[0.12em] text-neutral-500 uppercase">
        Points above or below what the odds predict for a top-three finish · Green cells are on
      </p>
      <Figures items={bots.bias.facts} note="Walked forward, Jan 2025 to Nov 2026." />
    </div>
  );
}

/* The radars ------------------------------------------------------------------------------ */

function Figure({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <figure className="flex flex-col rounded-xl border border-white/10 bg-[#0D0C0B] p-6">
      <Label>{title}</Label>
      <div className="mt-4 flex-1">{children}</div>
      <figcaption className="mt-5 border-t border-white/[0.07] pt-4 text-[13.5px] leading-relaxed text-neutral-400">
        {note}
      </figcaption>
    </figure>
  );
}

function Radars() {
  const { axes, runners } = examples.profile;
  const [lead, rival] = runners;
  const { lenses, reads } = examples.specialists;
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
      <Figure
        title="A runner's eight ratings · Tokyo 7R"
        note="Built from each horse's past runs, graded S to D, and laid over a rival to show where it wins and where it loses."
      >
        <div className="mx-auto max-w-[340px]">
          <Radar
            label="Eight ratings for No. 12, with No. 4 overlaid for comparison"
            axes={axes.map((label, i) => ({ label, note: lead.grades[i] }))}
            size={250}
            pad={38}
            margin={46}
            series={[
              {
                values: rival.values.map((v) => v / 100),
                colour: BRACKET_COLORS[rival.bracket - 1],
                dashed: true,
              },
              { values: lead.values.map((v) => v / 100) },
            ]}
          />
        </div>
        <p className="mt-3 flex items-center justify-center gap-5 text-[12.5px] text-neutral-400">
          <span className="flex items-center gap-1.5">
            <Chip n={lead.n} bracket={lead.bracket} /> solid, graded
          </span>
          <span className="flex items-center gap-1.5">
            <Chip n={rival.n} bracket={rival.bracket} /> dashed
          </span>
        </p>
      </Figure>

      <Figure
        title="Six specialists, four horses · Mizusawa 4R"
        note="Each corner is one specialist's win chance against the average of the six, the dashed ring. A green corner rated the horse above the odds, a red one below. The figure under each is the pooled read."
      >
        <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2">
          {reads.map((read) => {
            const moved = (mark: "up" | "down") => lenses.filter((_, i) => read.marks[i] === mark);
            return (
              <li
                key={read.n}
                className="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] items-center gap-2"
              >
                <SpecialistHex read={read} lenses={lenses} size={160} pad={26} margin={36} />
                <div>
                  <p className="flex items-center gap-2">
                    <Chip n={read.n} bracket={read.bracket} />
                    <span className="font-mono text-lg text-white tabular-nums">
                      {read.pooled}%
                    </span>
                  </p>
                  {moved("up").length > 0 && (
                    <p className="mt-2 text-[12px] leading-snug text-emerald-300">
                      ▲ {moved("up").join(", ")}
                    </p>
                  )}
                  {moved("down").length > 0 && (
                    <p className="mt-1 text-[12px] leading-snug text-rose-300">
                      ▼ {moved("down").join(", ")}
                    </p>
                  )}
                  {moved("up").length + moved("down").length === 0 && (
                    <p className="mt-2 text-[12px] leading-snug text-neutral-500">
                      No lens moved it
                    </p>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </Figure>
    </div>
  );
}
