import type { ReactNode } from "react";

import { examples } from "@/content/keibago";

import { CellGrid, ChanceBars, Chip, Radar, SpecialistHex } from "./charts";
import { BRACKET_COLORS } from "./replay/brackets";

/*
 * The small panels beside the 3D race, one per step: the working behind each line of the story,
 * drawn rather than listed. Their numbers are real (see `examples` in the content file).
 */

function Panel({ kicker, children }: { kicker: string; children: ReactNode }) {
  return (
    <div className="rounded-xl border border-white/10 bg-[#0A0B0E]/92 p-5 shadow-[0_24px_80px_rgba(0,0,0,0.5)] backdrop-blur-md">
      <p className="font-mono text-[10.5px] tracking-[0.18em] text-neutral-400 uppercase">
        {kicker}
      </p>
      <div className="mt-4">{children}</div>
    </div>
  );
}

const Note = ({ children }: { children: ReactNode }) => (
  <p className="mt-3 border-t border-white/[0.07] pt-3 text-[13px] leading-snug text-neutral-400">
    {children}
  </p>
);

/* 01 — The card: a runner's eight ratings ------------------------------------------------- */

function CardPanel() {
  const { axes, runners } = examples.profile;
  const [lead, rival] = runners;
  return (
    <Panel kicker="Tokyo 7R · Two runners, rated from their past runs">
      <div className="mx-auto max-w-[330px]">
        <Radar
          label="Eight ratings for No. 12, with No. 4 overlaid for comparison"
          axes={axes.map((label, i) => ({ label, note: lead.grades[i] }))}
          size={230}
          pad={36}
          margin={44}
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
      <p className="mt-2 flex items-center justify-center gap-4 text-[12px] text-neutral-400">
        <span className="flex items-center gap-1.5">
          <Chip n={lead.n} bracket={lead.bracket} /> solid, graded
        </span>
        <span className="flex items-center gap-1.5">
          <Chip n={rival.n} bracket={rival.bracket} /> dashed
        </span>
      </p>
      <Note>
        Every runner gets this card, with pedigree, jockey, weather and the day&apos;s bias.
      </Note>
    </Panel>
  );
}

/* 02 — The story: where each horse sits, checkpoint by checkpoint --------------------------- */

function StoryPanel() {
  const { checkpoints, runners, field, headline } = examples.story;
  const W = 300;
  const H = 150;
  const x = (i: number) => 14 + (i * (W - 28)) / (checkpoints.length - 1);
  const y = (place: number) => 12 + ((place - 1) * (H - 24)) / (field - 1);
  return (
    <Panel kicker="Tokyo 7R · Position by checkpoint">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label="Five runners' positions from the start to the finish, as the story placed them"
      >
        {checkpoints.map((_, i) => (
          <line key={i} x1={x(i)} x2={x(i)} y1={6} y2={H - 6} stroke="rgba(255,255,255,0.07)" />
        ))}
        {runners.map((runner) => {
          const colour = BRACKET_COLORS[runner.bracket - 1];
          const lead = runner.n === 12;
          return (
            <g key={runner.n}>
              <polyline
                points={runner.places.map((place, i) => `${x(i)},${y(place)}`).join(" ")}
                fill="none"
                stroke={colour}
                strokeWidth={lead ? 2.25 : 1.25}
                strokeOpacity={lead ? 1 : 0.6}
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              <circle cx={x(5)} cy={y(runner.places[5])} r={lead ? 3.5 : 2.5} fill={colour} />
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex justify-between font-mono text-[10px] tracking-[0.04em] text-neutral-500 uppercase">
        {checkpoints.map((c) => (
          <span key={c}>{c}</span>
        ))}
      </div>
      <div className="mt-4 flex items-center gap-1.5">
        {runners.map((runner) => (
          <Chip key={runner.n} n={runner.n} bracket={runner.bracket} />
        ))}
        <span className="ml-auto text-[12px] text-neutral-500">5 of {field} runners</span>
      </div>
      <Note>
        <span className="text-neutral-300">“{headline}”</span> The story&apos;s headline,
        translated.
      </Note>
    </Panel>
  );
}

/* 03 — Six specialists: one hexagon a horse ------------------------------------------------- */

function SpecialistsPanel() {
  const { lenses, reads } = examples.specialists;
  return (
    <Panel kicker="Mizusawa 4R · Six lenses on two horses">
      <ul className="space-y-1">
        {reads.slice(0, 2).map((read) => {
          const moved = (mark: "up" | "down") => lenses.filter((_, i) => read.marks[i] === mark);
          return (
            <li
              key={read.n}
              className="grid grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] items-center gap-2"
            >
              <SpecialistHex read={read} lenses={lenses} size={160} pad={26} margin={36} />
              <div>
                <p className="flex items-center gap-2">
                  <Chip n={read.n} bracket={read.bracket} />
                  <span className="font-mono text-xl text-white tabular-nums">{read.pooled}%</span>
                </p>
                <p className="mt-1 text-[11px] text-neutral-500">pooled win chance</p>
                {moved("up").length > 0 && (
                  <p className="mt-3 text-[12px] leading-snug text-emerald-300">
                    ▲ {moved("up").join(", ")}
                  </p>
                )}
                {moved("down").length > 0 && (
                  <p className="mt-1.5 text-[12px] leading-snug text-rose-300">
                    ▼ {moved("down").join(", ")}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <Note>
        The dashed ring is the six&apos;s average. ▲ rated the horse above the odds, ▼ below, each
        with a reason.
      </Note>
    </Panel>
  );
}

/* 04 — The ticket call: chance against break-even ------------------------------------------- */

function TicketPanel() {
  return (
    <Panel kicker="Tokyo 7R · The main tickets">
      <ChanceBars tickets={examples.tickets} />
      <p className="mt-4 flex items-center gap-1.5 border-t border-white/[0.07] pt-4 text-[12px] text-neutral-500">
        Finish
        {examples.finish.map((horse, i) => (
          <span key={horse.n} className="flex items-center gap-1.5">
            {i > 0 && <span className="text-neutral-700">→</span>}
            <Chip {...horse} />
          </span>
        ))}
      </p>
      <Note>The tick is where the odds break even. A ticket is worth it to the right of it.</Note>
    </Panel>
  );
}

/* 05 — The track bias: one course, four cells --------------------------------------------- */

function BiasPanel() {
  return (
    <Panel kicker="One course, four cells">
      <div className="mx-auto max-w-[260px]">
        <CellGrid course={examples.profiles[0]} />
      </div>
      <dl className="mt-4 space-y-2 border-t border-white/[0.07] pt-4 text-[12px] leading-snug">
        <div className="grid grid-cols-[76px_1fr] gap-2">
          <dt className="text-neutral-200">Front, back</dt>
          <dd className="text-neutral-500">Whether it races on the lead or comes from behind</dd>
        </div>
        <div className="grid grid-cols-[76px_1fr] gap-2">
          <dt className="text-neutral-200">In, out</dt>
          <dd className="text-neutral-500">Which half of the draw it starts from</dd>
        </div>
      </dl>
      <Note>
        Each figure is how far the cell&apos;s top-three rate sits above or below what the odds
        predict.
      </Note>
    </Panel>
  );
}

/* 06 — The venue profile: four cells a course ------------------------------------------------ */

function ProfilePanel() {
  const [first, second] = [examples.profiles[0], examples.profiles[3]];
  return (
    <Panel kicker="Two tracks, two different biases">
      <div className="grid grid-cols-2 gap-4">
        <CellGrid course={first} />
        <CellGrid course={second} />
      </div>
      <Note>
        Sonoda rewards the outside draw, Kawasaki the inside rail. The bots buy only in the green
        cells.
      </Note>
    </Panel>
  );
}

export const PANELS: Record<string, () => ReactNode> = {
  card: CardPanel,
  story: StoryPanel,
  specialists: SpecialistsPanel,
  tickets: TicketPanel,
  bias: BiasPanel,
  profile: ProfilePanel,
};
