"use client";

import { useEffect, useState } from "react";

/*
 * Shared by the scroll-driven 3D scenes at the top of each case study.
 */

/**
 * Stepped scrolling through a scene's stops (`snaps`, as progress through the section): inside the section, each wheel / trackpad
 * gesture, swipe or arrow key glides to the next stop. Built so impatient scrolling can't
 * fast-forward through the story:
 *  - a new gesture is recognised when the stream pauses, reverses, or accelerates again — the
 *    decaying momentum tail of a trackpad swipe is ignored, so one swipe moves one stop;
 *  - while a glide runs, more input in the same direction is ignored for most of it, and near
 *    the end at most one extra step is queued — so a burst of scrolling moves one stop at a
 *    time, never several;
 *  - reversing direction retargets at once, so going back never feels blocked;
 *  - glides are short and ease out, so each stop lands quickly.
 * Past the first or last stop the page scrolls freely.
 */
export function useStepScroll(
  ref: React.RefObject<HTMLElement | null>,
  enabled: boolean,
  snaps: readonly number[],
  /** Shortest glide between stops, ms: raise it where each step is a big camera move. */
  minDuration = 0,
) {
  useEffect(() => {
    const section = ref.current;
    if (!enabled || !section) return;

    let frame = 0;
    let target: number | null = null; // stop index the current glide is heading to
    let glideDir = 0;
    let glideStart = 0;
    let glideDuration = 0;
    let glideEnd = 0; // when the last glide settled
    let queued = 0; // one step (direction) to run when the current glide lands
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
      return snaps.map((p) => Math.round(top + p * dist));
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
    const glide = (index: number, dir: number) => {
      cancelAnimationFrame(frame);
      target = index;
      glideDir = dir;
      const to = stops()[index];
      const from = window.scrollY;
      const start = performance.now();
      // Pace by how much of the story the move covers: a step between neighbouring stops is
      // brisk; a long move across several beats of the story gets a little more time.
      const dist = section.offsetHeight - window.innerHeight;
      const covered = Math.abs(to - from) / Math.max(1, dist); // fraction of the timeline
      const long = covered > 0.15 || minDuration > 0;
      const duration = Math.max(
        minDuration,
        covered > 0.15 ? Math.min(2200, 1100 + covered * 3000) : 520 + covered * 1500,
      );
      glideStart = start;
      glideDuration = duration;
      const tick = (now: number) => {
        const t = Math.min(1, (now - start) / duration);
        const e = long
          ? t < 0.5
            ? 4 * t * t * t
            : 1 - (-2 * t + 2) ** 3 / 2 // ease-in-out: eases into the long move and out of it
          : 1 - (1 - t) ** 3; // ease-out: responds at once, lands quickly
        window.scrollTo(0, from + (to - from) * e);
        if (t < 1) {
          frame = requestAnimationFrame(tick);
          return;
        }
        target = null;
        glideDir = 0;
        glideEnd = now;
        if (queued) {
          const q = queued;
          queued = 0;
          if (engaged(q)) step(q);
        }
      };
      frame = requestAnimationFrame(tick);
    };
    const step = (dir: number) => {
      const now = performance.now();
      if (target !== null && dir === glideDir) {
        // Same direction mid-glide: ignore early input, queue one step late in the glide.
        const progress = (now - glideStart) / glideDuration;
        if (progress >= 0.6) queued = dir;
        return;
      }
      queued = 0;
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
      if (next !== target || target === null) glide(next, dir);
      lastStep = now;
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
      // Just landed: a lingering momentum tail shouldn't count as a fresh swipe.
      if (newGesture && target === null && now - glideEnd < 140) pending = false;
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
  }, [ref, enabled, snaps, minDuration]);
}

/** Eased scroll to an element (honouring its scroll-margin-top), then update the URL hash. */
export function glideTo(el: HTMLElement, instant: boolean | null) {
  const margin = parseFloat(getComputedStyle(el).scrollMarginTop) || 0;
  const to = el.getBoundingClientRect().top + window.scrollY - margin;
  const from = window.scrollY;
  const done = () => history.replaceState(null, "", `#${el.id}`);
  if (instant || Math.abs(to - from) < 2) {
    window.scrollTo(0, to);
    return done();
  }
  const duration = Math.min(1100, 600 + Math.abs(to - from) * 0.15);
  const start = performance.now();
  const tick = (now: number) => {
    const t = Math.min(1, (now - start) / duration);
    const e = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; // ease-in-out
    window.scrollTo(0, from + (to - from) * e);
    if (t < 1) requestAnimationFrame(tick);
    else done();
  };
  requestAnimationFrame(tick);
}

/** Phones get a caption instead of the index column. */
export function useCompact() {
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
export function useInView(ref: React.RefObject<HTMLElement | null>) {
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

/**
 * Calls `onLost` when a WebGL canvas inside `ref` loses its graphics context: how a phone says a
 * scene asked for more memory than it has. The browser then paints the canvas blank, so the
 * caller should take the scene away and show a still picture instead.
 */
export function useContextLost(ref: React.RefObject<HTMLElement | null>, onLost: () => void) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    // The event does not bubble, but it can be caught on the way down.
    el.addEventListener("webglcontextlost", onLost, true);
    return () => el.removeEventListener("webglcontextlost", onLost, true);
  }, [ref, onLost]);
}
