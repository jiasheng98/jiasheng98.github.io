"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Full-screen loading screen shown while the 3D desk loads: a hairline bar and a percentage that
 * only ever move forward. Rendered on the server so it is there from the first paint; fades out
 * once the scene reports it is ready, then unmounts. Scrolling is held until then.
 */
export function Loader({ progress, done }: { progress: number; done: boolean }) {
  const [gone, setGone] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const label = useRef<HTMLSpanElement>(null);
  const target = useRef(0);
  useEffect(() => {
    target.current = done ? 100 : progress;
  }, [done, progress]);

  // Ease the shown value toward the target every frame. Before the scene's code has even arrived
  // (target still 0), creep forward on a slowing curve so the screen never looks stalled.
  useEffect(() => {
    let shown = 0;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const creep = 24 * (1 - Math.exp(-(now - start) / 2500));
      const goal = Math.max(target.current, creep);
      shown += (goal - shown) * (goal >= 100 ? 0.18 : 0.08);
      if (goal >= 100 && shown > 99.5) shown = 100;
      if (bar.current) bar.current.style.transform = `scaleX(${shown / 100})`;
      if (label.current) label.current.textContent = String(Math.round(shown)).padStart(3, "0");
      if (shown >= 100) {
        setLeaving(true);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, []);

  // Hold the page still while loading, so nobody scrolls into a scene that isn't there yet.
  useEffect(() => {
    if (leaving) return;
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, [leaving]);

  if (gone) return null;
  return (
    <div
      id="site-loader"
      role="status"
      aria-live="polite"
      aria-label={leaving ? "Loaded" : "Loading"}
      onTransitionEnd={() => leaving && setGone(true)}
      className={`fixed inset-0 z-[100] flex items-center justify-center bg-[#0A0908] transition-opacity duration-700 ease-out motion-reduce:duration-200 ${
        leaving ? "pointer-events-none opacity-0" : "opacity-100"
      }`}
    >
      <noscript>
        <style>{"#site-loader{display:none}"}</style>
      </noscript>
      <div
        className={`w-[220px] transition duration-700 ease-out motion-reduce:transition-none ${
          leaving ? "-translate-y-1 opacity-0" : ""
        }`}
      >
        <div className="flex items-baseline justify-between text-[13px]">
          <span className="font-[family-name:var(--font-faculty)] text-[15px] text-white">
            Jia Sheng Yeap
          </span>
          <span
            ref={label}
            className="font-mono text-[11px] tracking-[0.15em] text-neutral-400 tabular-nums"
          >
            000
          </span>
        </div>
        <div className="mt-3 h-px overflow-hidden bg-white/10">
          <div
            ref={bar}
            // Inline transform only: Tailwind's scale-x-* sets the separate `scale` property, which
            // would stack with the transform written each frame and hold the bar at zero.
            style={{ transform: "scaleX(0)" }}
            className="h-full origin-left bg-linear-to-r from-white/40 to-white"
          />
        </div>
        <p className="mt-3 font-mono text-[11px] tracking-[0.22em] text-neutral-500 uppercase">
          Design &amp; engineering
        </p>
      </div>
    </div>
  );
}
