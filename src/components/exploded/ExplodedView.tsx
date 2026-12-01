"use client";

import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { site } from "@/lib/site";

import { LAYERS } from "./layers";
import { activeAt, N, TL } from "./timeline";

// WebGL only exists in the browser; the room fades in once the scene has loaded.
const Scene = dynamic(() => import("./Scene"), { ssr: false });

/**
 * The whole first view, as one continuous scroll: a wide shot of a desk with the tablet on it,
 * a push in to the screen, the teardown, and a pull back out to the desk for the closing line.
 */
export function ExplodedView() {
  const sectionRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  // Reduced motion: hold the fully exploded, indexed view instead of animating through it.
  const frozen = useMotionValue(TL.steps[1] - 0.01);
  const progress = reduceMotion ? frozen : scrollYProgress;

  const [active, setActive] = useState(-1);
  useMotionValueEvent(progress, "change", (v) => setActive(activeAt(v)));

  const headlineOpacity = useTransform(progress, [...TL.intro], [1, 0]);
  const headlineY = useTransform(progress, [...TL.intro], [0, -60]);
  const indexOpacity = useTransform(
    progress,
    [TL.labels[0], TL.labels[1], TL.reassemble[0], TL.reassemble[1]],
    [0, 1, 1, 0],
  );
  const outroOpacity = useTransform(progress, [...TL.outro], [0, 1]);
  const outroY = useTransform(progress, [...TL.outro], [40, 0]);
  const outroPointer = useTransform(outroOpacity, (o) => (o > 0.8 ? "auto" : "none"));

  const compact = useCompact();
  const running = useInView(sectionRef);

  // Leader line: the scene moves its far end onto the focused layer every frame; here we pin
  // its near end to the active entry in the index.
  const pointer = useRef<{ dot: HTMLDivElement | null; line: SVGLineElement | null }>({
    dot: null,
    line: null,
  });
  const rows = useRef<(HTMLLIElement | null)[]>([]);
  useLayoutEffect(() => {
    const anchor = () => {
      const line = pointer.current.line;
      const row = active === -1 ? null : rows.current[active];
      if (!line || !row) return;
      const r = row.getBoundingClientRect();
      line.setAttribute("x1", String(r.left - 12));
      line.setAttribute("y1", String(r.top + 16));
    };
    anchor();
    window.addEventListener("resize", anchor);
    return () => window.removeEventListener("resize", anchor);
  }, [active]);

  return (
    <section
      ref={sectionRef}
      aria-label="GPTChart.ai, taken apart layer by layer"
      style={{ height: reduceMotion ? "100vh" : `${N * 170}vh` }}
      className="relative"
    >
      <div className="sticky top-0 h-screen overflow-clip bg-[#0A0908]">
        <div className="absolute inset-0">
          <Scene
            progress={progress}
            active={active}
            showLabels={!compact}
            pointer={pointer}
            running={running}
          />
        </div>

        {/* A soft dark fade at the top, so the headline reads over the city. */}
        <motion.div
          style={{ opacity: headlineOpacity }}
          className="pointer-events-none absolute inset-x-0 top-0 h-[42vh] bg-linear-to-b from-[#05070C]/85 via-[#05070C]/45 to-transparent"
          aria-hidden="true"
        />
        {/* Opening headline, over the wide shot of the desk. */}
        <motion.div
          style={{ opacity: headlineOpacity, y: headlineY }}
          className="pointer-events-none absolute inset-x-0 top-[9vh] px-6 text-center"
        >
          <h1 className="mx-auto max-w-[20ch] bg-linear-to-b from-white to-neutral-400 bg-clip-text text-[clamp(32px,4.4vw,64px)] leading-[1.04] font-semibold tracking-[-0.035em] text-transparent">
            Designed and built, end to end.
          </h1>
          <p className="mx-auto mt-5 max-w-[46ch] text-sm text-neutral-400 md:text-base">
            A look inside GPTChart.ai, the AI trading tool I founded, designed and coded. Scroll to
            explore.
          </p>
        </motion.div>
        <motion.div
          style={{ opacity: headlineOpacity }}
          className="pointer-events-none absolute bottom-8 left-6 flex flex-col items-start gap-3 font-mono text-[11px] tracking-[0.25em] text-neutral-500 uppercase md:left-10"
          aria-hidden="true"
        >
          Scroll
          <span className="h-10 w-px bg-linear-to-b from-neutral-500 to-transparent" />
        </motion.div>

        {/* Layer index (wide screens), with a leader line to the layer in focus. */}
        {!compact && (
          <>
            <motion.aside
              style={{ opacity: indexOpacity }}
              className="pointer-events-none absolute top-1/2 right-[5vw] w-[300px] -translate-y-1/2"
              aria-label="Layers"
            >
              <p className="mb-6 font-mono text-[11px] tracking-[0.2em] text-neutral-500 uppercase">
                GPTChart.ai — the stack
              </p>
              <ol className="border-l border-white/10">
                {LAYERS.map((layer, i) => {
                  const on = i === active;
                  return (
                    <li
                      key={layer.id}
                      ref={(el) => {
                        rows.current[i] = el;
                      }}
                      className="relative py-2.5 pl-5"
                      aria-current={on ? "step" : undefined}
                    >
                      <span
                        className={`absolute top-0 -left-px h-full w-px transition-colors duration-500 ${on ? "bg-white" : "bg-transparent"}`}
                      />
                      <div className="flex items-baseline gap-3">
                        <span className="w-5 font-mono text-[11px] text-neutral-500">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span
                          className={
                            on
                              ? "text-2xl font-semibold tracking-tight text-white"
                              : "text-sm text-neutral-500"
                          }
                        >
                          {layer.title}
                        </span>
                      </div>
                      {on && (
                        <p className="mt-2 pl-8 text-sm leading-relaxed text-neutral-400">
                          {layer.blurb}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ol>
            </motion.aside>

            <motion.div
              animate={{ opacity: active === -1 ? 0 : 1 }}
              transition={{ duration: 0.4 }}
              className="pointer-events-none absolute inset-0"
              aria-hidden="true"
            >
              <svg className="absolute inset-0 h-full w-full">
                <line
                  ref={(el) => {
                    pointer.current.line = el;
                  }}
                  stroke="rgba(255,255,255,0.35)"
                  strokeWidth={1}
                />
              </svg>
              <div
                ref={(el) => {
                  pointer.current.dot = el;
                }}
                className="absolute top-0 left-0 -mt-1 -ml-1 h-2 w-2 rounded-full bg-white shadow-[0_0_0_4px_rgba(255,255,255,0.15)]"
              />
            </motion.div>
          </>
        )}

        {/* Phones: the focused layer as a caption. */}
        {compact && (
          <motion.div
            animate={{ opacity: active === -1 ? 0 : 1 }}
            className="pointer-events-none absolute inset-x-6 bottom-10 text-center"
            aria-hidden="true"
          >
            <p className="font-mono text-[11px] text-neutral-500">
              {active === -1
                ? ""
                : `${String(active + 1).padStart(2, "0")} / ${String(N).padStart(2, "0")}`}
            </p>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-white">
              {active === -1 ? "" : LAYERS[active].title}
            </p>
            <p className="mt-1 text-sm text-neutral-400">
              {active === -1 ? "" : LAYERS[active].blurb}
            </p>
          </motion.div>
        )}

        <motion.div
          style={{ opacity: outroOpacity }}
          className="pointer-events-none absolute inset-x-0 top-0 h-[46vh] bg-linear-to-b from-[#05070C]/85 via-[#05070C]/45 to-transparent"
          aria-hidden="true"
        />
        {/* Closing statement, back over the wide shot. */}
        <motion.div
          style={{ opacity: outroOpacity, y: outroY, pointerEvents: outroPointer }}
          className="absolute inset-x-0 top-[13vh] px-6 text-center"
        >
          <p className="font-mono text-[11px] tracking-[0.25em] text-neutral-500 uppercase">
            The whole stack
          </p>
          <h2 className="mx-auto mt-5 max-w-[16ch] bg-linear-to-b from-white to-neutral-400 bg-clip-text text-[clamp(28px,3.8vw,56px)] leading-[1.05] font-semibold tracking-[-0.03em] text-transparent">
            From first idea to shipped code.
          </h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3 text-sm">
            <a
              href="https://gptchart.ai"
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-full bg-[#ECECEC] px-6 py-3 font-medium text-black transition hover:bg-white"
            >
              Visit GPTChart.ai ↗
            </a>
            {site.email && (
              <a
                href={`mailto:${site.email}`}
                className="rounded-full border border-white/20 px-6 py-3 text-neutral-200 transition hover:border-white/60"
              >
                Get in touch
              </a>
            )}
          </div>
        </motion.div>
      </div>
    </section>
  );
}

/** Phones get a caption instead of the index column. */
function useCompact() {
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = () => setCompact(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);
  return compact;
}

/** Only render WebGL frames while the section is on screen. */
function useInView(ref: React.RefObject<HTMLElement | null>) {
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      rootMargin: "200px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [ref]);
  return inView;
}
