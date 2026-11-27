import type { Metadata } from "next";

/**
 * A trade-execution terminal (MT4/MT5-style layout, original design) for the laptop screen on the
 * desk. Rendered at 1440×900 and captured by `npm run render:layers`. Not linked or indexed.
 */
export const metadata: Metadata = { robots: { index: false, follow: false } };

const W = 1440;
const H = 900;
const UP = "#26C281";
const DOWN = "#E5484D";
const LINE = "rgba(255,255,255,0.07)";
const MUTED = "#7D838F";

/* Deterministic candles for the chart. */
function candles(n: number) {
  let seed = 9;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const out: { o: number; h: number; l: number; c: number }[] = [];
  let p = 2361;
  for (let i = 0; i < n; i++) {
    const o = p;
    const c = o + (rand() - 0.46) * 4.2 + (i > n * 0.6 ? 0.5 : 0);
    out.push({ o, c, h: Math.max(o, c) + rand() * 2.2, l: Math.min(o, c) - rand() * 2.2 });
    p = c;
  }
  return out;
}

const WATCH = [
  ["EURUSD", "1.08412", "1.08419", "up"],
  ["GBPUSD", "1.27136", "1.27148", "down"],
  ["USDJPY", "151.284", "151.297", "up"],
  ["XAUUSD", "2384.12", "2384.31", "up"],
  ["XAGUSD", "28.412", "28.441", "down"],
  ["BTCUSD", "61632.4", "61641.9", "up"],
  ["ETHUSD", "1731.55", "1732.10", "up"],
  ["US500", "5218.6", "5219.1", "down"],
  ["NAS100", "18204.3", "18205.9", "up"],
  ["USOIL", "82.114", "82.149", "down"],
  ["AUDUSD", "0.65871", "0.65879", "down"],
  ["USDCAD", "1.36522", "1.36531", "up"],
] as const;

const POSITIONS = [
  [
    "48211907",
    "09:31:04",
    "buy",
    "0.50",
    "XAUUSD",
    "2376.40",
    "2368.00",
    "2398.00",
    "2384.12",
    "+386.00",
  ],
  [
    "48211862",
    "09:12:47",
    "sell",
    "1.00",
    "EURUSD",
    "1.08533",
    "1.08700",
    "1.08200",
    "1.08419",
    "+114.00",
  ],
  [
    "48210455",
    "08:47:19",
    "buy",
    "0.20",
    "BTCUSD",
    "61980.0",
    "60900.0",
    "64200.0",
    "61632.4",
    "−69.52",
  ],
  [
    "48209310",
    "08:02:55",
    "sell",
    "0.30",
    "US500",
    "5226.4",
    "5240.0",
    "5190.0",
    "5219.1",
    "+219.00",
  ],
] as const;

function Chart() {
  const data = candles(96);
  const x0 = 0;
  const w = 800;
  const h = 470;
  let max = -Infinity;
  let min = Infinity;
  for (const k of data) {
    max = Math.max(max, k.h);
    min = Math.min(min, k.l);
  }
  max += 3;
  min -= 3;
  const y = (p: number) => ((max - p) / (max - min)) * h;
  const step = w / data.length;
  const entry = 2376.4;
  const sl = Math.max(min + 2, 2368);
  const tp = Math.min(max - 2, 2398);
  const last = data[data.length - 1].c;
  const levels = Array.from({ length: 8 }, (_, i) => max - ((max - min) / 8) * (i + 0.5));
  return (
    <svg width={w + 70} height={h} className="block">
      {levels.map((lv) => (
        <g key={lv}>
          <line x1={0} x2={w} y1={y(lv)} y2={y(lv)} stroke={LINE} />
          <text
            x={w + 8}
            y={y(lv) + 4}
            fill={MUTED}
            fontSize={11}
            fontFamily="ui-monospace, monospace"
          >
            {lv.toFixed(2)}
          </text>
        </g>
      ))}
      {Array.from({ length: 6 }, (_, i) => (
        <line key={i} x1={(w / 6) * (i + 1)} x2={(w / 6) * (i + 1)} y1={0} y2={h} stroke={LINE} />
      ))}
      {data.map((k, i) => {
        const cx = x0 + i * step + step / 2;
        const col = k.c >= k.o ? UP : DOWN;
        const top = y(Math.max(k.o, k.c));
        return (
          <g key={i}>
            <line x1={cx} x2={cx} y1={y(k.h)} y2={y(k.l)} stroke={col} />
            <rect
              x={cx - step * 0.32}
              y={top}
              width={step * 0.64}
              height={Math.max(1, y(Math.min(k.o, k.c)) - top)}
              fill={col}
            />
          </g>
        );
      })}
      {/* Open position, stop loss and take profit. */}
      {[
        { p: tp, c: UP, t: "TP 2398.00" },
        { p: entry, c: "#8FB3E0", t: "BUY 0.50  @ 2376.40" },
        { p: sl, c: DOWN, t: "SL 2368.00" },
      ].map((l) => (
        <g key={l.t}>
          <line x1={0} x2={w} y1={y(l.p)} y2={y(l.p)} stroke={l.c} strokeDasharray="6 5" />
          <rect x={8} y={y(l.p) - 17} width={l.t.length * 6.9 + 12} height={15} rx={2} fill={l.c} />
          <text
            x={14}
            y={y(l.p) - 6}
            fill="#0B0C0F"
            fontSize={10.5}
            fontWeight={600}
            fontFamily="ui-monospace, monospace"
          >
            {l.t}
          </text>
        </g>
      ))}
      <line x1={0} x2={w} y1={y(last)} y2={y(last)} stroke={UP} strokeWidth={0.8} />
      <rect x={w + 2} y={y(last) - 9} width={64} height={18} fill={UP} />
      <text
        x={w + 7}
        y={y(last) + 4}
        fill="#06140D"
        fontSize={11}
        fontWeight={700}
        fontFamily="ui-monospace, monospace"
      >
        {last.toFixed(2)}
      </text>
    </svg>
  );
}

export default function TerminalPage() {
  const mono = "font-mono tabular-nums";
  return (
    <div
      id="plane"
      className="relative flex flex-col overflow-hidden text-[12px] text-[#D7DAE0]"
      style={{ width: W, height: H, background: "#0D0F13" }}
    >
      {/* Title bar + toolbar */}
      <div
        className="flex h-[34px] items-center gap-2 border-b px-4"
        style={{ borderColor: LINE, background: "#090A0D" }}
      >
        <span className="flex gap-1.5">
          {["#FF5F57", "#FEBC2E", "#28C840"].map((c) => (
            <span key={c} className="h-3 w-3 rounded-full" style={{ background: c }} />
          ))}
        </span>
        <span className="ml-4 font-medium text-[#EEF0F3]">Terminal</span>
        <span className="ml-2" style={{ color: MUTED }}>
          Live · 70318842 · Hedge
        </span>
        <span className={`ml-auto ${mono}`} style={{ color: MUTED }}>
          Server 09:42:18 · Ping 18 ms
        </span>
      </div>
      <div className="flex h-[38px] items-center gap-1 border-b px-3" style={{ borderColor: LINE }}>
        <span className="mr-3 rounded-md bg-[#1A1D23] px-3 py-1.5 font-semibold text-white">
          XAUUSD
        </span>
        {["M1", "M5", "M15", "M30", "H1", "H4", "D1", "W1"].map((tf) => (
          <span
            key={tf}
            className={`rounded px-2.5 py-1 ${mono}`}
            style={tf === "H1" ? { background: "#ECECEC", color: "#0D0F13" } : { color: MUTED }}
          >
            {tf}
          </span>
        ))}
        <span className="mx-3 h-5 w-px" style={{ background: LINE }} />
        {["Crosshair", "Trendline", "Fibonacci", "Indicators"].map((t) => (
          <span key={t} className="px-2" style={{ color: MUTED }}>
            {t}
          </span>
        ))}
        <span className="ml-auto rounded-md bg-[#1A1D23] px-3 py-1.5 text-white">+ New Order</span>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Market Watch */}
        <div className="w-[250px] shrink-0 border-r" style={{ borderColor: LINE }}>
          <div
            className="flex justify-between px-3 py-2 text-[11px] tracking-wider uppercase"
            style={{ color: MUTED }}
          >
            <span>Market Watch</span>
            <span className={mono}>09:42:18</span>
          </div>
          <div
            className="grid grid-cols-[1fr_auto_auto] gap-x-3 px-3 pb-1 text-[11px]"
            style={{ color: MUTED }}
          >
            <span>Symbol</span>
            <span className="text-right">Bid</span>
            <span className="text-right">Ask</span>
          </div>
          {WATCH.map(([sym, bid, ask, dir]) => (
            <div
              key={sym}
              className={`grid grid-cols-[1fr_auto_auto] gap-x-3 px-3 py-[7px] ${mono}`}
              style={sym === "XAUUSD" ? { background: "#171A20" } : undefined}
            >
              <span className="font-sans font-medium text-[#E7E9ED]">{sym}</span>
              <span className="text-right" style={{ color: dir === "up" ? UP : DOWN }}>
                {bid}
              </span>
              <span className="text-right" style={{ color: dir === "up" ? UP : DOWN }}>
                {ask}
              </span>
            </div>
          ))}
        </div>

        {/* Chart */}
        <div className="min-w-0 flex-1 border-r px-3 pt-3" style={{ borderColor: LINE }}>
          <div className={`mb-2 flex items-baseline gap-3 ${mono}`}>
            <span className="font-sans text-[15px] font-semibold text-white">XAUUSD · H1</span>
            <span style={{ color: MUTED }}>O 2383.40 H 2385.02 L 2382.71 C 2384.12</span>
            <span style={{ color: UP }}>+0.42%</span>
          </div>
          <Chart />
        </div>

        {/* Order ticket */}
        <div className="w-[300px] shrink-0 p-4">
          <p className="text-[11px] tracking-wider uppercase" style={{ color: MUTED }}>
            Order
          </p>
          <p className="mt-2 text-[16px] font-semibold text-white">XAUUSD</p>
          <p style={{ color: MUTED }}>Gold vs US Dollar · Market execution</p>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded-lg p-3 text-white" style={{ background: DOWN }}>
              <p className="text-[11px] opacity-80">SELL</p>
              <p className={`text-[20px] font-semibold ${mono}`}>
                2384.<span className="text-[26px]">12</span>
              </p>
            </div>
            <div className="rounded-lg p-3 text-white" style={{ background: "#2F7BF6" }}>
              <p className="text-[11px] opacity-80">BUY</p>
              <p className={`text-[20px] font-semibold ${mono}`}>
                2384.<span className="text-[26px]">31</span>
              </p>
            </div>
          </div>
          <p className={`mt-2 text-center ${mono}`} style={{ color: MUTED }}>
            Spread 19
          </p>
          {[
            ["Volume (lots)", "0.50"],
            ["Stop Loss", "2368.00"],
            ["Take Profit", "2398.00"],
          ].map(([k, v]) => (
            <div key={k} className="mt-3">
              <p style={{ color: MUTED }}>{k}</p>
              <div
                className={`mt-1 flex items-center justify-between rounded-md border px-3 py-2 ${mono}`}
                style={{ borderColor: "rgba(255,255,255,0.12)" }}
              >
                <span style={{ color: MUTED }}>−</span>
                <span className="text-white">{v}</span>
                <span style={{ color: MUTED }}>+</span>
              </div>
            </div>
          ))}
          <div className={`mt-4 space-y-1 ${mono}`} style={{ color: MUTED }}>
            <p className="flex justify-between">
              <span>Margin</span>
              <span className="text-[#D7DAE0]">1,192.06</span>
            </p>
            <p className="flex justify-between">
              <span>Risk</span>
              <span className="text-[#D7DAE0]">420.00 (0.84%)</span>
            </p>
          </div>
        </div>
      </div>

      {/* Trade terminal */}
      <div
        className="h-[218px] shrink-0 border-t"
        style={{ borderColor: LINE, background: "#0A0B0E" }}
      >
        <div className="flex gap-5 border-b px-4 py-2" style={{ borderColor: LINE }}>
          {["Trade", "Exposure", "History", "News", "Alerts", "Journal"].map((t, i) => (
            <span
              key={t}
              className={i === 0 ? "font-medium text-white" : ""}
              style={i ? { color: MUTED } : undefined}
            >
              {t}
            </span>
          ))}
        </div>
        <div
          className={`grid grid-cols-[1.1fr_0.9fr_0.6fr_0.6fr_0.8fr_0.9fr_0.9fr_0.9fr_0.9fr_0.8fr] gap-x-2 px-4 py-1.5 text-[11px]`}
          style={{ color: MUTED }}
        >
          {[
            "Ticket",
            "Time",
            "Type",
            "Volume",
            "Symbol",
            "Price",
            "S / L",
            "T / P",
            "Price",
            "Profit",
          ].map((h, i) => (
            <span key={i}>{h}</span>
          ))}
        </div>
        {POSITIONS.map((row) => (
          <div
            key={row[0]}
            className={`grid grid-cols-[1.1fr_0.9fr_0.6fr_0.6fr_0.8fr_0.9fr_0.9fr_0.9fr_0.9fr_0.8fr] gap-x-2 px-4 py-1.5 ${mono}`}
          >
            {row.map((cell, i) => (
              <span
                key={i}
                style={
                  i === 2
                    ? { color: cell === "buy" ? "#5B9BFF" : DOWN }
                    : i === 9
                      ? { color: cell.startsWith("+") ? UP : DOWN }
                      : undefined
                }
              >
                {cell}
              </span>
            ))}
          </div>
        ))}
        <div
          className={`mt-1 flex gap-6 border-t px-4 py-2 ${mono}`}
          style={{ borderColor: LINE, color: MUTED }}
        >
          <span>
            Balance <span className="text-[#E7E9ED]">50,000.00</span>
          </span>
          <span>
            Equity <span className="text-[#E7E9ED]">50,649.48</span>
          </span>
          <span>
            Margin <span className="text-[#E7E9ED]">3,418.20</span>
          </span>
          <span>
            Free margin <span className="text-[#E7E9ED]">47,231.28</span>
          </span>
          <span>
            Level <span className="text-[#E7E9ED]">1,481.75%</span>
          </span>
          <span className="ml-auto" style={{ color: UP }}>
            +649.48
          </span>
        </div>
      </div>
    </div>
  );
}
