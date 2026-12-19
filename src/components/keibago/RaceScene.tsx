"use client";

import type { MotionValue } from "motion/react";
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from "postprocessing";
import { useEffect, useRef } from "react";
import * as THREE from "three";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

import { FIELD } from "./field";
import { setHorseCoarseness } from "./replay/horseBody";
import { HorseFigure } from "./replay/horseModel";
import { setJockeyCoarseness } from "./replay/jockeyBody";
import { COURSE_PROFILES } from "./replay/lib/courseProfiles";
import outlines from "./replay/lib/courses/outlines.json";
import { CourseTrack, LANE_WIDTH, type CourseOutline } from "./replay/track";
import { STOPS } from "./story";

/*
 * A race, shot like a product: KeibaGo's own horses and jockeys on Tokyo's dirt course after rain, in a dark
 * studio under one soft light, with nothing else in the room. It is lit and finished the way the
 * desk scene is (the same studio reflections, low light, a vignette and grain), so the two sit
 * together. The course is the real one (its rail line, from the product's course data) and the
 * horses are the product's own models (./replay); everything else a venue has is left out, which
 * is also what lets this run on a phone. The field gallops round without end, and the page's
 * scroll chooses where the camera stands.
 */

/* The course ----------------------------------------------------------------------------- */

const VENUE = "東京";
type Outline = CourseOutline & { venue: string; surface: string; width: number | null };
const outlineOf = (surface: "turf" | "dirt") =>
  (outlines as unknown as Outline[]).find(
    (item) => item.venue === VENUE && item.surface === surface,
  ) ?? null;
const profile =
  COURSE_PROFILES.find((item) => item.venue === VENUE && item.surface === "dirt") ?? null;
const LAP = profile?.lapLength ?? 1899;
const HOME = profile?.homeStraight ?? 501.6;
/** The oval the track falls back to if the rail outline is missing. */
const OVAL = {
  kind: "oval",
  direction: "左",
  lap: LAP,
  straight: HOME,
  radius: (LAP - 2 * HOME) / (2 * Math.PI),
  homeStraight: HOME,
} as const;

const LENGTH = 2.4; // one length (馬身)
const PACE = 16.0; // m/s, the product's dirt pace
/** Full strength of the key lamp, the rim light and the studio's reflections. */
const KEY = 6.4;
const RIM = 1.1;
const STUDIO = 0.5;
/**
 * Which way the studio faces relative to the way the field is running (radians). Chosen so that
 * none of its windows mirrors off the wet dirt into any of the shots.
 */
const STUDIO_TURN = (4 * Math.PI) / 3;
const BACKDROP = "#0A0908"; // the site's own near-black: the studio has no walls
const HDRI_URL = "/scene/hdri/brown_photostudio_02_1k.hdr"; // the same studio as the desk scene

/** The corners of the space a horse and its jockey take up, in the horse's own frame (metres). */
const BODY = [-0.5, 0.5].flatMap((x) =>
  [0, 2.45].flatMap((y) => [-1.35, 1.6].map((z) => new THREE.Vector3(x, y, z))),
);
const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/* Textures ------------------------------------------------------------------------------- */

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
}

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
}

/**
 * Wet dirt, as three maps that tile along the course: its colour (dark sand, harrowed in lines
 * that run with the rail), how rough it is (standing water in the low places is smooth and
 * mirrors the lamp), and its relief.
 */
function wetDirtTextures() {
  const size = 512;
  // The same low places in all three maps: soft-edged, stretched along the course.
  const random = rng(41);
  const pools = Array.from({ length: 150 }, () => ({
    x: random() * size,
    y: random() * size,
    rx: 9 + random() * 30,
    ry: 2.5 + random() * 6,
  }));
  const blot = (ctx: CanvasRenderingContext2D, inner: string, strength = 1) => {
    for (const pool of pools) {
      for (const dx of [-size, 0, size]) {
        for (const dy of [-size, 0, size]) {
          ctx.save();
          ctx.translate(pool.x + dx, pool.y + dy);
          ctx.scale(pool.rx * strength, pool.ry * strength);
          const fade = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
          fade.addColorStop(0, inner);
          fade.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = fade;
          ctx.fillRect(-1, -1, 2, 2);
          ctx.restore();
        }
      }
    }
  };
  const harrow = (ctx: CanvasRenderingContext2D, light: string, dark: string) => {
    const lines = rng(5);
    for (let y = 0; y < size; y += 4) {
      ctx.fillStyle = lines() > 0.5 ? light : dark;
      ctx.fillRect(0, y, size, 1 + Math.round(lines()));
    }
  };
  const grains = (ctx: CanvasRenderingContext2D, light: string, dark: string, count: number) => {
    const grain = rng(13);
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = grain() > 0.5 ? light : dark;
      ctx.fillRect(grain() * size, grain() * size, 1 + grain() * 2, 1 + grain());
    }
  };
  const map = canvasTexture(size, size, (ctx) => {
    ctx.fillStyle = "#4a3a2c";
    ctx.fillRect(0, 0, size, size);
    harrow(ctx, "rgba(120,96,70,0.10)", "rgba(20,14,10,0.16)");
    grains(ctx, "rgba(150,124,96,0.16)", "rgba(16,11,8,0.22)", 16000);
    blot(ctx, "rgba(14,11,10,0.42)");
  });
  const roughness = canvasTexture(size, size, (ctx) => {
    // Damp all over, so the whole surface has a sheen; smoother still where water stands.
    ctx.fillStyle = "#7c7c7c";
    ctx.fillRect(0, 0, size, size);
    grains(ctx, "rgba(255,255,255,0.18)", "rgba(0,0,0,0.14)", 9000);
    blot(ctx, "rgba(58,58,58,0.9)");
  });
  roughness.colorSpace = THREE.NoColorSpace;
  const relief = canvasTexture(size, size, (ctx) => {
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, size, size);
    harrow(ctx, "rgba(255,255,255,0.16)", "rgba(0,0,0,0.2)");
    grains(ctx, "rgba(255,255,255,0.3)", "rgba(0,0,0,0.3)", 14000);
    // Water lies flat: the relief is smoothed away where it stands.
    blot(ctx, "rgba(128,128,128,0.95)", 0.9);
  });
  relief.colorSpace = THREE.NoColorSpace;
  return { map, roughness, relief };
}

/** Fine grain, for the studio floor to catch the light on. */
const grainTexture = (base: string) =>
  canvasTexture(256, 256, (ctx) => {
    const random = rng(7);
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 9000; i++) {
      ctx.fillStyle = random() > 0.5 ? "rgba(255,255,255,0.10)" : "rgba(0,0,0,0.16)";
      ctx.fillRect(random() * 256, random() * 256, 1 + random(), 1 + random());
    }
  });

/** A furlong pole's red and white bands. */
const poleTexture = () =>
  canvasTexture(8, 64, (ctx) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#f3f1ea" : "#c8352b";
      ctx.fillRect(0, i * 8, 8, 8);
    }
  });

/* Camera --------------------------------------------------------------------------------- */

/**
 * A camera position for one stop. Every shot rides with the field: metres ahead of its middle,
 * out from the inner rail and above the turf, looking at a point given the same way.
 */
type Shot = {
  on: number;
  out: number;
  up: number;
  lookOn: number;
  lookOut: number;
  lookUp: number;
  fov: number;
  /**
   * How bright the lamps are for this shot, as a share of full (default 1). A camera in close,
   * or one looking across the wet dirt at a low angle, sees the same light much brighter.
   */
  light?: number;
};

const SHOTS: Record<(typeof STOPS)[number]["shot"], Shot> = {
  // Three-quarters from above, inside the course: the field in its pool of light, as a product
  // is photographed.
  wide: { on: 15, out: -12, up: 8.5, lookOn: -2.5, lookOut: 7, lookUp: 0.9, fov: 30 },
  // The broadcast pan: a long lens from outside, over the outer rail.
  side: { on: 3, out: 46, up: 4.4, lookOn: -1, lookOut: 6, lookUp: 1.5, fov: 19, light: 0.6 },
  // In close on the leaders, from ahead and a little outside.
  close: { on: 13, out: 11, up: 1.9, lookOn: -2.5, lookOut: 3, lookUp: 1.6, fov: 22, light: 0.62 },
  // Above and behind, looking down the field: every runner in view.
  high: { on: -26, out: 5, up: 17, lookOn: 0, lookOut: 4.5, lookUp: 0.5, fov: 28 },
  // Head-on down a long lens, as they come to the line.
  headon: { on: 92, out: 6, up: 3.2, lookOn: -4, lookOut: 5, lookUp: 1.5, fov: 6.2 },
  // Straight down on the field, running up the frame: who is in front or behind, inside or out.
  overhead: { on: -5, out: 6, up: 44, lookOn: -1, lookOut: 6, lookUp: 0, fov: 34 },
  // From behind and outside, low: the field going away down the rails.
  chase: { on: -24, out: 19, up: 3.2, lookOn: 10, lookOut: 5, lookUp: 1.5, fov: 27 },
};

/** Clods of dirt thrown up by the hooves: how many are alive at once, and for how long. */
const CLODS = 220;
const CLOD_LIFE = 0.9;

type SceneProps = {
  /**
   * 0–1 through the story (see STOPS); the camera eases from one stop's shot to the next.
   * 0 to −1 pushes in on the opening shot instead (the homepage tile's hover).
   */
  progress: MotionValue<number>;
  running: boolean;
  /** Loading progress, 0–100. */
  onProgress?: (percent: number) => void;
  /** Built, compiled and drawn: safe to reveal. */
  onReady?: () => void;
  /**
   * One element per runner (in FIELD order) for the page to draw a box round: each frame the
   * scene sizes and places it over its horse, or hides it when the horse is out of the frame.
   */
  marks?: React.RefObject<(HTMLElement | null)[]>;
};

export default function RaceScene({ progress, running, onProgress, onReady, marks }: SceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  // What the frame loop reads each frame, kept current without rebuilding the scene.
  const live = useRef({ progress, running, onProgress, onReady, marks });
  useEffect(() => {
    live.current = { progress, running, onProgress, onReady, marks };
  }, [progress, running, onProgress, onReady, marks]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      live.current.onProgress?.(8);
      await nextFrame();
      if (disposed) return;

      // A phone gets coarser meshes, a smaller shadow map and no effects pass.
      const lite = window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;
      setHorseCoarseness(lite ? 2.3 : 1.6);
      setJockeyCoarseness(lite ? 2.3 : 1.6);

      const renderer = new THREE.WebGLRenderer({
        antialias: lite,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.5 : 2));
      // With the effects pass, tone mapping is its last step; without it, the renderer's own.
      renderer.toneMapping = lite ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
      // Without the pass's vignette and grain a phone's picture reads brighter: bring it down.
      renderer.toneMappingExposure = lite ? 0.72 : 1;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.style.display = "block";
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(BACKDROP);
      const fog = new THREE.FogExp2(BACKDROP, 0.012);
      scene.fog = fog;

      /* Light: one soft source overhead, a cool rim, and the studio's reflections ----------- */

      const hemisphere = new THREE.HemisphereLight("#cfd6e6", "#0b0c0b", 0.05);
      // The key: a warm lamp high over the field, soft all the way to its edge, so the turf
      // falls away into the dark on every side.
      const key = new THREE.SpotLight("#ffeacc", KEY, 0, 0.43, 1, 0);
      key.castShadow = true;
      key.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
      key.shadow.camera.near = 8;
      key.shadow.camera.far = 120;
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.03;
      // The rim: cool, from behind and to one side, to draw the horses' outlines out of the dark.
      // Kept off the line of the course, so the wet dirt never mirrors it straight into a lens.
      const rim = new THREE.DirectionalLight("#a9bcff", RIM);
      scene.add(hemisphere, key, key.target, rim, rim.target);

      // The coats and silks reflect the same photo studio the desk scene is lit by.
      scene.environmentIntensity = STUDIO;
      let envTarget: THREE.WebGLRenderTarget | null = null;
      const envLoaded = new HDRLoader()
        .loadAsync(HDRI_URL)
        .then((hdr) => {
          if (disposed) return hdr.dispose();
          const pmrem = new THREE.PMREMGenerator(renderer);
          envTarget = pmrem.fromEquirectangular(hdr);
          scene.environment = envTarget.texture;
          pmrem.dispose();
          hdr.dispose();
        })
        .catch(() => undefined);

      /* The course: a band of wet dirt on the studio floor, and its rails ---------------------- */

      const outline = outlineOf("dirt");
      const track = new CourseTrack(OVAL, null, outline, outline?.width ?? 25);
      const finishU = track.finishU();

      const wet = wetDirtTextures();
      const textures = { ...wet, grain: grainTexture("#8a8a8a"), pole: poleTexture() };
      textures.grain.repeat.set(3, 3);
      const set = new THREE.Group();
      scene.add(set);
      // The floor of the room: near-black with a low sheen, so the lamp just glances off it.
      const ground = new THREE.Mesh(
        new THREE.CircleGeometry(2600, 48).rotateX(-Math.PI / 2),
        new THREE.MeshStandardMaterial({
          color: "#070807",
          roughness: 0.42,
          bumpMap: textures.grain,
          bumpScale: 0.2,
          envMapIntensity: lite ? 0.08 : 0.3,
        }),
      );
      ground.position.copy(track.at(0, 0).position).setY(-0.05);
      ground.receiveShadow = true;
      // The course itself: one band of wet dirt, crisp at both rails. Dark, harrowed, with water
      // standing in it that mirrors the lamp and the horses' rim light.
      const turf = new THREE.Mesh(
        track.ribbon(0, track.width, { segments: 900, uvMetres: 18 }),
        new THREE.MeshStandardMaterial({
          map: textures.map,
          roughnessMap: textures.roughness,
          roughness: 1,
          bumpMap: textures.relief,
          bumpScale: 0.6,
          envMapIntensity: 0.7,
          side: THREE.DoubleSide,
        }),
      );
      turf.receiveShadow = true;
      set.add(ground, turf);

      // Rails: white, lacquered, on a post every three metres.
      const lacquer = new THREE.MeshPhysicalMaterial({
        color: "#dedcd5",
        roughness: 0.28,
        clearcoat: 0.7,
        clearcoatRoughness: 0.2,
      });
      const RAIL_HEIGHT = 1.05;
      const upright = new THREE.BoxGeometry(0.07, RAIL_HEIGHT, 0.07);
      const matrix = new THREE.Matrix4();
      for (const offset of [-0.4, track.width + 0.4]) {
        const rail = new THREE.Mesh(track.rail(offset, RAIL_HEIGHT, 720), lacquer);
        rail.castShadow = true;
        const count = Math.floor(track.lapLength / 3);
        const posts = new THREE.InstancedMesh(upright, lacquer, count);
        for (let i = 0; i < count; i++) {
          const { position } = track.at(i * 3, offset);
          posts.setMatrixAt(i, matrix.makeTranslation(position.x, RAIL_HEIGHT / 2, position.z));
        }
        posts.frustumCulled = false;
        set.add(rail, posts);
      }

      // A banded pole each furlong back from the line, outside the course, and the winning post.
      const furlongs = Math.floor(track.lapLength / 200) - 1;
      const poles = new THREE.InstancedMesh(
        new THREE.CylinderGeometry(0.07, 0.07, 2.6, 10),
        new THREE.MeshPhysicalMaterial({ map: textures.pole, roughness: 0.4, clearcoat: 0.5 }),
        furlongs,
      );
      for (let i = 0; i < furlongs; i++) {
        const { position } = track.at(finishU - (i + 1) * 200, track.width + 1.8);
        poles.setMatrixAt(i, matrix.makeTranslation(position.x, 1.3, position.z));
      }
      poles.castShadow = true;
      poles.frustumCulled = false;
      set.add(poles);
      {
        const line = track.at(finishU, track.width / 2);
        const stripe = new THREE.Mesh(
          new THREE.PlaneGeometry(0.4, track.width).rotateX(-Math.PI / 2),
          new THREE.MeshBasicMaterial({ color: "#ece8dc", transparent: true, opacity: 0.5 }),
        );
        stripe.position.copy(line.position).setY(0.012);
        stripe.rotation.y = line.heading;
        const at = track.at(finishU, -2);
        const winning = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 6.4, 14), lacquer);
        winning.position.copy(at.position).setY(3.2);
        winning.castShadow = true;
        const disc = new THREE.Mesh(
          new THREE.CylinderGeometry(0.6, 0.6, 0.1, 32).rotateZ(Math.PI / 2),
          new THREE.MeshPhysicalMaterial({ color: "#c3352b", roughness: 0.35, clearcoat: 0.8 }),
        );
        disc.position.copy(at.position).setY(6.1);
        disc.rotation.y = at.heading + Math.PI / 2;
        set.add(stripe, winning, disc);
      }

      live.current.onProgress?.(30);

      /* The horses, one a task, so the loading screen keeps moving ---------------------------- */

      const figures: HorseFigure[] = [];
      for (const runner of FIELD) {
        await nextFrame();
        if (disposed) break;
        const figure = new HorseFigure({
          horseNumber: runner.number,
          horseName: runner.name,
          bracket: runner.bracket,
          coatColor: runner.coat,
          // No floating number: the page draws a box round each runner instead.
          label: false,
        });
        figure.root.rotation.order = "YXZ";
        scene.add(figure.root);
        figures.push(figure);
        live.current.onProgress?.(30 + (55 * figures.length) / FIELD.length);
      }

      // Clods of wet dirt from the hooves: points that fly back, fall and fade.
      const clods = (() => {
        const geometry = new THREE.BufferGeometry();
        const position = new Float32Array(CLODS * 3);
        const age = new Float32Array(CLODS).fill(1);
        geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
        geometry.setAttribute("aAge", new THREE.BufferAttribute(age, 1));
        const material = new THREE.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: { uScale: { value: 1 } },
          vertexShader: /* glsl */ `
            attribute float aAge;
            uniform float uScale;
            varying float vAge;
            void main() {
              vAge = aAge;
              vec4 mv = modelViewMatrix * vec4(position, 1.0);
              gl_Position = projectionMatrix * mv;
              gl_PointSize = min(14.0, uScale * 0.11 / max(0.1, -mv.z));
            }
          `,
          fragmentShader: /* glsl */ `
            varying float vAge;
            void main() {
              float d = length(gl_PointCoord - 0.5) * 2.0;
              float a = smoothstep(1.0, 0.4, d) * (1.0 - vAge) * step(vAge, 0.999);
              gl_FragColor = vec4(vec3(0.13, 0.1, 0.08), a);
            }
          `,
        });
        const points = new THREE.Points(geometry, material);
        points.frustumCulled = false;
        scene.add(points);
        return {
          geometry,
          material,
          position,
          age,
          velocity: new Float32Array(CLODS * 3),
          next: 0,
        };
      })();

      /* Lens and effects ---------------------------------------------------------------------- */

      const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 4000);
      // On a computer: a little bloom on the lacquer, a vignette and grain, as the desk scene
      // has. A phone draws the scene straight.
      const post = lite
        ? null
        : (() => {
            const composer = new EffectComposer(renderer, {
              frameBufferType: THREE.HalfFloatType,
              multisampling: 4,
            });
            composer.addPass(new RenderPass(scene, camera));
            const noise = new NoiseEffect({ premultiply: true });
            noise.blendMode.opacity.value = 0.018;
            composer.addPass(
              new EffectPass(
                camera,
                new BloomEffect({
                  luminanceThreshold: 1,
                  luminanceSmoothing: 0.2,
                  intensity: 0.7,
                  mipmapBlur: true,
                }),
                new VignetteEffect({ offset: 0.28, darkness: 0.72 }),
                noise,
                new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC }),
              ),
            );
            return { composer };
          })();

      const view = { width: 1, height: 1, lift: 0, setWidth: 0 };
      function resize() {
        const width = mount!.clientWidth;
        const height = mount!.clientHeight;
        view.width = width;
        view.height = height;
        renderer.setSize(width, height);
        post?.composer.setSize(width, height);
        camera.aspect = width / Math.max(1, height);
        camera.updateProjectionMatrix();
      }
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(mount);

      /* The frame loop --------------------------------------------------------------------- */

      const state = {
        // The leader, metres round the course: on the home straight, short of the line.
        u: finishU - HOME * 0.62,
        t: 0,
        position: new THREE.Vector3(),
        look: new THREE.Vector3(),
        started: false,
        frames: 0,
      };
      let lastFrame = performance.now();
      const scratch = {
        a: new THREE.Vector3(),
        b: new THREE.Vector3(),
        c: new THREE.Vector3(),
        d: new THREE.Vector3(),
      };
      let frameId = 0;

      /** A point at u, `out` metres from the inner rail and `up` above the turf there. */
      const place = (u: number, out: number, up: number, target: THREE.Vector3) => {
        const base = track.at(u, 0);
        target.copy(base.position).addScaledVector(track.outward(base.heading), out);
        target.y = up;
      };

      const tick = () => {
        frameId = requestAnimationFrame(tick);
        const now = performance.now();
        const elapsed = (now - lastFrame) / 1000;
        lastFrame = now;
        // Off screen: draw nothing and let no race time pass. (Until it has been revealed once
        // it draws regardless, so a tile below the fold still reports that it is ready.)
        if (!live.current.running && state.frames >= 4) return;
        const dt = Math.min(elapsed, 0.05);
        state.t += dt;
        state.u = (state.u + PACE * dt) % track.lapLength;
        const raw = live.current.progress.get();
        const p = clamp01(raw);
        // Below zero is the homepage tile's hover: the same wide shot, eased a little closer.
        const push = smooth(clamp01(-raw));

        // The story's back-straight formation until the tickets, then the order at the line.
        const position = p * (STOPS.length - 1);
        const late = smooth(clamp01(position - 3));

        /* Horses ---------------------------------------------------------------------------- */
        let middle = 0;
        FIELD.forEach((runner, i) => {
          const figure = figures[i];
          // Each runner drifts a little in its place, so the field breathes.
          const sway = Math.sin(state.t * (0.21 + i * 0.037) + i * 1.7);
          const drift = Math.sin(state.t * (0.13 + i * 0.021) + i * 0.9);
          const gap =
            (runner.mid.gap + (runner.late.gap - runner.mid.gap) * late) * LENGTH + sway * 0.7;
          const lane =
            0.6 +
            (runner.mid.lane + (runner.late.lane - runner.mid.lane) * late) * LANE_WIDTH +
            drift * 0.25;
          const u = state.u - gap;
          middle += gap / FIELD.length;
          const here = track.at(u, lane);
          const ahead = track.at(u + 6, lane);
          figure.root.position.copy(here.position);
          figure.root.rotation.set(0, here.heading, 0);
          // Leant into the bend by what balances it at racing speed.
          const turn = Math.atan2(
            Math.sin(ahead.heading - here.heading),
            Math.cos(ahead.heading - here.heading),
          );
          figure.bank(
            THREE.MathUtils.clamp(Math.atan((PACE * PACE * (turn / 6)) / 9.8), -0.3, 0.3),
            dt,
          );
          // The leaders are driven once they turn for home; the rest sit.
          const ride = late > 0.5 ? (runner.late.gap < 3.5 ? "whip" : "push") : "sit";
          figure.update(dt, 1 + (late > 0.5 ? 0.04 : 0) + sway * 0.015, ride);
          for (const hoof of figure.takeStrikes()) {
            const k = clods.next;
            clods.next = (k + 1) % CLODS;
            clods.position.set([hoof.x, 0.08, hoof.z], k * 3);
            const back = 2 + Math.random() * 3;
            const side = (Math.random() - 0.5) * 1.8;
            clods.velocity.set(
              [
                -Math.sin(here.heading) * back + Math.cos(here.heading) * side,
                1.4 + Math.random() * 2.2,
                -Math.cos(here.heading) * back - Math.sin(here.heading) * side,
              ],
              k * 3,
            );
            clods.age[k] = 0;
          }
        });
        const centreU = state.u - middle;
        for (let k = 0; k < CLODS; k++) {
          if (clods.age[k] >= 1) continue;
          clods.age[k] = Math.min(1, clods.age[k] + dt / CLOD_LIFE);
          clods.velocity[k * 3 + 1] -= 9.8 * dt;
          for (let axis = 0; axis < 3; axis++) {
            clods.position[k * 3 + axis] += clods.velocity[k * 3 + axis] * dt;
          }
          if (clods.position[k * 3 + 1] < 0.03) clods.age[k] = 1;
        }
        clods.geometry.attributes.position.needsUpdate = true;
        clods.geometry.attributes.aAge.needsUpdate = true;

        /* Camera ---------------------------------------------------------------------------- */
        const aspect = camera.aspect;
        // A narrower frame still has to fit the field's width: stand a little further back, and
        // open the lens for the rest.
        // An upright phone gives up the ends of the field instead, to keep the horses a fair size.
        const need = Math.min(1.75, Math.max(1, 1.55 / aspect));
        const reach = Math.min(1.25, need);
        const widen = (fov: number) =>
          Math.min(
            64,
            THREE.MathUtils.radToDeg(
              2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * (need / reach)),
            ),
          );
        const pose = (shot: Shot, eye: THREE.Vector3, look: THREE.Vector3) => {
          place(centreU + shot.lookOn, shot.lookOut, shot.lookUp, look);
          place(centreU + shot.on, shot.out, shot.up, eye);
          // Scale the stand-off from the look point, keeping the angle.
          eye.sub(look).multiplyScalar(reach).add(look);
          return widen(shot.fov);
        };
        const index = Math.min(STOPS.length - 2, Math.floor(position));
        const blend = smooth(smooth(position - index));
        const fovA = pose(SHOTS[STOPS[index].shot], scratch.a, scratch.b);
        const fovB = pose(SHOTS[STOPS[index + 1].shot], scratch.c, scratch.d);
        scratch.a.lerp(scratch.c, blend);
        scratch.b.lerp(scratch.d, blend);
        if (push > 0) {
          // Move in along the line of sight and settle slightly lower: no change of side or angle.
          scratch.a
            .sub(scratch.b)
            .multiplyScalar(1 - 0.3 * push)
            .add(scratch.b);
          scratch.a.y -= 0.9 * push;
        }
        // A little weight on the camera head, so it never snaps.
        const ease = state.started ? 1 - Math.exp(-dt * 7) : 1;
        state.position.lerp(scratch.a, ease);
        state.look.lerp(scratch.b, ease);
        state.started = true;
        camera.position.copy(state.position);
        camera.lookAt(state.look);
        const fov = fovA + (fovB - fovA) * blend;
        // The lamps come down for the shots that would otherwise burn out.
        const lightA = SHOTS[STOPS[index].shot].light ?? 1;
        const lightB = SHOTS[STOPS[index + 1].shot].light ?? 1;
        const level = lightA + (lightB - lightA) * blend;
        key.intensity = KEY * level;
        rim.intensity = RIM * level;
        scene.environmentIntensity = STUDIO * level;
        if (Math.abs(camera.fov - fov) > 0.01) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        // The dark closes in with distance, but never on the subject: a long lens standing far
        // back sees the field as clearly as a camera beside it.
        const range = camera.position.distanceTo(state.look);
        fog.density = Math.min(0.012, 0.42 / Math.max(1, range));
        // Upright, the words sit over the foot of the picture, so the view is lifted and the
        // field stands clear above them. Not at the opening or the close, where they sit on top.
        const lift =
          aspect < 0.9
            ? 0.14 * smooth(clamp01(position)) * smooth(clamp01(STOPS.length - 1 - position))
            : 0;
        if (Math.abs(lift - view.lift) > 0.002 || view.width !== view.setWidth) {
          view.lift = lift;
          view.setWidth = view.width;
          if (lift > 0) {
            camera.setViewOffset(
              view.width,
              view.height,
              0,
              view.height * lift,
              view.width,
              view.height,
            );
          } else camera.clearViewOffset();
          camera.updateProjectionMatrix();
        }

        /* A box round each runner, for the page's labels -------------------------------------- */
        const boxes = live.current.marks?.current;
        if (boxes) {
          camera.updateMatrixWorld();
          figures.forEach((figure, i) => {
            const el = boxes[i];
            if (!el) return;
            figure.root.updateWorldMatrix(false, false);
            let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
            let seen = true;
            for (const corner of BODY) {
              const v = scratch.d
                .copy(corner)
                .applyMatrix4(figure.root.matrixWorld)
                .project(camera);
              if (v.z > 1 || v.z < -1) seen = false;
              const x = (v.x * 0.5 + 0.5) * view.width;
              const y = (0.5 - v.y * 0.5) * view.height;
              minX = Math.min(minX, x);
              maxX = Math.max(maxX, x);
              minY = Math.min(minY, y);
              maxY = Math.max(maxY, y);
            }
            // Out of the frame, or so close that the box would be most of it: no box.
            const shown =
              seen &&
              maxX > 0 &&
              minX < view.width &&
              maxY > 0 &&
              minY < view.height &&
              maxY - minY < view.height * 0.62;
            el.style.opacity = shown ? "1" : "0";
            if (!shown) return;
            el.style.transform = `translate3d(${minX.toFixed(1)}px, ${minY.toFixed(1)}px, 0)`;
            el.style.width = `${(maxX - minX).toFixed(1)}px`;
            el.style.height = `${(maxY - minY).toFixed(1)}px`;
          });
        }

        /* The key rides over the field, so its pool and its shadows stay on the horses. */
        const centre = track.at(centreU, track.width / 4);
        const ahead = scratch.c.set(Math.sin(centre.heading), 0, Math.cos(centre.heading));
        // The studio turns with the field: its reflections in the coats and the wet dirt are the
        // same wherever on the course the horses are, instead of flaring on one side of the lap.
        scene.environmentRotation.y = centre.heading + STUDIO_TURN;
        key.target.position.copy(centre.position);
        key.position
          .copy(centre.position)
          .addScaledVector(ahead, 9)
          .addScaledVector(track.outward(centre.heading), 5)
          .setY(46);
        rim.target.position.copy(centre.position);
        rim.position
          .copy(centre.position)
          .addScaledVector(ahead, -34)
          .addScaledVector(track.outward(centre.heading), -46)
          .setY(26);
        clods.material.uniforms.uScale.value =
          renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));

        if (post) post.composer.render(dt);
        else renderer.render(scene, camera);
        state.frames += 1;
        // Shaders compile on the first frames: reveal once a few have drawn.
        if (state.frames === 4) {
          live.current.onProgress?.(100);
          live.current.onReady?.();
        }
      };

      cleanup = () => {
        cancelAnimationFrame(frameId);
        observer.disconnect();
        figures.forEach((figure) => figure.dispose());
        scene.traverse((object) => {
          const mesh = object as THREE.Mesh;
          mesh.geometry?.dispose();
          for (const material of ([] as THREE.Material[]).concat(mesh.material ?? [])) {
            material.dispose();
          }
        });
        Object.values(textures).forEach((texture) => texture.dispose());
        envTarget?.dispose();
        post?.composer.dispose();
        // Out of the page before the context goes, so the loss is not mistaken for a failure.
        renderer.domElement.remove();
        renderer.dispose();
        renderer.forceContextLoss();
      };
      if (disposed) {
        cleanup();
        return;
      }
      // Wait for the studio's reflections, but not for long: the horses are flat without them.
      await Promise.race([envLoaded, new Promise((resolve) => window.setTimeout(resolve, 4000))]);
      if (disposed) return;
      live.current.onProgress?.(92);
      lastFrame = performance.now();
      tick();
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return <div ref={mountRef} className="h-full w-full" aria-hidden="true" />;
}
