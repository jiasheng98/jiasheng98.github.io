"use client";

import {
  motion,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
  useTransform,
  type MotionValue,
} from "motion/react";
import { ArrowDown } from "lucide-react";
import dynamic from "next/dynamic";
import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { LAYERS } from "./layers";
import { activeAt, N, SHOWCASE, SNAPS, TL } from "./timeline";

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

  const compact = useCompact();
  useStepScroll(sectionRef, !reduceMotion);
  const running = useInView(sectionRef);

  // Annotation leader lines: the scene moves each line's far end (and dot) onto the element it
  // explains every frame; here we pin the near end to its callout.
  const pointer = useRef<{
    dots: (HTMLDivElement | null)[];
    lines: (SVGLineElement | null)[];
    order: { layer: number; ids: number[] };
  }>({ dots: [], lines: [], order: { layer: -1, ids: [] } });
  const callouts = useRef<(HTMLDivElement | null)[]>([]);
  // Callouts are listed top-to-bottom in the order their anchors will appear once the camera
  // arrives (the scene works this out the moment a layer comes into focus), so leader lines never
  // cross and nothing reshuffles while the camera eases.
  const [order, setOrder] = useState<{ layer: number; ids: number[] }>({ layer: -1, ids: [] });
  useEffect(() => {
    if (active === -1) return;
    const id = window.setInterval(() => {
      const next = pointer.current.order;
      if (next.layer !== active) return;
      setOrder(next);
      window.clearInterval(id);
    }, 50);
    return () => window.clearInterval(id);
  }, [active]);
  const ordered = order.layer === active;
  const slot = (j: number) => (ordered ? order.ids.indexOf(j) : j);
  useLayoutEffect(() => {
    const anchor = () => {
      callouts.current.forEach((el, j) => {
        const line = pointer.current.lines[j];
        if (!el || !line) return;
        const r = el.getBoundingClientRect();
        line.setAttribute("x1", String(r.left));
        line.setAttribute("y1", String(r.top + 13));
      });
    };
    anchor();
    window.addEventListener("resize", anchor);
    return () => window.removeEventListener("resize", anchor);
  }, [active, ordered]);
  const layer = active === -1 ? null : LAYERS[active];

  return (
    <section
      ref={sectionRef}
      aria-label="GPTChart.ai, taken apart layer by layer"
      style={{ height: reduceMotion ? "100vh" : `${N * 200}vh` }}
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
          className="pointer-events-none absolute inset-x-0 top-0 h-[62vh] bg-linear-to-b from-[#05070C]/90 via-[#05070C]/70 to-transparent"
          aria-hidden="true"
        />
        {/* Opening headline, over the wide shot of the desk. */}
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
            <span className="font-medium tracking-tight text-white">GPTChart.ai</span>
            <span
              aria-hidden="true"
              className="h-px w-10 bg-linear-to-l from-transparent to-white/30"
            />
          </p>
          <h1 className="mx-auto mt-5 max-w-[20ch] bg-linear-to-b from-white to-neutral-400 bg-clip-text text-[clamp(32px,4.4vw,64px)] leading-[1.04] font-semibold tracking-[-0.035em] text-transparent">
            A calmer way to read the market.
          </h1>
          <p className="mx-auto mt-5 max-w-[52ch] text-sm leading-relaxed text-neutral-400 md:text-base">
            An AI trading workspace for crypto, forex and stocks — taken from first research to a
            shipped product, one layer at a time.
          </p>
          <dl className="mx-auto mt-8 flex flex-wrap items-baseline justify-center gap-y-3 text-[13px] [text-shadow:0_1px_12px_rgba(0,0,0,0.9)] md:text-sm">
            {(
              [
                ["Role", "Founder & product designer"],
                ["Scope", "Strategy to front-end"],
                ["Timeline", "2025 — present"],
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
          <a
            href="#case-study"
            className="pointer-events-auto mt-8 inline-flex items-center gap-1.5 text-[13px] text-neutral-400 underline decoration-white/20 underline-offset-4 transition hover:text-white hover:decoration-white/60"
          >
            Skip to the full story
            <ArrowDown aria-hidden="true" className="size-3.5" strokeWidth={1.75} />
          </a>
        </motion.div>
        <motion.div
          style={{ opacity: headlineOpacity }}
          className="pointer-events-none absolute bottom-8 left-6 flex flex-col items-start gap-3 font-mono text-[11px] tracking-[0.25em] text-neutral-500 uppercase md:left-10"
          aria-hidden="true"
        >
          Scroll
          <span className="h-10 w-px bg-linear-to-b from-neutral-500 to-transparent" />
        </motion.div>

        {/* Showcase captions, one per close-up of the live screen. */}
        {SHOWCASE.filter((shot) => shot.text).map((shot) => (
          <ShowcaseCaption key={shot.p} progress={progress} at={shot.p} kicker={shot.kicker}>
            {shot.text}
          </ShowcaseCaption>
        ))}

        {/* Case study for the layer in focus: title and story bottom-left. */}
        <motion.div
          style={{ opacity: indexOpacity }}
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_60%_at_0%_100%,rgba(7,8,11,0.92),rgba(7,8,11,0.55)_45%,transparent_75%)]"
          aria-hidden="true"
        />
        <motion.div
          style={{ opacity: indexOpacity }}
          className="pointer-events-none absolute inset-x-6 bottom-10 md:right-auto md:bottom-14 md:left-12 md:w-[440px]"
          aria-live="polite"
        >
          {layer && (
            <motion.div
              key={layer.id}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
              <p className="font-mono text-[11px] tracking-[0.25em] text-neutral-500 uppercase">
                {String(active + 1).padStart(2, "0")} / {String(N).padStart(2, "0")}
              </p>
              <h2 className="mt-3 text-3xl font-semibold tracking-tight text-white md:text-5xl">
                {layer.title}
              </h2>
              <p className="mt-2 text-base text-neutral-300 md:text-lg">{layer.blurb}</p>
              <dl className="mt-6 hidden space-y-4 md:block">
                {(
                  [
                    ["Challenge", layer.challenge],
                    ["Approach", layer.approach],
                  ] as const
                ).map(([term, text]) => (
                  <div key={term} className="grid grid-cols-[88px_1fr] gap-4">
                    <dt className="pt-0.5 font-mono text-[11px] tracking-[0.2em] text-neutral-500 uppercase">
                      {term}
                    </dt>
                    <dd className="text-sm leading-relaxed text-neutral-400">{text}</dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-sm leading-relaxed text-neutral-400 md:hidden">
                {layer.approach}
              </p>
            </motion.div>
          )}
        </motion.div>

        {/* Annotations (wide screens): each decision, with a leader line to its element. */}
        {!compact && layer && (
          <motion.div
            key={layer.id}
            initial={{ opacity: 0 }}
            animate={{ opacity: ordered ? 1 : 0 }}
            transition={{ duration: 0.35 }}
            className="pointer-events-none absolute inset-0"
          >
            {/* A soft shade on the right so the notes read over the scene. */}
            <div
              aria-hidden="true"
              className="absolute inset-y-0 right-0 w-[42vw] bg-linear-to-l from-[#07080B]/90 via-[#07080B]/55 to-transparent"
            />
            <svg className="absolute inset-0 h-full w-full" aria-hidden="true">
              {layer.notes.map((note, j) => (
                <line
                  key={note.label}
                  ref={(el) => {
                    pointer.current.lines[j] = el;
                  }}
                  stroke="rgba(255,255,255,0.4)"
                  strokeWidth={1}
                />
              ))}
            </svg>
            {layer.notes.map((note, j) => (
              <div
                key={note.label}
                ref={(el) => {
                  pointer.current.dots[j] = el;
                }}
                aria-hidden="true"
                className="absolute top-0 left-0 -mt-[5px] -ml-[5px] h-2.5 w-2.5 rounded-full border border-white bg-[#07080B] shadow-[0_0_0_4px_rgba(255,255,255,0.12)]"
              />
            ))}
            <ol className="absolute top-1/2 right-[4vw] flex w-[300px] -translate-y-1/2 flex-col gap-10">
              {layer.notes.map((note, j) => (
                <li key={note.label} style={{ order: slot(j) }}>
                  <div
                    ref={(el) => {
                      callouts.current[j] = el;
                    }}
                    className="grid grid-cols-[26px_1fr] gap-x-3 border-l border-white/25 pl-5"
                  >
                    <span className="pt-[5px] font-mono text-[11px] text-neutral-500 tabular-nums">
                      {String(slot(j) + 1).padStart(2, "0")}
                    </span>
                    <div>
                      <p className="text-[17px] font-medium tracking-tight text-white">
                        {note.label}
                      </p>
                      <p className="mt-1.5 text-sm leading-relaxed text-neutral-400">{note.text}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          </motion.div>
        )}
      </div>
    </section>
  );
}

/** A caption that fades in while the scroll rests at one showcase shot. */
function ShowcaseCaption({
  progress,
  at,
  kicker,
  children,
}: {
  progress: MotionValue<number>;
  at: number;
  kicker: string;
  children: React.ReactNode;
}) {
  const opacity = useTransform(
    progress,
    [at - 0.03, at - 0.008, at + 0.008, at + 0.03],
    [0, 1, 1, 0],
  );
  const y = useTransform(progress, [at - 0.03, at - 0.008], [16, 0]);
  return (
    <>
      <motion.div
        style={{ opacity }}
        className="pointer-events-none absolute inset-y-0 left-0 w-[52vw] bg-linear-to-r from-[#07080B]/85 via-[#07080B]/40 to-transparent"
        aria-hidden="true"
      />
      <motion.div
        style={{ opacity, y }}
        className="pointer-events-none absolute bottom-12 left-6 max-w-[34ch] md:left-12"
      >
        {kicker && (
          <p className="mb-3 font-mono text-[11px] tracking-[0.25em] text-neutral-400 uppercase">
            {kicker}
          </p>
        )}
        <p className="text-2xl leading-snug font-medium tracking-tight text-white md:text-3xl">
          {children}
        </p>
      </motion.div>
    </>
  );
}

/**
 * Stepped scrolling through the stops (SNAPS): inside the section, each wheel / trackpad
 * gesture, swipe or arrow key glides to the next stop. Built for trackpads, whose single swipe
 * fires a long stream of decaying "momentum" wheel events:
 *  - a new gesture is recognised when the stream pauses, reverses, or accelerates again — the
 *    decaying tail of the last swipe is ignored, so one swipe moves exactly one stop;
 *  - a new gesture can start while a glide is still running: it retargets from where the glide
 *    was heading, so quick consecutive swipes move quickly and never feel blocked.
 * Past the last stop the page scrolls freely.
 */
function useStepScroll(ref: React.RefObject<HTMLElement | null>, enabled: boolean) {
  useEffect(() => {
    const section = ref.current;
    if (!enabled || !section) return;

    let frame = 0;
    let target: number | null = null; // stop index the current glide is heading to
    let lastWheel = 0;
    let lastAbs = 0;
    let lastDir = 0;
    let lastStep = 0;
    let pending = false; // a gesture has started but not yet stepped
    let travel = 0; // its accumulated movement
    let peak = 0; // its largest delta so far
    let touchY: number | null = null;

    const stops = () => {
      const top = section.getBoundingClientRect().top + window.scrollY;
      const dist = section.offsetHeight - window.innerHeight;
      return SNAPS.map((p) => Math.round(top + p * dist));
    };
    /** Inside the stepped range, and not trying to leave it past either end. */
    const engaged = (dir: number) => {
      const s = stops();
      const y = window.scrollY;
      if (y < s[0] - 2 || y > s[s.length - 1] + 2) return false;
      const from = target ?? nearest(s, y);
      if (dir > 0 && from >= s.length - 1 && y >= s[s.length - 1] - 2) return false;
      if (dir < 0 && from <= 0 && y <= s[0] + 2) return false;
      return true;
    };
    const nearest = (s: number[], y: number) => {
      let best = 0;
      s.forEach((v, i) => {
        if (Math.abs(v - y) < Math.abs(s[best] - y)) best = i;
      });
      return best;
    };
    const glide = (index: number) => {
      cancelAnimationFrame(frame);
      target = index;
      const to = stops()[index];
      const from = window.scrollY;
      const start = performance.now();
      // Pace by how much of the story the move covers: a step between neighbouring stops is
      // quick; the long move from the agent close-up into the teardown (tilt, glass, parts,
      // separation) gets a slow, cinematic glide.
      const dist = section.offsetHeight - window.innerHeight;
      const covered = Math.abs(to - from) / Math.max(1, dist); // fraction of the timeline
      const long = covered > 0.15;
      const duration = long ? Math.min(4200, 1400 + covered * 7500) : 900 + covered * 4000;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const e = long
          ? t < 0.5
            ? 4 * t * t * t
            : 1 - (-2 * t + 2) ** 3 / 2 // ease-in-out: eases into the teardown and out of it
          : 1 - (1 - t) ** 4; // ease-out: responds at once, settles gently
        window.scrollTo(0, from + (to - from) * e);
        if (t < 1) frame = requestAnimationFrame(tick);
        else target = null;
      };
      frame = requestAnimationFrame(tick);
    };
    const step = (dir: number) => {
      const s = stops();
      const y = window.scrollY;
      let from = target;
      if (from === null) {
        // Not gliding: start from the stop we're at, or the one just behind us.
        const at = nearest(s, y);
        from =
          Math.abs(s[at] - y) < 4
            ? at
            : dir > 0
              ? s.filter((v) => v < y).length - 1
              : s.filter((v) => v <= y).length;
      }
      const next = Math.max(0, Math.min(s.length - 1, from + dir));
      if (next !== target || target === null) glide(next);
      lastStep = performance.now();
    };

    const onWheel = (e: WheelEvent) => {
      const dir = Math.sign(e.deltaY);
      if (!dir || !engaged(dir)) return;
      e.preventDefault();
      const now = performance.now();
      const abs = Math.abs(e.deltaY);
      const newGesture =
        now - lastWheel > 160 || // the stream paused
        dir !== lastDir || // reversed
        // accelerated again, after this gesture's momentum had already faded
        (abs > lastAbs * 1.6 && abs > 10 && lastAbs < peak * 0.5 && now - lastStep > 280);
      lastWheel = now;
      lastAbs = abs;
      lastDir = dir;
      // Trackpad swipes start with tiny deltas (1–2 px): arm on the gesture's start, then step
      // once it has built up a little movement — exactly once per gesture.
      if (newGesture) {
        pending = true;
        travel = 0;
        peak = 0;
      }
      peak = Math.max(peak, abs);
      if (pending) {
        travel += abs;
        if (travel >= 6) {
          pending = false;
          step(dir);
        }
      }
    };
    const onKey = (e: KeyboardEvent) => {
      const down = ["ArrowDown", "PageDown", " "].includes(e.key) && !e.shiftKey;
      const up = ["ArrowUp", "PageUp"].includes(e.key) || (e.key === " " && e.shiftKey);
      const dir = down ? 1 : up ? -1 : 0;
      if (!dir || !engaged(dir)) return;
      e.preventDefault();
      step(dir);
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0].clientY;
    };
    const onTouchMove = (e: TouchEvent) => {
      if (touchY === null) return;
      const dir = Math.sign(touchY - e.touches[0].clientY);
      if (dir && engaged(dir)) e.preventDefault();
    };
    const onTouchEnd = (e: TouchEvent) => {
      if (touchY === null) return;
      const dy = touchY - e.changedTouches[0].clientY;
      touchY = null;
      const dir = Math.sign(dy);
      if (Math.abs(dy) > 30 && engaged(dir)) step(dir);
    };

    window.addEventListener("wheel", onWheel, { passive: false });
    window.addEventListener("keydown", onKey);
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: false });
    window.addEventListener("touchend", onTouchEnd);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
    };
  }, [ref, enabled]);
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
