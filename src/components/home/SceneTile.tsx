"use client";

import { animate, useMotionValue, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { useContextLost } from "@/components/scroll-scene/hooks";

import type { StudioKind } from "./StudioScene";

// WebGL only exists in the browser.
const DeskScene = dynamic(() => import("@/components/exploded/Scene"), { ssr: false });
const RaceScene = dynamic(() => import("@/components/keibago/RaceScene"), { ssr: false });
const StudioScene = dynamic(() => import("./StudioScene"), { ssr: false });

/**
 * A project's 3D scene, live, inside a homepage tile: the same scene and camera as its case
 * study, driven by a progress value instead of the page scroll. It rests on one view and, while
 * the tile is hovered, moves to another (the desk pushes in to the tablet; the race eases in closer
 * on the field). The poster shows until the scene has drawn, then the scene fades
 * in over it.
 *
 * The scene runs only while `enabled`: on a phone the gallery lets one tile run at a time, since
 * several live scenes at once are more graphics memory than a phone will give. If the graphics
 * context is lost anyway, the tile stays on its poster.
 */
export function SceneTile({
  kind,
  enabled,
  rest,
  hover,
  hovered,
  poster,
  alt,
  onProgress,
  onReady,
}: {
  kind: "desk" | "race" | StudioKind;
  /** Whether the scene may run now. A phone runs one tile's scene at a time. */
  enabled: boolean;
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

  // If the device takes the graphics context away, the tile goes back to its poster for good.
  const [lost, setLost] = useState(false);
  const live = enabled && !lost;
  const liveNow = useRef(live);
  useEffect(() => {
    liveNow.current = live;
    // The poster is all there is while the scene is away.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- follows the scene coming and going
    if (!live) setReady(false);
  }, [live]);
  const onLost = useCallback(() => {
    // A scene being put away on purpose loses its context too: that is not a failure.
    if (!liveNow.current) return;
    setLost(true);
    onProgress?.(100);
    onReady?.();
  }, [onProgress, onReady]);
  useContextLost(box, onLost);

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
        {!live ? null : kind !== "desk" && kind !== "race" ? (
          <StudioScene
            kind={kind}
            progress={progress}
            running={onScreen}
            onProgress={onProgress}
            onReady={handleReady}
          />
        ) : kind === "race" ? (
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
