"use client";

import { animate, useMotionValue, useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

// WebGL only exists in the browser.
const Scene = dynamic(() => import("@/components/exploded/Scene"), { ssr: false });

/**
 * The GPTChart.ai desk, live, inside a homepage tile. It rests on a view of the desk and, while
 * the tile is hovered, the camera pushes in to the tablet: the same 3D scene and camera as the
 * case study, driven by a progress value instead of the page scroll. The poster shows until the
 * scene has drawn, then the scene fades in over it.
 */
export function SceneTile({
  rest,
  hover,
  hovered,
  poster,
  alt,
  onProgress,
  onReady,
}: {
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

  useEffect(() => {
    if (reduceMotion) return;
    const controls = animate(progress, hovered ? hover : rest, {
      duration: 1.1,
      ease: [0.6, 0, 0.2, 1],
    });
    return () => controls.stop();
  }, [hovered, hover, rest, progress, reduceMotion]);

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
        <Scene
          progress={progress}
          active={-1}
          showLabels
          pointer={pointer}
          running={onScreen}
          onProgress={onProgress}
          onReady={handleReady}
        />
      </div>
    </div>
  );
}
