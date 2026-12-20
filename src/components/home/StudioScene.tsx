"use client";

import { Environment } from "@react-three/drei";
import { Canvas, useFrame } from "@react-three/fiber";
import {
  Bloom,
  DepthOfField,
  EffectComposer,
  N8AO,
  Noise,
  Vignette,
} from "@react-three/postprocessing";
import type { MotionValue } from "motion/react";
import { Suspense, useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";

import { useLoading } from "@/components/scroll-scene/loading";

import { Battlestation, BATTLESTATION_SHOT } from "./studio/Battlestation";
import { Flatlay, FLATLAY_SHOT } from "./studio/Flatlay";
import type { V3 } from "./studio/kit";
import { Showroom, SHOWROOM_SHOT } from "./studio/Showroom";

/*
 * The live scenes behind three of the homepage tiles, made and finished the way the GPTChart desk
 * is: lit by the same photo studio, with ambient occlusion, depth of field, a little bloom, a
 * vignette and grain. Each is its own shot of its project (see ./studio):
 *
 * - showroom (Steelcase): five chairs, one per market, in a row on a showroom floor.
 * - battlestation (TTRacing): over the shoulder of a racing chair in a gaming room at night.
 * - flatlay (the continuity planner): from above, a desk in morning light with the plan and a kit.
 *
 * Each moves a little on its own; `progress` (0 at rest, 1 hovered) moves its camera to a second
 * view.
 */

export type StudioKind = "showroom" | "battlestation" | "flatlay";

type Shot = {
  rest: { eye: V3; look: V3; fov: number };
  hover: { eye: V3; look: V3; fov: number };
  focus: { rest: V3; hover: V3; range: number };
  sway: number;
  exposure: number;
  environment: number;
};

const SHOTS: Record<StudioKind, Shot> = {
  showroom: SHOWROOM_SHOT,
  battlestation: BATTLESTATION_SHOT,
  flatlay: FLATLAY_SHOT,
};

const HDRI_URL = "/scene/hdri/brown_photostudio_02_1k.hdr";

if (typeof window !== "undefined") RectAreaLightUniformsLib.init();

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

type SceneProps = {
  kind: StudioKind;
  /** 0 at rest, 1 while the tile is hovered. */
  progress: MotionValue<number>;
  running: boolean;
  onProgress?: (percent: number) => void;
  onReady?: () => void;
};

export default function StudioScene({ kind, progress, running, onProgress, onReady }: SceneProps) {
  const shot = SHOTS[kind];
  return (
    <Canvas
      dpr={[1, 2]}
      frameloop={running ? "always" : "never"}
      shadows
      camera={{ fov: shot.rest.fov, near: 0.03, far: 40, position: shot.rest.eye }}
      gl={{ antialias: true, toneMappingExposure: shot.exposure }}
      aria-hidden="true"
    >
      <color attach="background" args={["#0A0908"]} />
      <Environment files={HDRI_URL} environmentIntensity={shot.environment} />
      <LoadReporter onProgress={onProgress} />
      <Suspense fallback={null}>
        <Rig shot={shot} progress={progress} />
        {kind === "showroom" ? (
          <Showroom progress={progress} />
        ) : kind === "battlestation" ? (
          <Battlestation progress={progress} />
        ) : (
          <Flatlay progress={progress} />
        )}
        <Ready onReady={onReady} />
      </Suspense>
      <Effects shot={shot} progress={progress} />
    </Canvas>
  );
}

function LoadReporter({ onProgress }: { onProgress?: (percent: number) => void }) {
  const { progress } = useLoading();
  useEffect(() => onProgress?.(progress), [progress, onProgress]);
  return null;
}

/** Mounts once everything has loaded; lets a few frames draw (shaders compile), then reveals. */
function Ready({ onReady }: { onReady?: () => void }) {
  const { active } = useLoading();
  useEffect(() => {
    if (active || !onReady) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => onReady());
      });
    });
    return () => cancelAnimationFrame(frame);
  }, [active, onReady]);
  return null;
}

/** Between the resting and the hovered view, with a slow drift as if the camera were held. */
function Rig({ shot, progress }: { shot: Shot; progress: MotionValue<number> }) {
  const v = useMemo(
    () => ({
      eye: new THREE.Vector3(),
      look: new THREE.Vector3(),
      a: new THREE.Vector3(),
      b: new THREE.Vector3(),
    }),
    [],
  );
  const clock = useRef(0);
  useFrame((state, dt) => {
    const camera = state.camera as THREE.PerspectiveCamera;
    clock.current += Math.min(dt, 0.05);
    const t = clock.current;
    const h = smooth(clamp01(progress.get()));
    v.eye.fromArray(shot.rest.eye).lerp(v.a.fromArray(shot.hover.eye), h);
    v.look.fromArray(shot.rest.look).lerp(v.b.fromArray(shot.hover.look), h);
    const s = shot.sway * (1 - 0.5 * h);
    camera.position
      .copy(v.eye)
      .add(
        v.a.set(
          s * Math.sin(t * 0.31),
          s * 0.6 * Math.sin(t * 0.23 + 1.3),
          s * 0.5 * Math.sin(t * 0.17 + 2.1),
        ),
      );
    camera.lookAt(v.look);
    const fov = shot.rest.fov + (shot.hover.fov - shot.rest.fov) * h;
    if (Math.abs(camera.fov - fov) > 0.01) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }
  });
  return null;
}

function Effects({ shot, progress }: { shot: Shot; progress: MotionValue<number> }) {
  const target = useMemo(() => new THREE.Vector3(...shot.focus.rest), [shot]);
  const scratch = useMemo(() => new THREE.Vector3(), []);
  const focus = useRef<{ target: THREE.Vector3 | null }>(null);
  useFrame(() => {
    const h = smooth(clamp01(progress.get()));
    target.fromArray(shot.focus.rest).lerp(scratch.fromArray(shot.focus.hover), h);
    if (focus.current) focus.current.target = target;
  });
  return (
    <EffectComposer multisampling={4}>
      <N8AO aoRadius={0.35} distanceFalloff={0.6} intensity={2.2} halfRes />
      <DepthOfField
        ref={focus as never}
        target={target}
        worldFocusRange={shot.focus.range}
        bokehScale={2.5}
      />
      <Bloom luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.8} mipmapBlur />
      <Vignette offset={0.28} darkness={0.72} />
      <Noise opacity={0.018} />
    </EffectComposer>
  );
}
