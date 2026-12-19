"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { type ReactNode, useEffect, useState } from "react";

import { examples } from "@/content/keibago";

import { Chip, Radar } from "./charts";

/*
 * The panels beside the 3D race, one per step. Each draws what its step says, in the product's
 * own terms: a runner's card, the formation board the story is written as, the six handicappers'
 * reads as a matrix, a priced ticket, the 展開 cells and the venue profiles. The numbers are real
 * (see `examples` in the content file); the panels carry no race or meeting names, since the point
 * is how the system works, not which race it was.
 */

const bracketOf = (n: number) => examples.formation.runners.find((r) => r.n === n)?.bracket ?? 1;

/** Small print: never below 11 px, and bright enough to read over the scene. */
const LABEL = "font-mono text-[11px] tracking-[0.1em] text-neutral-400 uppercase";

/**
 * The frame every panel shares, read top to bottom: what the step does in a
 * title and one sentence, then the diagram.
 */
function Panel({ title, lead, children }: { title: string; lead: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-white/10 bg-[#0A0B0E]/94 shadow-[0_24px_80px_rgba(0,0,0,0.5)] backdrop-blur-md">
      <div className="border-b border-white/[0.08] px-6 pt-5 pb-4">
        <h3 className="font-[family-name:var(--font-faculty)] text-[21px] leading-tight font-normal tracking-tight text-white">
          {title}
        </h3>
        <p className="mt-1.5 text-[13.5px] leading-snug text-neutral-300">{lead}</p>
      </div>
      <div className="p-6">{children}</div>
    </div>
  );
}

/* 01 — The card: what is gathered for one runner, and where the gathering stops ------------- */

function CardPanel() {
  const { axes, runners } = examples.profile;
  const [runner] = runners;
  const { rows, n } = examples.card;
  return (
    <Panel
      title="One card per runner"
      lead="Eight ratings and the facts behind them, built from the horse's own past runs."
    >
      <div className="mx-auto max-w-[300px]">
        <Radar
          label={`Eight ratings for No. ${n}`}
          axes={axes.map((axis, i) => ({ label: axis, note: runner.grades[i] }))}
          size={160}
          pad={24}
          margin={50}
          series={[{ values: runner.values.map((v) => v / 100) }]}
        />
      </div>
      <dl className="mt-3 divide-y divide-white/[0.07] border-y border-white/[0.07]">
        {rows.map((row) => (
          <div key={row.k} className="grid grid-cols-[84px_1fr] items-baseline gap-3 py-[7px]">
            <dt className={LABEL}>{row.k}</dt>
            <dd className="text-[13px] leading-snug text-neutral-100">{row.v}</dd>
          </div>
        ))}
      </dl>

      {/* Where the data stops: everything before the off is read, nothing after it. */}
      <div className="mt-4">
        <div className="relative h-4">
          <div className="absolute inset-y-0 left-0 w-[72%] rounded-l-md bg-linear-to-r from-emerald-400/10 to-emerald-400/45" />
          <div
            className="absolute inset-y-0 right-0 w-[28%] rounded-r-md border border-dashed border-white/20"
            style={{
              backgroundImage:
                "repeating-linear-gradient(135deg, rgba(255,255,255,0.09) 0 1px, transparent 1px 6px)",
            }}
          />
          <div className="absolute inset-y-[-4px] left-[72%] w-px bg-white" />
        </div>
        <div className="mt-2 grid grid-cols-[72%_28%] text-[12px] text-neutral-300">
          <span>Read: everything before the off</span>
          <span className="pl-2 text-neutral-500">Shut: after</span>
        </div>
      </div>
    </Panel>
  );
}

/* 02 — The story: the formation board, stepping through the checkpoints -------------------- */

function StoryPanel() {
  const { checkpoints, runners, field, commentary } = examples.formation;
  const reduceMotion = useReducedMotion();
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (reduceMotion) return;
    const id = window.setInterval(() => setAt((i) => (i + 1) % checkpoints.length), 2200);
    return () => window.clearInterval(id);
  }, [reduceMotion, checkpoints.length]);

  return (
    <Panel
      title="The race is written first"
      lead="Every horse gets a place, a lane and a ride at six checkpoints. The 3D replay is drawn from this."
    >
      {/* Which checkpoint the board is at. */}
      <div className="flex items-baseline justify-between">
        <p className="text-[15px] text-white">{checkpoints[at]}</p>
        <p className={`${LABEL} tabular-nums`}>
          Checkpoint {at + 1} / {checkpoints.length}
        </p>
      </div>
      <ol className="mt-2 grid grid-cols-6 gap-1" aria-hidden="true">
        {checkpoints.map((name, i) => (
          <li
            key={name}
            className={`h-[3px] rounded-full transition-colors ${
              i === at ? "bg-emerald-300" : i < at ? "bg-white/60" : "bg-white/12"
            }`}
          />
        ))}
      </ol>

      {/* The board: leaders to the right, the rail at the top. */}
      <div className="relative mt-3 h-[150px] rounded-md border border-white/10 bg-white/[0.025]">
        {[0, 1, 2, 3].map((line) => (
          <div
            key={line}
            aria-hidden="true"
            className="absolute inset-x-0 h-px bg-white/[0.06]"
            style={{ top: `${20 + line * 20}%` }}
          />
        ))}
        <span className="absolute top-1.5 left-2.5 text-[11px] text-neutral-400">Rail</span>
        <span className="absolute right-2.5 bottom-1.5 text-[11px] text-neutral-400">Leader →</span>
        {runners.map((runner) => {
          // Out of the stalls they are in gate order; then the story's own lanes, early and late.
          const lane = at === 0 ? (runner.n - 1) * 0.5 : runner.lane[at >= 4 ? 1 : 0];
          return (
            <motion.div
              key={runner.n}
              className="absolute -mt-[11px] -ml-[11px]"
              initial={false}
              animate={{
                left: `${92 - ((runner.places[at] - 1) / (field - 1)) * 84}%`,
                top: `${18 + (Math.min(lane, 7) / 7) * 62}%`,
              }}
              transition={{ type: "spring", stiffness: 70, damping: 16 }}
            >
              <Chip n={runner.n} bracket={runner.bracket} />
            </motion.div>
          );
        })}
      </div>

      {/* The call for this checkpoint. */}
      <div className="mt-4 h-[42px] border-l-2 border-emerald-300/70 pl-3">
        <AnimatePresence mode="wait">
          <motion.p
            key={at}
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="text-[14px] leading-snug text-neutral-100"
          >
            “{commentary[at]}”
          </motion.p>
        </AnimatePresence>
      </div>
    </Panel>
  );
}

/* 03 — Six specialists: six reads of one horse, pooled; then the same for the field --------- */

function SpecialistsPanel() {
  const { reads, lenses } = examples.specialists;
  // The horse the specialists argued about most.
  const read = reads[1];
  const scale = Math.max(...read.pct, read.pooled) * 1.12;
  return (
    <Panel
      title="Six reads, one number"
      lead="Six specialists each give a horse its win chance. The six are pooled into one."
    >
      <div className="flex items-center gap-2">
        <Chip n={read.n} bracket={read.bracket} />
        <span className="text-[13px] text-neutral-300">One horse, through six lenses</span>
      </div>

      <ul className="relative mt-3 space-y-[7px]">
        {lenses.map((lens, i) => {
          const mark = read.marks[i];
          return (
            <li key={lens} className="grid grid-cols-[86px_1fr_52px] items-center gap-3">
              <span className="text-[13px] text-neutral-100">{lens}</span>
              <span className="relative h-[7px] rounded-full bg-white/[0.08]">
                <span
                  className={`absolute inset-y-0 left-0 rounded-full ${
                    mark === "up" ? "bg-emerald-300" : "bg-neutral-300"
                  }`}
                  style={{ width: `${(read.pct[i] / scale) * 100}%` }}
                />
                {/* Where the pool lands. */}
                <span
                  aria-hidden="true"
                  className="absolute -inset-y-[5px] w-px bg-white/70"
                  style={{ left: `${(read.pooled / scale) * 100}%` }}
                />
              </span>
              <span className="text-right font-mono text-[12.5px] text-white tabular-nums">
                {read.pct[i].toFixed(1)}%
              </span>
            </li>
          );
        })}
      </ul>

      <div className="mt-4 flex items-end justify-between border-t border-white/10 pt-3">
        <div>
          <p className={LABEL}>Pooled</p>
          <p className="mt-0.5 text-[12.5px] text-neutral-400">The white line above</p>
        </div>
        <p className="font-mono text-[26px] leading-none text-white tabular-nums">
          {read.pooled.toFixed(1)}%
        </p>
      </div>
      <p className="mt-3 flex items-start gap-2 text-[12.5px] leading-snug text-neutral-300">
        <span className="mt-[5px] h-[7px] w-5 shrink-0 rounded-full bg-emerald-300" />
        Rated above the odds. A lens is scored only where it disagrees.
      </p>

      {/* The same for every runner. */}
      <div className="mt-4 border-t border-white/10 pt-3">
        <p className={LABEL}>Then every runner gets one</p>
        <ul className="mt-2 grid grid-cols-4 gap-2">
          {reads.map((each) => (
            <li
              key={each.n}
              className={`flex items-center gap-1.5 rounded-md border px-2 py-1.5 ${
                each.n === read.n ? "border-white/40" : "border-white/10"
              }`}
            >
              <Chip n={each.n} bracket={each.bracket} />
              <span className="font-mono text-[12.5px] text-white tabular-nums">
                {each.pooled.toFixed(1)}
              </span>
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

/* 04 — The ticket call: when it is priced, and what a priced ticket is ---------------------- */

/** The run-in to the off. Evenly spaced here: it is the order that matters, not the scale. */
const CLOCK = [
  { at: "T−9", note: "Picked up" },
  { at: "T−4", note: "Odds read", now: true },
  { at: "T−2", note: "Betting shuts" },
  { at: "Off", note: "Race runs" },
];

function TicketPanel() {
  const max = 0.5;
  return (
    <Panel
      title="Priced four minutes out"
      lead="A ticket is worth buying when its chance beats the chance its odds imply."
    >
      {/* The countdown: the tickets are priced on the read four minutes out. */}
      <ol className="relative grid grid-cols-4">
        <div aria-hidden="true" className="absolute inset-x-1 top-[5px] h-px bg-white/20" />
        {CLOCK.map((mark, i) => (
          <li
            key={mark.at}
            className={`relative ${i === 0 ? "text-left" : i === CLOCK.length - 1 ? "text-right" : "text-center"}`}
          >
            <span
              className={`inline-block size-[11px] rounded-full border ${
                mark.now ? "border-emerald-300 bg-emerald-300" : "border-white/50 bg-[#0A0B0E]"
              }`}
            />
            <p
              className={`mt-1 font-mono text-[13px] tabular-nums ${
                mark.now ? "text-emerald-300" : "text-white"
              }`}
            >
              {mark.at}
            </p>
            <p
              className={`text-[11.5px] whitespace-nowrap ${
                mark.now ? "text-emerald-200/80" : "text-neutral-400"
              }`}
            >
              {mark.note}
            </p>
          </li>
        ))}
      </ol>

      <ul className="mt-5 space-y-2.5">
        {examples.tickets.map((ticket) => {
          const even = 1 / ticket.odds;
          return (
            <li
              key={ticket.type}
              className="rounded-lg border border-white/12 bg-white/[0.03] p-3.5"
            >
              <p className="flex items-center gap-2 text-[15px] text-white">
                {ticket.type}
                <span className="ml-1 flex gap-1">
                  {ticket.horses.map((horse) => (
                    <Chip key={horse.n} {...horse} />
                  ))}
                </span>
                <span className="ml-auto font-mono text-[13px] text-neutral-200 tabular-nums">
                  pays {ticket.odds.toFixed(1)}×
                </span>
              </p>
              <div className="relative mt-3 h-2 rounded-full bg-white/[0.08]">
                <div
                  className="h-full rounded-full bg-emerald-300"
                  style={{ width: `${(ticket.chance / max) * 100}%` }}
                />
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 h-5 w-0.5 bg-white"
                  style={{ left: `${(even / max) * 100}%` }}
                />
              </div>
              <p className="mt-2 flex justify-between text-[12.5px] text-neutral-400 tabular-nums">
                <span>
                  <span className="font-medium text-emerald-300">
                    {Math.round(ticket.chance * 100)}%
                  </span>{" "}
                  our chance
                </span>
                <span>
                  <span className="font-medium text-white">{Math.round(even * 100)}%</span> needed
                  to break even
                </span>
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-4 text-[12.5px] leading-snug text-neutral-300">
        Two tickets at most, ten units between them. Passing is a valid answer.
      </p>
    </Panel>
  );
}

/* 05 — The track bias: the field sorted into the four cells -------------------------------- */

function BiasPanel() {
  const { cells } = examples;
  const grid: { key: keyof typeof cells; row: string; column: string }[] = [
    { key: "frontIn", row: "Front", column: "Inside" },
    { key: "frontOut", row: "Front", column: "Outside" },
    { key: "backIn", row: "Back", column: "Inside" },
    { key: "backOut", row: "Back", column: "Outside" },
  ];
  return (
    <Panel
      title="Four cells, one per runner"
      lead="Each horse is sorted by where it races and where it is drawn."
    >
      <div className="grid grid-cols-[52px_1fr_1fr] items-stretch gap-1.5">
        <span />
        {["Drawn inside", "Drawn outside"].map((column) => (
          <span key={column} className="pb-0.5 text-center text-[12.5px] text-neutral-300">
            {column}
          </span>
        ))}
        {grid.map((cell, i) => (
          <div key={cell.key} className="contents">
            {i % 2 === 0 && (
              <span className="flex items-center text-[12.5px] leading-tight text-neutral-300">
                Races {cell.row.toLowerCase()}
              </span>
            )}
            <div className="flex min-h-[66px] flex-wrap content-center items-center justify-center gap-1.5 rounded-lg border border-white/12 bg-white/[0.03] p-2">
              {cells[cell.key].length ? (
                cells[cell.key].map((n) => <Chip key={n} n={n} bracket={bracketOf(n)} />)
              ) : (
                <span className="text-[12px] text-neutral-500">none</span>
              )}
            </div>
          </div>
        ))}
      </div>
      <dl className="mt-5 space-y-2.5 border-t border-white/10 pt-4">
        {[
          ["Front", "Led or sat second at the first call in any of its last three starts."],
          ["Inside", "Drawn in the inner half of the stalls."],
          ["Lift", "How much more often a cell makes the first three than its odds say."],
        ].map(([name, is]) => (
          <div key={name} className="grid grid-cols-[52px_1fr] items-baseline gap-3">
            <dt className="text-[13px] font-medium text-white">{name}</dt>
            <dd className="text-[12.5px] leading-snug text-neutral-300">{is}</dd>
          </div>
        ))}
      </dl>
    </Panel>
  );
}

/* 06 — The venue profile: every track's own cells, and the rule that buys ------------------ */

function ProfilePanel() {
  return (
    <Panel
      title="Each track has its own bias"
      lead="Green cells beat their odds there. A ticket is bought only when its horses sit in one."
    >
      <ul className="grid grid-cols-3 gap-x-3 gap-y-4">
        {examples.profiles.map((course) => {
          const values = [
            course.lift.frontIn,
            course.lift.frontOut,
            course.lift.backIn,
            course.lift.backOut,
          ];
          return (
            <li key={course.venue}>
              <div
                className="grid grid-cols-2 gap-0.5"
                role="img"
                aria-label={`${course.venue} ${course.distance} m: front inside ${values[0]}, front outside ${values[1]}, back inside ${values[2]}, back outside ${values[3]} points`}
              >
                {values.map((value, i) => {
                  const on = value > 0;
                  const strength = Math.min(1, Math.abs(value) / 9);
                  return (
                    <span
                      key={i}
                      className="flex h-8 items-center justify-center rounded-[5px] font-mono text-[12px] tabular-nums"
                      style={{
                        background: on
                          ? `rgba(52,211,153,${0.2 + 0.4 * strength})`
                          : "rgba(255,255,255,0.05)",
                        color: on ? "#ecfdf5" : "rgba(255,255,255,0.5)",
                      }}
                    >
                      {value > 0 ? "+" : ""}
                      {value.toFixed(1)}
                    </span>
                  );
                })}
              </div>
              <p className="mt-1.5 text-[13.5px] text-white">{course.venue}</p>
              <p className="text-[11.5px] text-neutral-400 tabular-nums">
                {course.distance} m · {course.races.toLocaleString("en")} races
              </p>
            </li>
          );
        })}
        {/* The sixth place is the key to the little grids. */}
        <li>
          <div className="grid grid-cols-2 gap-0.5" aria-hidden="true">
            {["Front in", "Front out", "Back in", "Back out"].map((name) => (
              <span
                key={name}
                className="flex h-8 items-center justify-center rounded-[5px] border border-dashed border-white/20 text-[11px] text-neutral-300"
              >
                {name}
              </span>
            ))}
          </div>
          <p className="mt-1.5 text-[13.5px] text-neutral-300">How to read</p>
          <p className="text-[11.5px] text-neutral-400">Points vs the odds</p>
        </li>
      </ul>

      {/* The rule the bots apply to every ticket. */}
      <div className="mt-5 grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t border-white/10 pt-4 text-[12.5px]">
        <span className="rounded-md border border-white/20 px-2.5 py-2 text-center text-neutral-100">
          Is the ticket&rsquo;s cell green here?
        </span>
        <span aria-hidden="true" className="text-neutral-400">
          →
        </span>
        <span className="space-y-1">
          <span className="block rounded-md bg-emerald-400/25 px-2.5 py-1 text-emerald-100">
            Yes: buy
          </span>
          <span className="block rounded-md bg-white/[0.07] px-2.5 py-1 text-neutral-300">
            No: record only
          </span>
        </span>
      </div>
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
