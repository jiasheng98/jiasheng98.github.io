import Image from "next/image";
import type { CSSProperties, ReactNode } from "react";

/**
 * The seven planes of the exploded website, top (what visitors see) to bottom (what holds it up).
 * The subject is GPTChart.ai's symbol page. Every plane traces the SAME regions of that screen
 * (measured off the screenshot), just at a different level of abstraction, so the layers line up
 * when stacked.
 *
 * Planes 2–7 are drawn as blueprint sheets in GPTChart's own palette, and rasterised to textures
 * for the 3D scene — run `npm run render:layers` after editing them.
 */

export const PLANE_W = 960;
export const PLANE_H = 600;

type Rect = { left: number; top: number; width: number; height: number };
const rect = (left: number, top: number, width: number, height: number): Rect => ({
  left,
  top,
  width,
  height,
});

// Regions of the GPTChart symbol page, in plane pixels (screenshot is 1440×900 CSS → ×⅔).
const R = {
  topbar: rect(0, 0, 960, 37),
  search: rect(48, 8, 213, 21),
  signIn: rect(893, 8, 51, 21),
  symbol: rect(16, 48, 160, 34),
  tabs: rect(16, 90, 240, 24),
  main: rect(0, 37, 747, 563),
  chartCard: rect(16, 125, 714, 459),
  chartHeader: rect(16, 125, 714, 26),
  toolRail: rect(22, 157, 26, 170),
  plot: rect(54, 152, 620, 420),
  priceAxis: rect(678, 152, 44, 420),
  agent: rect(747, 37, 213, 563),
  strategy: rect(758, 82, 191, 38),
  timeframes: rect(758, 138, 191, 72),
  indicators: rect(758, 230, 191, 120),
  composer: rect(758, 488, 191, 68),
};

const at = (r: Rect, extra?: CSSProperties): CSSProperties => ({
  position: "absolute",
  ...r,
  ...extra,
});

/*
 * Palette: GPTChart's dark surfaces with monochrome blueprint ink — no brand hues.
 * White = interactive / emphasis, steel = drawing lines, grey = secondary.
 */
const C = {
  bg: "#111216",
  chip: "#2E2E31",
  text: "#E8ECF2",
  muted: "#8A93A3",
  steel: "#8FB3E0",
  ink: "rgba(143,179,224,0.45)",
  inkSoft: "rgba(143,179,224,0.18)",
  grid: "rgba(143,179,224,0.10)",
  accent: "#F2F4F7",
  accentSoft: "rgba(255,255,255,0.045)",
  alert: "#C9CED6",
};
const MONO = "var(--font-geist-mono), ui-monospace, monospace";

/** Small uppercase mono kicker used across sheets. */
function Kicker({ children, color = C.muted }: { children: ReactNode; color?: string }) {
  return (
    <span
      className="block font-mono text-[8.5px] leading-none tracking-[0.16em] uppercase"
      style={{ color }}
    >
      {children}
    </span>
  );
}

/** Dashed outlines of the page's main regions — the drawing every sheet is traced over. */
function Ghost({ keys }: { keys: (keyof typeof R)[] }) {
  return (
    <>
      {keys.map((k) => (
        <div key={k} style={at(R[k], { border: `1px dashed ${C.inkSoft}`, borderRadius: 6 })} />
      ))}
    </>
  );
}

/** Corner registration mark. */
function Reg({ x, y }: { x: number; y: number }) {
  return (
    <g stroke={C.ink} strokeWidth={1}>
      <line x1={x - 6} y1={y} x2={x + 6} y2={y} />
      <line x1={x} y1={y - 6} x2={x} y2={y + 6} />
      <circle cx={x} cy={y} r={3} fill="none" />
    </g>
  );
}

/** A blueprint drawing sheet: dot grid, registration marks and a sheet footer. */
function Sheet({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div
      className="absolute inset-0 overflow-hidden"
      style={{
        background: C.bg,
        color: C.text,
        backgroundImage: `radial-gradient(${C.grid} 0.9px, transparent 0.9px)`,
        backgroundSize: "10.667px 10.667px",
      }}
    >
      {children}
      <svg
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        width={PLANE_W}
        height={PLANE_H}
      >
        <Reg x={22} y={22} />
        <Reg x={PLANE_W - 22} y={22} />
        <Reg x={22} y={PLANE_H - 22} />
        <Reg x={PLANE_W - 22} y={PLANE_H - 22} />
      </svg>
      <div
        className="absolute bottom-[4px] left-[40px] flex gap-4 font-mono text-[8px] tracking-[0.16em] uppercase"
        style={{ color: C.muted }}
      >
        <span style={{ color: C.steel }}>
          Sheet {String(n).padStart(2, "0")}/07 — {title}
        </span>
        <span>GPTChart.ai · Symbol page</span>
        <span>Scale 1:1 · Rev 2026.11</span>
      </div>
    </div>
  );
}

/* 01 — Visual design ---------------------------------------------------------------------- */
function VisualPlane() {
  return (
    <Image
      src="/work/gptchart/canvas-btc.webp"
      alt="GPTChart.ai symbol page: a live Bitcoin candlestick chart with the AI Agent panel beside it"
      fill
      sizes="960px"
      priority
      className="object-cover"
    />
  );
}

/* 02 — Interaction: a callout map of everything you can touch ------------------------------ */
type Callout = {
  n: number;
  hot: Rect;
  dot: [number, number];
  at: [number, number];
  k: string;
  t: string;
};
const CALLOUTS: Callout[] = [
  {
    n: 1,
    hot: R.search,
    dot: [261, 18],
    at: [290, 12],
    k: "Search",
    t: "Type-ahead across markets",
  },
  {
    n: 2,
    hot: R.toolRail,
    dot: [48, 200],
    at: [80, 186],
    k: "Tools",
    t: "Draw · measure · annotate",
  },
  {
    n: 3,
    hot: rect(400, 298, 40, 40),
    dot: [440, 318],
    at: [456, 372],
    k: "Crosshair",
    t: "Hover any candle for OHLC",
  },
  {
    n: 4,
    hot: R.timeframes,
    dot: [758, 160],
    at: [560, 150],
    k: "Timeframes",
    t: "Pick up to 3, in order",
  },
  {
    n: 5,
    hot: R.indicators,
    dot: [758, 280],
    at: [560, 270],
    k: "Indicators",
    t: "Max 3 — the rest lock",
  },
  {
    n: 6,
    hot: R.composer,
    dot: [758, 520],
    at: [560, 506],
    k: "Agent",
    t: "Ask, and it draws on the chart",
  },
  { n: 7, hot: R.signIn, dot: [918, 29], at: [790, 52], k: "Auth", t: "One-tap Google sign-in" },
];

function InteractionPlane() {
  return (
    <Sheet n={2} title="Interaction">
      <Ghost keys={["topbar", "symbol", "tabs", "chartCard", "chartHeader", "agent", "strategy"]} />
      {/* Crosshair + price tag, as GPTChart draws them */}
      <div
        className="absolute top-[152px] left-[420px] h-[420px] w-0"
        style={{ borderLeft: `1px dashed ${C.steel}` }}
      />
      <div
        className="absolute top-[318px] left-[54px] h-0 w-[624px]"
        style={{ borderTop: `1px dashed ${C.alert}` }}
      />
      <span
        className="absolute top-[311px] left-[678px] rounded-sm px-1 font-mono text-[9px] text-black"
        style={{ background: C.alert }}
      >
        61,632.40
      </span>
      {CALLOUTS.map((c) => (
        <div
          key={c.n}
          style={at(c.hot, {
            border: "1px solid rgba(255,255,255,0.55)",
            background: C.accentSoft,
            borderRadius: 6,
          })}
        />
      ))}
      {/* Timeframe chips, in GPTChart's own selected / unselected styles */}
      <div className="absolute top-[166px] left-[768px] flex gap-1.5 font-mono text-[10px]">
        {["1m", "1H", "4H", "1D"].map((t, i) => {
          const on = i === 1 || i === 2;
          return (
            <span
              key={t}
              className="relative rounded-md px-2 py-1"
              style={{ background: on ? "#ECECEC" : C.chip, color: on ? "#111" : C.muted }}
            >
              {t}
              {on && (
                <span
                  className="absolute -top-1.5 -right-1.5 flex h-3.5 w-3.5 items-center justify-center rounded-full text-[8px] text-black"
                  style={{ background: C.accent }}
                >
                  {i}
                </span>
              )}
            </span>
          );
        })}
      </div>
      <svg aria-hidden="true" className="absolute inset-0" width={PLANE_W} height={PLANE_H}>
        {CALLOUTS.map((c) => (
          <polyline
            key={c.n}
            points={`${c.dot[0]},${c.dot[1]} ${c.at[0] - 10},${c.at[1] + 8} ${c.at[0] - 4},${c.at[1] + 8}`}
            fill="none"
            stroke={C.ink}
          />
        ))}
      </svg>
      {CALLOUTS.map((c) => (
        <div key={c.n}>
          <span
            className="absolute flex h-4 w-4 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full font-mono text-[9px] font-semibold text-black"
            style={{ left: c.dot[0], top: c.dot[1], background: C.accent }}
          >
            {c.n}
          </span>
          <div className="absolute" style={{ left: c.at[0], top: c.at[1] }}>
            <Kicker color={C.accent}>{c.k}</Kicker>
            <span className="mt-1 block text-[11px] whitespace-nowrap">{c.t}</span>
          </div>
        </div>
      ))}
      <svg
        aria-hidden="true"
        className="absolute top-[528px] left-[905px]"
        width="16"
        height="20"
        viewBox="0 0 22 26"
      >
        <path
          d="M2 2 L2 22 L8 16 L12 24 L15 22 L11 15 L19 15 Z"
          fill="#fff"
          stroke="#000"
          strokeWidth="1.5"
        />
      </svg>
    </Sheet>
  );
}

/* 03 — Content: the copy deck, every string tagged by role -------------------------------- */
function Copy({
  r,
  k,
  children,
  size = 12,
  muted,
}: {
  r: Rect;
  k: string;
  children: ReactNode;
  size?: number;
  muted?: boolean;
}) {
  return (
    <div style={at(r)}>
      <Kicker color={C.steel}>{k}</Kicker>
      <div
        className="mt-1.5 leading-snug"
        style={{ fontSize: size, color: muted ? C.muted : C.text }}
      >
        {children}
      </div>
    </div>
  );
}

function ContentPlane() {
  return (
    <Sheet n={3} title="Content">
      <Ghost keys={["topbar", "chartCard", "agent"]} />
      <Copy r={rect(58, 6, 200, 28)} k="Input" muted size={11}>
        BTC-USDT
      </Copy>
      <Copy r={rect(780, 6, 170, 28)} k="Nav" size={11}>
        EN · How To Use · Sign In
      </Copy>
      <Copy r={rect(40, 46, 200, 40)} k="H1" size={22}>
        <span className="font-semibold tracking-tight">Bitcoin</span>
      </Copy>
      <Copy r={rect(40, 92, 300, 28)} k="Tabs" size={11}>
        Chart&nbsp;&nbsp; News&nbsp;&nbsp; Economic news&nbsp;&nbsp; Movers
      </Copy>
      <Copy r={rect(40, 131, 300, 20)} k="Data" size={11}>
        1H · 61,632.40 <span style={{ color: C.muted }}>−0.13%</span>
      </Copy>
      <div style={at(rect(110, 290, 500, 120))} className="text-center">
        <Kicker color={C.steel}>Alt text</Kicker>
        <p className="mt-3 text-[22px] leading-snug font-light tracking-tight">
          Bitcoin vs Tether — hourly candles,
          <br />
          with a live price line.
        </p>
      </div>
      <Copy r={rect(760, 46, 180, 28)} k="Panel" size={13}>
        Agent
      </Copy>
      <Copy r={rect(760, 86, 190, 36)} k="Label" size={11}>
        Strategy <span style={{ color: C.muted }}>· Choose · Create</span>
      </Copy>
      <Copy r={rect(760, 140, 190, 70)} k="Label · Help" size={11}>
        Timeframes
        <span className="mt-1 block" style={{ color: C.muted }}>
          Select up to 3 timeframes.
        </span>
      </Copy>
      <Copy r={rect(760, 232, 190, 120)} k="Label · Options" size={11}>
        Indicators
        <span className="mt-1 block leading-relaxed" style={{ color: C.muted }}>
          EMA · SMA · RSI · MACD · Bollinger Bands · ATR · ADX · Stochastic · Ichimoku · VWAP
        </span>
      </Copy>
      <Copy r={rect(770, 500, 170, 40)} k="Placeholder" muted size={12}>
        Ask anything
      </Copy>
      <Copy r={rect(766, 548, 170, 30)} k="Legal" muted size={9}>
        AI may make mistakes. Double-check generated analysis.
      </Copy>
    </Sheet>
  );
}

/* 04 — Layout & grid: dimensioned drawing ------------------------------------------------- */
function Dim({
  x1,
  y1,
  x2,
  y2,
  label,
}: {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  label: string;
}) {
  const vertical = x1 === x2;
  const tick = 4;
  return (
    <g stroke={C.steel} strokeWidth={1}>
      <line x1={x1} y1={y1} x2={x2} y2={y2} />
      {vertical ? (
        <>
          <line x1={x1 - tick} y1={y1} x2={x1 + tick} y2={y1} />
          <line x1={x2 - tick} y1={y2} x2={x2 + tick} y2={y2} />
        </>
      ) : (
        <>
          <line x1={x1} y1={y1 - tick} x2={x1} y2={y1 + tick} />
          <line x1={x2} y1={y2 - tick} x2={x2} y2={y2 + tick} />
        </>
      )}
      <text
        x={vertical ? x1 + 7 : (x1 + x2) / 2}
        y={vertical ? (y1 + y2) / 2 + 3 : y1 - 6}
        textAnchor={vertical ? "start" : "middle"}
        fill={C.steel}
        stroke="none"
        fontSize={10}
        fontFamily={MONO}
      >
        {label}
      </text>
    </g>
  );
}

function LayoutPlane() {
  const frame = (r: Rect, dashed = false): CSSProperties =>
    at(r, { border: `1px ${dashed ? "dashed" : "solid"} ${C.ink}`, borderRadius: 4 });
  return (
    <Sheet n={4} title="Layout & grid">
      {/* 12-column guides over the main area */}
      <div className="absolute top-[37px] bottom-0 left-[16px] grid w-[714px] grid-cols-12 gap-[16px]">
        {Array.from({ length: 12 }, (_, i) => (
          <div key={i} style={{ background: "rgba(143,179,224,0.04)" }} />
        ))}
      </div>
      <div style={frame(R.topbar)} />
      <div style={frame(R.main)} />
      <div style={frame(R.agent)} />
      <div style={frame(R.chartCard)} />
      <div style={frame(R.chartHeader)} />
      <div style={frame(R.toolRail)} />
      <div style={frame(R.plot, true)} />
      <div style={frame(R.priceAxis, true)} />
      {[R.strategy, R.timeframes, R.indicators, R.composer].map((r, i) => (
        <div key={i} style={frame(r)} />
      ))}
      <svg aria-hidden="true" className="absolute inset-0" width={PLANE_W} height={PLANE_H}>
        <Dim x1={8} y1={2} x2={8} y2={35} label="56" />
        <Dim x1={749} y1={70} x2={958} y2={70} label="320" />
        <Dim x1={18} y1={578} x2={728} y2={578} label="fluid" />
        <Dim x1={22} y1={150} x2={48} y2={150} label="40" />
        <Dim x1={736} y1={125} x2={736} y2={151} label="40" />
        <Dim x1={0} y1={120} x2={16} y2={120} label="16" />
        <Dim x1={680} y1={146} x2={722} y2={146} label="axis" />
      </svg>
      <div className="absolute top-[360px] left-[290px] text-center">
        <Kicker color={C.steel}>Plot</Kicker>
        <span className="mt-1 block font-mono text-[11px]" style={{ color: C.muted }}>
          fills remaining space
        </span>
      </div>
      <div className="absolute top-[400px] left-[800px]">
        <Kicker color={C.steel}>Agent · fixed</Kicker>
        <span className="mt-1 block font-mono text-[11px]" style={{ color: C.muted }}>
          16 gutter · stacked
        </span>
      </div>
    </Sheet>
  );
}

/* 05 — Information architecture: a node graph ---------------------------------------------- */
type Node = { id: string; label: string; x: number; y: number; w: number; strong?: boolean };

const NODES: Node[] = [
  { id: "root", label: "gptchart.ai", x: 420, y: 44, w: 120, strong: true },
  { id: "markets", label: "Markets", x: 110, y: 150, w: 110 },
  { id: "modes", label: "Modes", x: 380, y: 150, w: 110 },
  { id: "account", label: "Account", x: 640, y: 150, w: 110 },
  { id: "blog", label: "Learn & blog", x: 810, y: 150, w: 120 },
  { id: "crypto", label: "Crypto", x: 40, y: 250, w: 76 },
  { id: "forex", label: "Forex", x: 128, y: 250, w: 76 },
  { id: "stock", label: "Stock", x: 216, y: 250, w: 76 },
  { id: "classic", label: "Classic", x: 330, y: 250, w: 70 },
  { id: "chat", label: "Chat", x: 410, y: 250, w: 60 },
  { id: "canvas", label: "Canvas", x: 480, y: 250, w: 70 },
  { id: "strategies", label: "Strategies", x: 580, y: 250, w: 90 },
  { id: "backtest", label: "Backtest", x: 680, y: 250, w: 80 },
  { id: "keys", label: "API keys", x: 770, y: 250, w: 80 },
  { id: "plan", label: "Plan", x: 860, y: 250, w: 60 },
  { id: "symbol", label: "/BTC-USDT", x: 95, y: 360, w: 140, strong: true },
  { id: "t-chart", label: "Chart", x: 40, y: 470, w: 64 },
  { id: "t-news", label: "News", x: 112, y: 470, w: 64 },
  { id: "t-econ", label: "Economic news", x: 184, y: 470, w: 116 },
  { id: "t-movers", label: "Movers", x: 308, y: 470, w: 76 },
];
const EDGES: [string, string][] = [
  ["root", "markets"],
  ["root", "modes"],
  ["root", "account"],
  ["root", "blog"],
  ["markets", "crypto"],
  ["markets", "forex"],
  ["markets", "stock"],
  ["modes", "classic"],
  ["modes", "chat"],
  ["modes", "canvas"],
  ["account", "strategies"],
  ["account", "backtest"],
  ["account", "keys"],
  ["account", "plan"],
  ["crypto", "symbol"],
  ["forex", "symbol"],
  ["stock", "symbol"],
  ["symbol", "t-chart"],
  ["symbol", "t-news"],
  ["symbol", "t-econ"],
  ["symbol", "t-movers"],
];
const NODE_H = 26;
const NODE_BY_ID = Object.fromEntries(NODES.map((n) => [n.id, n]));

function StructurePlane() {
  return (
    <Sheet n={5} title="Information architecture">
      <svg aria-hidden="true" className="absolute inset-0" width={PLANE_W} height={PLANE_H}>
        {EDGES.map(([a, b]) => {
          const from = NODE_BY_ID[a];
          const to = NODE_BY_ID[b];
          const x1 = from.x + from.w / 2;
          const y1 = from.y + NODE_H;
          const x2 = to.x + to.w / 2;
          const y2 = to.y;
          const my = (y1 + y2) / 2;
          // Orthogonal connectors, like a drawing.
          return (
            <path
              key={`${a}-${b}`}
              d={`M ${x1} ${y1} V ${my} H ${x2} V ${y2}`}
              fill="none"
              stroke={from.strong || to.strong ? C.steel : C.ink}
              strokeWidth={1}
            />
          );
        })}
      </svg>
      {NODES.map((n) => (
        <div
          key={n.id}
          className="absolute flex items-center justify-center rounded-md text-[11px] font-medium whitespace-nowrap"
          style={{
            left: n.x,
            top: n.y,
            width: n.w,
            height: NODE_H,
            background: n.strong ? "#ECECEC" : C.chip,
            color: n.strong ? "#111" : C.text,
          }}
        >
          {n.label}
        </div>
      ))}
      <div className="absolute top-[370px] left-[460px] max-w-[400px]">
        <Kicker color={C.accent}>Principle</Kicker>
        <p className="mt-2 text-[20px] leading-snug font-light tracking-tight">
          Every market funnels into one symbol page. Three modes, one workspace.
        </p>
      </div>
    </Sheet>
  );
}

/* 06 — Strategy: a product brief ----------------------------------------------------------- */
const BRIEF = [
  { k: "Who", b: "Traders in crypto, forex and stocks who want a second opinion on their chart." },
  { k: "Promise", b: "Fast, explainable trade insights — straight from the chart." },
  { k: "Bet", b: "An agent that marks up a live chart beside you, not a chatbot in a box." },
  { k: "Feel", b: "A pro tool. Dark, quiet, precise. Numbers first." },
];

function StrategyPlane() {
  return (
    <Sheet n={6} title="Strategy">
      <div className="absolute top-[40px] right-[48px] left-[48px] flex items-baseline justify-between">
        <Kicker color={C.steel}>Product brief</Kicker>
        <Kicker>GPTChart.ai</Kicker>
      </div>
      <div
        className="absolute top-[60px] right-[48px] bottom-[44px] left-[48px] grid grid-cols-2"
        style={{ border: `1px solid ${C.ink}` }}
      >
        {BRIEF.map((item, i) => (
          <div
            key={item.k}
            className="flex flex-col justify-between p-7"
            style={{
              borderBottom: i < 2 ? `1px solid ${C.ink}` : undefined,
              borderLeft: i % 2 === 1 ? `1px solid ${C.ink}` : undefined,
            }}
          >
            <div className="flex items-baseline gap-3">
              <span className="font-mono text-[10px]" style={{ color: C.muted }}>
                0{i + 1}
              </span>
              <Kicker color={C.accent}>{item.k}</Kicker>
            </div>
            <p className="max-w-[18ch] text-[26px] leading-[1.15] font-light tracking-tight">
              {item.b}
            </p>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

/* 07 — Code: the editor -------------------------------------------------------------------- */
// Illustrative — uses GPTChart's real component names, simplified props.
const KW = C.steel; // keywords
const TG = C.text; // components
const PR = C.muted; // props
const ST = "#B9C3D1"; // strings
const PU = "#5C6370"; // punctuation
type Tok = [string, string];
const CODE: Tok[][] = [
  [
    [KW, "export default function "],
    [TG, "SymbolPage"],
    [PU, "({ symbol }) {"],
  ],
  [
    [KW, "  return "],
    [PU, "("],
  ],
  [
    [TG, "    <CanvasWorkspace "],
    [PR, "symbol"],
    [PU, "={symbol}>"],
  ],
  [[TG, "      <Navbar>"]],
  [[TG, "        <CanvasSymbolSearch />"]],
  [[TG, "        <LanguageMenu /> <HowToUseButton /> <GoogleSignInButton />"]],
  [[TG, "      </Navbar>"]],
  [
    [TG, "      <CanvasSymbolSummary "],
    [PR, "tabs"],
    [PU, "={["],
    [ST, '"Chart", "News", "Movers"'],
    [PU, "]} />"],
  ],
  [
    [TG, "      <CanvasPaneHeader "],
    [PR, "interval"],
    [PU, "="],
    [ST, '"1H"'],
    [PU, " />"],
  ],
  [[TG, "      <CanvasToolbar />"]],
  [
    [TG, "      <CanvasChart "],
    [PR, "live"],
    [PU, " />"],
  ],
  [[TG, "      <CanvasChat>"]],
  [
    [TG, "        <CanvasIndicatorPicker "],
    [PR, "max"],
    [PU, "={3} />"],
  ],
  [[TG, "      </CanvasChat>"]],
  [[TG, "    </CanvasWorkspace>"]],
  [[PU, "  );"]],
  [[PU, "}"]],
];

function CodePlane() {
  return (
    <Sheet n={7} title="Code">
      <div
        className="absolute inset-x-0 top-0 flex h-[40px] items-end gap-1 px-4"
        style={{ background: "#0C0D10", borderBottom: `1px solid ${C.inkSoft}` }}
      >
        <span
          className="rounded-t-md px-4 py-2 font-mono text-[11px]"
          style={{ background: C.bg, boxShadow: `inset 0 1px 0 ${C.accent}` }}
        >
          app/[symbol]/page.tsx
        </span>
        <span className="px-4 py-2 font-mono text-[11px]" style={{ color: C.muted }}>
          CanvasChart.tsx
        </span>
        <span className="px-4 py-2 font-mono text-[11px]" style={{ color: C.muted }}>
          CanvasChat.tsx
        </span>
      </div>
      <div className="absolute top-[64px] left-0 font-mono text-[15px] leading-[1.8]">
        {CODE.map((tokens, i) => (
          <div key={i} className="flex whitespace-pre">
            <span className="mr-6 inline-block w-14 text-right" style={{ color: "#3A3F4A" }}>
              {i + 1}
            </span>
            {tokens.map(([color, text], j) => (
              <span key={j} style={{ color }}>
                {text}
              </span>
            ))}
          </div>
        ))}
      </div>
      {/* Minimap */}
      <div className="absolute top-[64px] right-[40px] flex w-[64px] flex-col gap-[5px]">
        {CODE.map((tokens, i) => (
          <span
            key={i}
            className="h-[2px] rounded-full"
            style={{
              width: `${Math.min(100, tokens.reduce((n, [, t]) => n + t.length, 0) * 1.3)}%`,
              background: C.steel,
              opacity: 0.35,
            }}
          />
        ))}
      </div>
      <div
        className="absolute right-[40px] bottom-[22px] flex items-center gap-2 font-mono text-[10px]"
        style={{ color: C.muted }}
      >
        <span className="h-1.5 w-1.5 rounded-full" style={{ background: C.accent }} />
        main · TypeScript React · Ln 11, Col 32
      </div>
    </Sheet>
  );
}

/** An annotated decision, pinned to a point on the layer (plane px, 960×600). */
export type Note = { label: string; text: string; at: [x: number, y: number] };

/**
 * Each layer reads as one section of a UX case study: the challenge, the approach taken, and the
 * key decisions — each annotated with a leader line to the element it explains.
 */
export type Layer = {
  id: string;
  title: string;
  /** One-line headline for the layer. */
  blurb: string;
  /** Why this layer mattered: the problem it had to solve. */
  challenge: string;
  /** What was done about it, and the reasoning. */
  approach: string;
  /** Two or three decisions, pointed at on the layer itself. */
  notes: Note[];
  Plane: () => ReactNode;
};

export const LAYERS: Layer[] = [
  {
    id: "visual",
    title: "Visual design",
    blurb: "Dark, quiet, numbers first.",
    challenge:
      "Traders watch this screen for hours, often under pressure. Most charting tools compete for attention with gradients, badges and colour everywhere.",
    approach:
      "Strip the chrome back to a near-black canvas and one neutral type family, so the only colour on screen is the market itself.",
    notes: [
      {
        label: "Colour",
        text: "Green and red are reserved for price action. Nothing else competes for them.",
        at: [400, 360],
      },
      {
        label: "Type",
        text: "Tabular figures, so prices align and don't jitter as they tick.",
        at: [96, 138],
      },
      {
        label: "Agent panel",
        text: "The same quiet surface — it supports the chart instead of competing with it.",
        at: [850, 260],
      },
    ],
    Plane: VisualPlane,
  },
  {
    id: "interaction",
    title: "Interaction",
    blurb: "Everything you can touch, mapped.",
    challenge:
      "Power users want every tool within reach — but too many controls bury the chart they exist to serve.",
    approach:
      "Every control was specified before it was drawn: its states, its limits and its feedback. Fewer, sharper controls, each with a clear job.",
    notes: [
      {
        label: "Search",
        text: "Type-ahead across crypto, forex and stocks, from anywhere in the app.",
        at: [155, 18],
      },
      {
        label: "Timeframes",
        text: "Up to three at once, numbered in the order picked; the rest lock.",
        at: [850, 174],
      },
      {
        label: "Agent",
        text: "Ask in plain words — the answer is drawn onto the chart.",
        at: [853, 522],
      },
    ],
    Plane: InteractionPlane,
  },
  {
    id: "content",
    title: "Content",
    blurb: "Every string, tagged by role.",
    challenge:
      "Financial products tend to drown people in jargon and legal text, right when they need to act quickly.",
    approach:
      "Copy written alongside the design, not after it: short literal labels, help placed where the question comes up, and one message catalogue for every language.",
    notes: [
      {
        label: "Help text",
        text: "Sits directly under the control it explains, in the moment it's needed.",
        at: [850, 196],
      },
      {
        label: "Localisation",
        text: "Shipped in five languages from a single catalogue.",
        at: [130, 104],
      },
      {
        label: "Risk note",
        text: "Honest, small, and always present — never a pop-up to dismiss.",
        at: [853, 581],
      },
    ],
    Plane: ContentPlane,
  },
  {
    id: "layout",
    title: "Layout & grid",
    blurb: "An app shell on an 8px grid.",
    challenge:
      "The same screen has to work on a 13-inch laptop and a 49-inch ultrawide without being redesigned twice.",
    approach:
      "A fixed agent panel beside a fluid chart, on an 8px spacing rhythm, so the parts that are read stay put and the part that is watched grows.",
    notes: [
      {
        label: "Agent panel",
        text: "A fixed 320px — line lengths stay comfortable at any width.",
        at: [853, 320],
      },
      {
        label: "Plot",
        text: "Absorbs all remaining space, so wider screens simply show more market.",
        at: [364, 362],
      },
      {
        label: "Rhythm",
        text: "A 56px top bar; every gap a multiple of 8.",
        at: [480, 18],
      },
    ],
    Plane: LayoutPlane,
  },
  {
    id: "ia",
    title: "Information architecture",
    blurb: "Markets, modes, one symbol page.",
    challenge:
      "Three markets, three ways to trade and an account area — an easy product to fragment into a dozen dead ends.",
    approach:
      "Everything funnels into one canonical page per symbol, and the three modes are different views over the same data.",
    notes: [
      {
        label: "Entry",
        text: "One home, four top-level areas — nothing deeper than three clicks.",
        at: [480, 57],
      },
      {
        label: "Symbol page",
        text: "Crypto, forex and stocks all lead to the same page shape.",
        at: [165, 373],
      },
      {
        label: "Modes",
        text: "Classic, Chat and Canvas share one data model.",
        at: [435, 163],
      },
    ],
    Plane: StructurePlane,
  },
  {
    id: "strategy",
    title: "Strategy",
    blurb: "Who it's for, and why it wins.",
    challenge:
      "AI trading tools tend to over-promise and under-explain, and experienced traders tune them out.",
    approach:
      "Position the product on explainable insight: the agent shows its reasoning on the chart, and the trader stays in charge of the decision.",
    notes: [
      {
        label: "Audience",
        text: "Traders who want a second opinion on their own chart.",
        at: [264, 184],
      },
      {
        label: "The bet",
        text: "An agent beside the chart beats a chatbot in a box.",
        at: [264, 432],
      },
      {
        label: "Tone",
        text: "A professional tool: dark, quiet, precise.",
        at: [696, 432],
      },
    ],
    Plane: StrategyPlane,
  },
  {
    id: "code",
    title: "Engineering",
    blurb: "Design and code, one continuous process.",
    challenge:
      "Interaction detail is usually the first thing lost when a design is handed over to be built.",
    approach:
      "The product was engineered in the same components it was designed in, so states, limits and motion made it to production intact.",
    notes: [
      {
        label: "Stack",
        text: "Next.js, React and TypeScript, with Lightweight Charts for the plot.",
        at: [112, 20],
      },
      {
        label: "Live data",
        text: "Prices streamed in real time through a relay on Google Cloud.",
        at: [300, 347],
      },
      {
        label: "Platform",
        text: "OpenAI behind the agent; Firebase and Stripe behind accounts and plans.",
        at: [330, 374],
      },
    ],
    Plane: CodePlane,
  },
];
