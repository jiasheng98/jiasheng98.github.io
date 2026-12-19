"use client";

import {
  AnimatePresence,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
} from "motion/react";
import { ArrowDown } from "lucide-react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { Loader } from "@/components/exploded/Loader";
import {
  glideTo,
  useCompact,
  useContextLost,
  useInView,
  useStepScroll,
} from "@/components/scroll-scene/hooks";

import { FIELD, READS } from "./field";
import { PANELS } from "./panels";
import { SNAPS, STEPS, STOPS, stopAt } from "./story";

// WebGL only exists in the browser; the course fades in once the scene has loaded.
const RaceScene = dynamic(() => import("./RaceScene"), { ssr: false });

const LAST = STOPS.length - 1;
const STEP = 1 / LAST;

/**
 * The whole first view, as one continuous scroll: a field of horses under one lamp in a dark studio, then one
 * camera position for each step a race takes through KeibaGo, and back out for the closing line.
 * The field never stops running; the scroll only moves the camera and the notes beside it.
 */
export function RaceView() {
  const sectionRef = useRef<HTMLElement>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ["start start", "end end"],
  });
  // Reduced motion: hold the opening view instead of flying the camera through the story.
  const frozen = useMotionValue(0);
  const progress = reduceMotion ? frozen : scrollYProgress;

  const [active, setActive] = useState(0);
  useMotionValueEvent(progress, "change", (v) => setActive(stopAt(v)));

  const headlineOpacity = useTransform(progress, [0, STEP * 0.4], [1, 0]);
  const headlineY = useTransform(progress, [0, STEP * 0.4], [0, -60]);
  const stepsOpacity = useTransform(
    progress,
    [STEP * 0.55, STEP * 0.9, 1 - STEP * 0.9, 1 - STEP * 0.55],
    [0, 1, 1, 0],
  );
  const outroOpacity = useTransform(progress, [1 - STEP * 0.4, 1 - STEP * 0.1], [0, 1]);
  const outroY = useTransform(progress, [1 - STEP * 0.4, 1 - STEP * 0.1], [24, 0]);

  const compact = useCompact();
  useStepScroll(sectionRef, !reduceMotion, SNAPS, 1250);
  const running = useInView(sectionRef);

  // Loading screen: real progress as the horses are built; revealed once the scene has drawn.
  // A safety net lifts it anyway if WebGL fails.
  const marks = useRef<(HTMLDivElement | null)[]>([]);
  const [loadPercent, setLoadPercent] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const onReady = useCallback(() => setLoaded(true), []);
  // If the device takes the graphics context away, the scene goes and the still picture under
  // it stays; the story and its panels carry on over that.
  const [lost, setLost] = useState(false);
  const onLost = useCallback(() => {
    setLost(true);
    setLoaded(true);
  }, []);
  useContextLost(sectionRef, onLost);
  useEffect(() => {
    const id = window.setTimeout(() => setLoaded(true), 15000);
    return () => window.clearTimeout(id);
  }, []);

  const stop = STOPS[active];
  const step = "title" in stop ? stop : null;
  const stepNumber = step ? STEPS.findIndex((s) => s.id === step.id) + 1 : 0;
  const Panel = step ? PANELS[step.id] : null;

  return (
    <section
      ref={sectionRef}
      aria-label="KeibaGo.ai: how the analysis and the betting bots work, step by step"
      style={{ height: reduceMotion ? "100svh" : `${STOPS.length * 110}vh` }}
      className="relative"
    >
      <Loader progress={loadPercent} done={loaded} />
      <div className="sticky top-0 h-svh overflow-clip bg-[#05070B]">
        <Image src="/work/keibago/tile.webp" alt="" fill sizes="100vw" className="object-cover" />
        {!lost && (
          <div className="absolute inset-0">
            <RaceScene
              progress={progress}
              running={running}
              onProgress={setLoadPercent}
              onReady={onReady}
              marks={marks}
            />
          </div>
        )}

        {/* A phone draws the scene without the effects pass, so its vignette is laid on here. */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(130%_75%_at_50%_45%,transparent_35%,rgba(0,0,0,0.72)_100%)] md:hidden"
        />

        {/* What the model reads off each runner at this step: a box that tracks the horse (the
            scene places it every frame) and a tag whose reading changes from step to step. */}
        <motion.div
          style={{ opacity: stepsOpacity }}
          className="pointer-events-none absolute inset-0 overflow-hidden"
          aria-hidden="true"
        >
          {!lost &&
            FIELD.map((runner, i) => {
              const read = step ? READS[step.id]?.(runner) : null;
              // Where a step singles runners out, the rest step back.
              const picks = step ? FIELD.some((r) => READS[step.id]?.(r).picked) : false;
              const quiet = picks && !read?.picked;
              return (
                <div
                  key={runner.number}
                  ref={(el) => {
                    marks.current[i] = el;
                  }}
                  className="absolute top-0 left-0 opacity-0 transition-opacity duration-200 will-change-transform"
                >
                  <div
                    className={`h-full w-full border transition-colors duration-300 ${
                      read?.picked
                        ? "border-emerald-300"
                        : quiet
                          ? "border-white/25"
                          : "border-white/70"
                    }`}
                  />
                  <span
                    className={`absolute bottom-full -left-px flex items-center gap-1.5 px-1.5 py-[3px] font-mono text-[9px] leading-none whitespace-nowrap transition-colors duration-300 md:text-[10.5px] ${
                      read?.picked
                        ? "bg-emerald-300 text-black"
                        : quiet
                          ? "bg-white/25 text-white/80"
                          : "bg-white text-black"
                    }`}
                  >
                    <span className="font-semibold tabular-nums">{runner.number}</span>
                    {read?.text && !quiet && <span>{compact ? read.short : read.text}</span>}
                  </span>
                </div>
              );
            })}
        </motion.div>

        {/* A soft dark fade at the top, so the headline reads over the dark above the field. */}
        <motion.div
          style={{ opacity: headlineOpacity }}
          className="pointer-events-none absolute inset-x-0 top-0 h-[66vh] bg-linear-to-b from-[#04060A]/95 via-[#04060A]/80 to-transparent"
          aria-hidden="true"
        />
        {/* Opening headline, over the wide shot of the course. */}
        <motion.div
          style={{ opacity: headlineOpacity, y: headlineY }}
          className="pointer-events-none absolute inset-x-0 top-[9vh] px-6 text-center"
        >
          <p className="flex items-center justify-center gap-4 text-[13px] [text-shadow:0_1px_12px_rgba(0,0,0,0.9)]">
            <span
              aria-hidden="true"
              className="h-px w-10 bg-linear-to-r from-transparent to-white/30"
            />
            <span className="font-mono text-[10px] tracking-[0.25em] text-neutral-400 uppercase">
              Case study
            </span>
            <span aria-hidden="true" className="h-3 w-px bg-white/20" />
            <span className="font-medium tracking-tight text-white">KeibaGo.ai</span>
            <span
              aria-hidden="true"
              className="h-px w-10 bg-linear-to-l from-transparent to-white/30"
            />
          </p>
          <h1 className="mx-auto mt-5 max-w-[20ch] bg-linear-to-b from-white to-neutral-400 bg-clip-text pb-[0.14em] font-[family-name:var(--font-faculty)] text-[clamp(32px,4.4vw,64px)] leading-[1.04] font-normal tracking-[-0.035em] text-transparent">
            An agentic system for horse racing.
          </h1>
          <p className="mx-auto mt-5 max-w-[54ch] text-sm leading-relaxed text-neutral-400 md:text-base">
            An AI analyst for Japanese horse racing, and the betting bots built on it. I designed it
            and wrote all of the code.
          </p>
          <dl className="mx-auto mt-8 flex flex-wrap items-baseline justify-center gap-y-3 text-[13px] [text-shadow:0_1px_12px_rgba(0,0,0,0.9)] md:text-sm">
            {(
              [
                ["Role", "Design & engineering"],
                ["Scope", "Analysis service and bots"],
                ["Timeline", "2025 to now"],
              ] as const
            ).map(([term, value], i) => (
              <div
                key={term}
                className={`flex items-baseline gap-3 px-6 ${i > 0 ? "md:border-l md:border-white/15" : ""}`}
              >
                <dt className="font-mono text-[10px] tracking-[0.22em] text-neutral-400 uppercase">
                  {term}
                </dt>
                <dd className="text-neutral-100">{value}</dd>
              </div>
            ))}
          </dl>
        </motion.div>
        <motion.div
          style={{ opacity: headlineOpacity }}
          className="pointer-events-none absolute bottom-8 left-6 flex flex-col items-start gap-3 font-mono text-[11px] tracking-[0.25em] text-neutral-500 uppercase md:left-10"
          aria-hidden="true"
        >
          Scroll
          <span className="h-10 w-px bg-linear-to-b from-neutral-500 to-transparent" />
        </motion.div>

        {/* Closing line, back at the wide shot: who made it, and where to read more. */}
        <motion.div
          style={{ opacity: outroOpacity }}
          className="pointer-events-none absolute inset-x-0 top-0 h-[66vh] bg-linear-to-b from-[#04060A]/95 via-[#04060A]/80 to-transparent"
          aria-hidden="true"
        />
        <motion.div
          style={{ opacity: outroOpacity, y: outroY }}
          className="pointer-events-none absolute inset-x-0 top-[12vh] px-6 text-center"
        >
          <p className="font-mono text-[10px] tracking-[0.25em] text-neutral-400 uppercase">
            Design &amp; engineering
          </p>
          <p className="mx-auto mt-4 max-w-[22ch] bg-linear-to-b from-white to-neutral-400 bg-clip-text pb-[0.14em] font-[family-name:var(--font-faculty)] text-[clamp(28px,3.6vw,52px)] leading-[1.06] font-normal tracking-[-0.03em] text-transparent">
            From race card to placed bet.
          </p>
          <a
            href="#case-study"
            onClick={(e) => {
              const el = document.getElementById("case-study");
              if (!el || e.metaKey || e.ctrlKey || e.shiftKey) return;
              e.preventDefault();
              glideTo(el, reduceMotion);
            }}
            className="pointer-events-auto mt-7 inline-flex items-center gap-1.5 text-[13px] text-neutral-300 underline decoration-white/25 underline-offset-4 transition hover:text-white hover:decoration-white/60"
          >
            Read the case study
            <ArrowDown aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          </a>
        </motion.div>

        {/* The step in focus: number, title and its story bottom-left. */}
        <motion.div
          style={{ opacity: stepsOpacity }}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[62%] bg-linear-to-t from-[#04060A]/95 via-[#04060A]/70 to-transparent md:hidden"
          aria-hidden="true"
        />
        <motion.div
          style={{ opacity: stepsOpacity }}
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_62%_at_0%_100%,rgba(4,6,10,0.96),rgba(4,6,10,0.72)_45%,transparent_78%)]"
          aria-hidden="true"
        />
        <motion.div
          style={{ opacity: stepsOpacity }}
          className="pointer-events-none absolute inset-x-6 bottom-10 md:right-auto md:bottom-14 md:left-12 md:w-[440px]"
          aria-live="polite"
        >
          <AnimatePresence mode="wait">
            {step && (
              <motion.div
                key={step.id}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, transition: { duration: 0.2 } }}
                transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              >
                <p className="font-mono text-[11px] tracking-[0.25em] text-neutral-500 uppercase">
                  {String(stepNumber).padStart(2, "0")} / {String(STEPS.length).padStart(2, "0")}
                </p>
                <h2 className="mt-3 font-[family-name:var(--font-faculty)] text-3xl font-normal tracking-tight text-white md:text-5xl">
                  {step.title}
                </h2>
                <p className="mt-2 text-base text-neutral-300 md:text-lg">{step.blurb}</p>
                <p className="mt-4 text-sm leading-relaxed text-neutral-400">{step.body}</p>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>

        {/* The working behind the step (wide screens): a panel on the right. */}
        {!compact && (
          <motion.div style={{ opacity: stepsOpacity }} className="pointer-events-none">
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-[40vw] bg-linear-to-l from-[#04060A]/85 via-[#04060A]/45 to-transparent"
            />
            <AnimatePresence mode="wait">
              {Panel && step && (
                <motion.div
                  key={step.id}
                  initial={{ opacity: 0, x: 16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, transition: { duration: 0.2 } }}
                  transition={{ duration: 0.6, delay: 0.15, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute top-1/2 right-[4vw] w-[min(430px,36vw)] -translate-y-1/2"
                >
                  <Panel />
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </div>
    </section>
  );
}
