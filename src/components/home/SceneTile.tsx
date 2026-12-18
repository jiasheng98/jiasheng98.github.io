"use client";

import { animate, useMotionValue, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { useContextLost } from "@/components/scroll-scene/hooks";

// WebGL only exists in the browser.
const DeskScene = dynamic(() => import("@/components/exploded/Scene"), { ssr: false });
const RaceScene = dynamic(() => import("@/components/keibago/RaceScene"), { ssr: false });

/**
 * A project's 3D scene, live, inside a homepage tile: the same scene and camera as its case
 * study, driven by a progress value instead of the page scroll. It rests on one view and, while
 * the tile is hovered, moves to another (the desk pushes in to the tablet; the race eases in closer
 * on the field). The poster shows until the scene has drawn, then the scene fades
 * in over it.
 *
 * On a phone the tile stays a still picture: several live scenes on one page are more graphics
 * memory than a phone will give, and the browser blanks them all. The same happens anywhere the
 * graphics context is lost.
 */
export function SceneTile({
  kind,
  rest,
  hover,
  hovered,
  poster,
  alt,
  onProgress,
  onReady,
}: {
  kind: "desk" | "race";
  /** Scene progress for the resting view, and for the hovered close-up. */
  rest: number;
  hover: number;
  hovered: boolean;
  poster: string;
  alt: string;
  onProgress?: (percent: number) => void;
  onReady?: () => void;
}) {
  const reduceMotion = useReducedMotion();
  const progress = useMotionValue(rest);
  const pointer = useRef({ dots: [], lines: [], order: { layer: -1, ids: [] } });
  const box = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  const [onScreen, setOnScreen] = useState(false);
  const handleReady = useCallback(() => {
    setReady(true);
    onReady?.();
  }, [onReady]);

  // Whether to run the scene at all: decided once the device is known, so a phone never starts it.
  const [mode, setMode] = useState<"live" | "still" | null>(null);
  const goStill = useCallback(() => {
    setMode("still");
    setReady(false);
    // The poster is the finished tile: let the page's loading screen go.
    onProgress?.(100);
    onReady?.();
  }, [onProgress, onReady]);
  useEffect(() => {
    const phone = window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the device is only known here
    if (phone) goStill();
    else setMode("live");
  }, [goStill]);
  useContextLost(box, goStill);

  useEffect(() => {
    if (reduceMotion) return;
    // The race tile's move is a slow push-in; the desk's is a quicker one on to the tablet.
    const controls = animate(progress, hovered ? hover : rest, {
      duration: kind === "race" ? 2.2 : 1.1,
      ease: kind === "race" ? [0.33, 0, 0.2, 1] : [0.6, 0, 0.2, 1],
    });
    return () => controls.stop();
  }, [hovered, hover, rest, progress, reduceMotion, kind]);

  // Only draw frames while the tile is on screen.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setOnScreen(entry.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={box} className="absolute inset-0">
      <Image
        src={poster}
        alt={alt}
        fill
        sizes="(min-width: 768px) 600px, 100vw"
        preload
        className="object-cover"
      />
      <div
        className={`absolute inset-0 transition-opacity duration-700 ease-out ${ready ? "opacity-100" : "opacity-0"}`}
      >
        {mode !== "live" ? null : kind === "race" ? (
          <RaceScene
            progress={progress}
            running={onScreen}
            onProgress={onProgress}
            onReady={handleReady}
          />
        ) : (
          <DeskScene
            progress={progress}
            active={-1}
            showLabels
            pointer={pointer}
            running={onScreen}
            onProgress={onProgress}
            onReady={handleReady}
          />
        )}
      </div>
    </div>
  );
}
