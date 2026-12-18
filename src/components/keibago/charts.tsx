import { BRACKET_COLORS } from "./replay/brackets";

/*
 * The charts KeibaGo's story is told with, drawn for this site's dark pages: the radar the
 * product uses for a runner's ratings and for the six specialists, and small diagrams for the
 * tickets and the track-bias grid. All are plain SVG or HTML, sized by their container.
 */

const INK = "rgba(255,255,255,0.9)";
const MUTED = "rgba(255,255,255,0.45)";
const FAINT = "rgba(255,255,255,0.1)";
const UP = "#34d399";
const DOWN = "#fb7185";

/** A runner's number on its cap colour, as the product draws it. */
export function Chip({ n, bracket }: { n: number; bracket: number }) {
  const dark = bracket === 1 || bracket === 5 || bracket === 8;
  return (
    <span
      className="inline-flex h-[22px] min-w-[22px] items-center justify-center rounded-[6px] px-1 font-mono text-[11px] font-medium tabular-nums"
      style={{ background: BRACKET_COLORS[bracket - 1], color: dark ? "#111" : "#fff" }}
    >
      {n}
    </span>
  );
}

/* Radar ---------------------------------------------------------------------------------- */

export type RadarSeries = {
  /** One value per axis, 0–1 of the radius. */
  values: number[];
  colour?: string;
  dashed?: boolean;
  /** Mark a vertex as moved up or down (the specialists' ▲ and ▼). */
  marks?: ("up" | "down" | null)[];
};

/**
 * A radar chart: any number of axes, any number of shapes over them. `ring` draws one dashed
 * reference ring (the specialists' average sits at half the radius).
 */
export function Radar({
  axes,
  series,
  ring,
  size = 220,
  pad = 34,
  margin = 0,
  label,
}: {
  axes: { label: string; note?: string }[];
  series: RadarSeries[];
  ring?: number;
  size?: number;
  /** Room left round the shape for the axis labels; 0 hides them. */
  pad?: number;
  /** Extra width either side, for long labels on the left and right axes. */
  margin?: number;
  /** What the chart shows, for screen readers. */
  label: string;
}) {
  const c = size / 2;
  const r = c - pad;
  const angle = (i: number) => (Math.PI * 2 * i) / axes.length - Math.PI / 2;
  const point = (i: number, share: number) =>
    [c + Math.cos(angle(i)) * r * share, c + Math.sin(angle(i)) * r * share] as const;
  const polygon = (share: (i: number) => number) =>
    axes.map((_, i) => point(i, share(i)).join(",")).join(" ");
  return (
    <svg
      viewBox={`${-margin} 0 ${size + 2 * margin} ${size}`}
      className="w-full"
      role="img"
      aria-label={label}
    >
      {[0.25, 0.5, 0.75, 1].map((level) => (
        <polygon key={level} points={polygon(() => level)} fill="none" stroke={FAINT} />
      ))}
      {axes.map((_, i) => {
        const [x, y] = point(i, 1);
        return <line key={i} x1={c} y1={c} x2={x} y2={y} stroke={FAINT} />;
      })}
      {ring != null && (
        <polygon
          points={polygon(() => ring)}
          fill="none"
          stroke={MUTED}
          strokeDasharray="3 3"
          strokeWidth={1}
        />
      )}
      {series.map((s, n) => {
        const colour = s.colour ?? INK;
        return (
          <g key={n}>
            <polygon
              points={polygon((i) => s.values[i])}
              fill={colour}
              fillOpacity={s.dashed ? 0.06 : 0.14}
              stroke={colour}
              strokeWidth={s.dashed ? 1.25 : 1.75}
              strokeDasharray={s.dashed ? "4 3" : undefined}
              strokeLinejoin="round"
            />
            {!s.dashed &&
              s.values.map((value, i) => {
                const [x, y] = point(i, value);
                const mark = s.marks?.[i];
                return (
                  <circle
                    key={i}
                    cx={x}
                    cy={y}
                    r={mark ? 3.6 : 2.4}
                    fill={mark === "up" ? UP : mark === "down" ? DOWN : colour}
                  />
                );
              })}
          </g>
        );
      })}
      {pad > 0 &&
        axes.map((axis, i) => {
          const [x, y] = point(i, 1 + 14 / r);
          const cos = Math.cos(angle(i));
          const anchor = Math.abs(cos) < 0.3 ? "middle" : cos > 0 ? "start" : "end";
          return (
            <text
              key={axis.label}
              x={x}
              y={y}
              textAnchor={anchor}
              dominantBaseline="middle"
              fontSize={10.5}
              fill={MUTED}
            >
              {axis.label}
              {axis.note && (
                <tspan dx={4} fill={INK} fontWeight={600}>
                  {axis.note}
                </tspan>
              )}
            </text>
          );
        })}
    </svg>
  );
}

/* Six specialists, as the product draws them ------------------------------------------------ */

export type SpecialistRead = {
  n: number;
  bracket: number;
  /** Each lens's win chance for this horse, per cent, in lens order. */
  pct: number[];
  /** Lenses that rated it above (▲) or below (▼) the odds. */
  marks: ("up" | "down" | null)[];
  pooled: number;
};

/**
 * One horse through six lenses. Each axis is that specialist's win chance against the average of
 * the six: the dashed ring is the average, a point outside it a specialist who likes the horse
 * more than the others do. It reads like the product's own chart, with the differences
 * stretched a little so that small splits between the specialists still show.
 */
export function SpecialistHex({
  read,
  lenses,
  size,
  pad,
  margin,
}: {
  read: SpecialistRead;
  lenses: readonly string[];
  size?: number;
  pad?: number;
  margin?: number;
}) {
  const mean = read.pct.reduce((sum, value) => sum + value, 0) / read.pct.length;
  return (
    <Radar
      axes={lenses.map((label) => ({ label }))}
      ring={0.5}
      size={size}
      pad={pad}
      margin={margin}
      label={`No. ${read.n}: each specialist's win chance against the six's average`}
      series={[
        {
          values: read.pct.map((value) =>
            Math.min(1, Math.max(0.08, 0.5 + (value / mean - 1) * 1.6)),
          ),
          marks: read.marks,
        },
      ]}
    />
  );
}

/* Tickets: chance against break-even ------------------------------------------------------- */

export type TicketLine = {
  type: string;
  ja: string;
  horses: { n: number; bracket: number }[];
  odds: number;
  /** The analysis's hit chance, 0–1. */
  chance: number;
  hit: boolean;
};

/** Each ticket's chance as a bar, with a tick where its odds break even. */
export function ChanceBars({ tickets, max = 0.5 }: { tickets: TicketLine[]; max?: number }) {
  return (
    <ul className="space-y-4">
      {tickets.map((ticket) => {
        const even = 1 / ticket.odds;
        return (
          <li key={ticket.type}>
            <p className="flex items-center gap-2 text-[13px] text-neutral-200">
              {ticket.type}
              <span className="text-[10px] text-neutral-600">{ticket.ja}</span>
              <span className="ml-1 flex gap-1">
                {ticket.horses.map((horse) => (
                  <Chip key={horse.n} {...horse} />
                ))}
              </span>
              <span className="ml-auto font-mono text-[11px] text-neutral-400 tabular-nums">
                {ticket.odds.toFixed(1)}×
              </span>
            </p>
            <div className="relative mt-2.5 h-2 rounded-full bg-white/[0.07]">
              <div
                className="h-full rounded-full bg-neutral-200"
                style={{ width: `${(ticket.chance / max) * 100}%` }}
              />
              <span
                aria-hidden="true"
                className="absolute -top-1 h-4 w-px bg-white/70"
                style={{ left: `${(even / max) * 100}%` }}
              />
            </div>
            <p className="mt-1.5 flex justify-between font-mono text-[11px] text-neutral-400 tabular-nums">
              <span>
                <span className="text-neutral-200">{Math.round(ticket.chance * 100)}%</span> chance
              </span>
              <span>breaks even at {Math.round(even * 100)}%</span>
              <span className={ticket.hit ? "text-emerald-400" : "text-neutral-500"}>
                {ticket.hit ? "Hit" : "Missed"}
              </span>
            </p>
          </li>
        );
      })}
    </ul>
  );
}

/* The venue profile: four cells a course ---------------------------------------------------- */

export type CourseProfile = {
  venue: string;
  ja: string;
  distance: number;
  races: number;
  /** Top-three rate against what the odds predict, in points: front/back by inside/outside. */
  lift: { frontIn: number; frontOut: number; backIn: number; backOut: number };
};

/**
 * One course as the product's 展開 grid: running style (front or back) by draw (inside or
 * outside). Each cell is how much more or less often its horses make the first three than their
 * odds say. A strategy buys only in the cells that are switched on, the green ones.
 */
export function CellGrid({ course }: { course: CourseProfile }) {
  const cells = [
    { key: "frontIn", value: course.lift.frontIn },
    { key: "frontOut", value: course.lift.frontOut },
    { key: "backIn", value: course.lift.backIn },
    { key: "backOut", value: course.lift.backOut },
  ];
  return (
    <figure>
      <figcaption className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] text-neutral-100">
          {course.venue}
          <span className="ml-1.5 text-[10px] text-neutral-600">{course.ja}</span>
        </span>
        <span className="font-mono text-[11px] text-neutral-400 tabular-nums">
          {course.distance} m
        </span>
      </figcaption>
      <div
        className="mt-2 grid grid-cols-[auto_1fr_1fr] items-center gap-1 font-mono text-[10px] tracking-[0.08em] text-neutral-500 uppercase"
        role="img"
        aria-label={`${course.venue} ${course.distance} m: front inside ${course.lift.frontIn}, front outside ${course.lift.frontOut}, back inside ${course.lift.backIn}, back outside ${course.lift.backOut} points`}
      >
        <span />
        <span className="text-center">Inside</span>
        <span className="text-center">Outside</span>
        {cells.map((cell, i) => {
          const on = cell.value > 0;
          const strength = Math.min(1, Math.abs(cell.value) / 9);
          return (
            <span key={cell.key} className="contents">
              {i % 2 === 0 && <span className="pr-1">{i === 0 ? "Front" : "Back"}</span>}
              <span
                className="flex h-12 items-center justify-center rounded-md text-[13.5px] tracking-normal tabular-nums"
                style={{
                  background: on
                    ? `rgba(52,211,153,${0.1 + 0.34 * strength})`
                    : `rgba(251,113,133,${0.04 + 0.12 * strength})`,
                  color: on ? "#d1fae5" : "rgba(255,255,255,0.4)",
                  boxShadow: on ? "inset 0 0 0 1px rgba(52,211,153,0.55)" : undefined,
                }}
              >
                {cell.value > 0 ? "+" : ""}
                {cell.value.toFixed(1)}
              </span>
            </span>
          );
        })}
      </div>
      <p className="mt-1.5 font-mono text-[11px] text-neutral-500 tabular-nums">
        {course.races.toLocaleString("en")} races
      </p>
    </figure>
  );
}
