"use client";

import { Environment, Line, useGLTF, useTexture } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  Bloom,
  DepthOfField,
  EffectComposer,
  N8AO,
  Noise,
  Vignette,
} from "@react-three/postprocessing";
import type { MotionValue } from "motion/react";
import { Suspense, useLayoutEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

import { LAYERS, PLANE_H, PLANE_W } from "./layers";
import versions from "./texture-versions.json";
import { layerSpread, N, phase, spread, TL } from "./timeline";

/*
 * Scene units: 100 plane px = 1 unit. Everything lies flat in XZ with screens facing +Y.
 * A tablet body sits at the bottom; its display is a stack of sheets that rises out of it.
 */
const U = 100;
const W = PLANE_W / U; // 9.6 — display width
const D = PLANE_H / U; // 6.0 — display depth
const T = 0.08; // sheet thickness
const SR = 0.28; // display corner radius
const BEZEL = 0.34;
const BODY_W = W + 2 * BEZEL;
const BODY_D = D + 2 * BEZEL;
const BODY_T = 0.42;
const BODY_R = 0.62;
const BEVEL = 0.06;
const GAP = 1.25; // vertical gap between exploded sheets
const LIFT = 0.9; // clearance between the body and the lowest exploded sheet
const ACCENT = "#F2F4F7"; // focus outline — neutral, no brand hue
const FOV = 32;
const TABLE_Y = -BODY_T - 0.002; // desk surface, just under the tablet
// Wide shot of the desk: looking down at about 38°, slightly off-axis, aimed back into the room
// so the tablet sits front-right with the keyboard, lamp and clock behind — like a desk photo.
const DESK_EL = 38;
const DESK_AZ = -6;
const DESK_LOOK = { x: -3, y: 7.6, z: -3.6 };

// `?v=<content hash>` (written by `npm run render:layers`) busts browser caches on every re-render.
const v = (id: string) => (versions as Record<string, string>)[id] ?? "0";
const LAPTOP_SCREEN = `/work/gptchart/desk-terminal.webp?v=${v("laptop")}`;
const TEXTURES = {
  visual: `/work/gptchart/canvas-btc.webp?v=${v("visual")}`,
  ...Object.fromEntries(
    LAYERS.slice(1).map((l) => [l.id, `/work/gptchart/layers/${l.id}.webp?v=${v(l.id)}`]),
  ),
} as Record<string, string>;
useTexture.preload(Object.values(TEXTURES));

/** Where sheet i sits: tucked inside the body (e = 0) or floating in the exploded stack (e = 1). */
const sheetY = (i: number, e: number) =>
  THREE.MathUtils.lerp(0.004 - T / 2 - i * 0.03, LIFT + (N - 1 - i) * GAP, e);
/** Vertical centre of everything, for the camera to aim at. */
const midY = (e: number) => THREE.MathUtils.lerp(0, LIFT + ((N - 1) * GAP) / 2, e);

/* The top (visual) sheet breaks into machine-like parts. Rects are in plane px. */
type Part = {
  id: string;
  rect: [left: number, top: number, width: number, height: number];
  /** Where the part flies to at full explode, relative to its assembled spot. */
  to: [x: number, y: number, z: number];
  rot?: [x: number, y: number, z: number];
  /** Pop-out detail: lifts out of its parent part, leaving an empty socket behind. */
  chip?: boolean;
  parent?: string;
};
const PARTS: Part[] = [
  { id: "topbar", rect: [0, 0, 960, 37], to: [0, 1.7, -1.7], rot: [-0.14, 0, 0] },
  { id: "header", rect: [0, 37, 747, 88], to: [-1.3, 0.95, -0.7], rot: [0, 0.06, 0.03] },
  { id: "chart", rect: [0, 125, 747, 475], to: [-0.35, 0.35, 0.55] },
  { id: "agent", rect: [747, 37, 213, 563], to: [2.1, 1.05, 0.25], rot: [0, -0.04, -0.1] },
  {
    id: "signin",
    rect: [893, 8, 51, 21],
    to: [0.6, 1.0, -0.3],
    rot: [0.2, 0.3, 0],
    chip: true,
    parent: "topbar",
  },
  {
    id: "rail",
    rect: [22, 157, 26, 170],
    to: [-1.0, 1.2, 0],
    rot: [0, 0, 0.25],
    chip: true,
    parent: "chart",
  },
  {
    id: "timeframes",
    rect: [758, 138, 191, 72],
    to: [0.9, 1.1, -0.4],
    rot: [0.1, 0, -0.2],
    chip: true,
    parent: "agent",
  },
  {
    id: "composer",
    rect: [758, 488, 191, 68],
    to: [0.9, 0.9, 0.9],
    rot: [-0.1, 0, -0.15],
    chip: true,
    parent: "agent",
  },
];
const PART_BY_ID = Object.fromEntries(PARTS.map((p) => [p.id, p]));
const centreOf = ([l, t, w, h]: Part["rect"]) => [(l + w / 2) / U - W / 2, (t + h / 2) / U - D / 2];

/**
 * The leader line drawn by the parent over the canvas: the scene moves its far end (and a dot)
 * onto the focused layer every frame; the parent anchors the near end on the index entry.
 */
export type Pointer = React.RefObject<{ dot: HTMLDivElement | null; line: SVGLineElement | null }>;

type SceneProps = {
  progress: MotionValue<number>;
  active: number;
  showLabels: boolean;
  pointer: Pointer;
  running: boolean;
};

export default function Scene({ progress, active, showLabels, pointer, running }: SceneProps) {
  return (
    <Canvas
      dpr={[1, 2]}
      frameloop={running ? "always" : "never"}
      shadows
      camera={{ fov: FOV, near: 0.6, far: 400, position: [0, 12, 40] }}
      gl={{ antialias: true }}
      aria-hidden="true"
    >
      {/* Image-based light from a real interior (CC0 HDRI), kept low — the window does the drama. */}
      <color attach="background" args={["#0A0908"]} />
      <Environment files={HDRI_URL} environmentIntensity={0.12} />
      <hemisphereLight args={["#DCDDE0", "#0A0A0A", 0.08]} />
      <Suspense fallback={null}>
        <Rig progress={progress} active={active} wide={showLabels} />
        <Room progress={progress} />
        <Device progress={progress} />
        <Display progress={progress} active={active} pointer={pointer} />
      </Suspense>
      <EffectComposer multisampling={4}>
        <N8AO aoRadius={1.6} distanceFalloff={1.2} intensity={2.4} halfRes />
        {/* Focus on the desk; the curtains behind fall slightly soft, like a photo. */}
        <DepthOfField target={[0, 0, -3]} worldFocusRange={46} bokehScale={2.5} />
        <Bloom luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.9} mipmapBlur />
        <Vignette offset={0.28} darkness={0.72} />
        <Noise opacity={0.018} />
      </EffectComposer>
    </Canvas>
  );
}

/* Camera --------------------------------------------------------------------------------- */

function Rig({
  progress,
  active,
  wide,
}: {
  progress: MotionValue<number>;
  active: number;
  /** Wide screens leave room on the right for the layer index; phones frame tighter. */
  wide: boolean;
}) {
  const { camera, size } = useThree();
  const state = useRef({
    el: DESK_EL,
    az: DESK_AZ,
    r: 40,
    ty: DESK_LOOK.y,
    tx: DESK_LOOK.x,
    tz: DESK_LOOK.z,
    shift: 0,
  });
  const target = useMemo(() => new THREE.Vector3(), []);
  const lerp = THREE.MathUtils.lerp;

  useFrame((_, dt) => {
    const p = progress.get();
    const tilt = phase(p, TL.tilt);
    const e = spread(p);
    const steps = phase(p, TL.steps);
    const back = phase(p, TL.reassemble);
    const approach = phase(p, TL.approach);
    const retreat = phase(p, TL.retreat);

    // Distance that fits the device in view (with margin) for this aspect ratio.
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const aspect = size.width / size.height;
    const fit = Math.max((BODY_D + 1.4) / (2 * tan), (BODY_W + 1.4) / (2 * tan * aspect));

    // Wide shot of the desk → push in over the screen → 3/4 view, backing off as the stack grows;
    // slow orbit while stepping through.
    const deskR = fit * (wide ? 3.2 : 2.9);
    let el = lerp(lerp(DESK_EL, 56, approach), 30, tilt);
    let az = lerp(lerp(DESK_AZ, -16, approach), 34, tilt) + steps * 18;
    let r = lerp(lerp(deskR, fit * 1.15, approach), fit * 1.4, tilt) * lerp(1, 1.5, e);
    let ty = midY(e) + lerp(DESK_LOOK.y, 0, approach);

    if (active !== -1) {
      // Fly in to the focused sheet, keeping all of it in frame.
      r = fit * (active === 0 ? 1.75 : 1.45) * (wide ? 1 : 0.72);
      el = 34;
      ty = sheetY(active, 1) + (active === 0 ? 0.6 : 0);
    }
    if (back > 0) {
      // Settle into a closing beauty shot as the tablet reassembles.
      el = lerp(el, 46, back);
      az = lerp(az, 64, back);
      r = lerp(r, fit * 1.5, back);
    }
    if (retreat > 0) {
      // …then pull all the way back out to the desk for the closing statement.
      el = lerp(el, DESK_EL, retreat);
      az = lerp(az, DESK_AZ + 4, retreat);
      r = lerp(r, deskR, retreat);
      ty = lerp(ty, DESK_LOOK.y, retreat);
    }
    // Slide the view so the stack sits left of centre, leaving room for the index on the right.
    const deskWeight = 1 - approach + retreat; // 1 in the desk shots, 0 in between
    const shift = wide ? 2.2 * tilt * (1 - back) : 0;
    const tx = DESK_LOOK.x * deskWeight;
    const tz = DESK_LOOK.z * deskWeight;

    const s = state.current;
    const k = 3.2;
    s.el = THREE.MathUtils.damp(s.el, el, k, dt);
    s.az = THREE.MathUtils.damp(s.az, az, k, dt);
    s.r = THREE.MathUtils.damp(s.r, r, k, dt);
    s.ty = THREE.MathUtils.damp(s.ty, ty, k, dt);
    s.shift = THREE.MathUtils.damp(s.shift, shift, k, dt);
    s.tx = THREE.MathUtils.damp(s.tx, tx, k, dt);
    s.tz = THREE.MathUtils.damp(s.tz, tz, k, dt);

    const elR = THREE.MathUtils.degToRad(s.el);
    const azR = THREE.MathUtils.degToRad(s.az);
    // Shift along the camera's screen-right direction on the ground plane.
    target.set(Math.cos(azR) * s.shift + s.tx, s.ty, -Math.sin(azR) * s.shift + s.tz);
    camera.position.set(
      target.x + s.r * Math.cos(elR) * Math.sin(azR),
      target.y + s.r * Math.sin(elR),
      target.z + s.r * Math.cos(elR) * Math.cos(azR),
    );
    camera.lookAt(target);
  });

  return null;
}

/* Geometry ------------------------------------------------------------------------------- */

/** Rounded rectangle in the XY plane, centred on the origin, true circular corners. */
function roundedRect(w: number, d: number, r: number) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.absarc(x + w - r, y + r, r, -Math.PI / 2, 0, false);
  s.lineTo(x + w, y + d - r);
  s.absarc(x + w - r, y + d - r, r, 0, Math.PI / 2, false);
  s.lineTo(x + r, y + d);
  s.absarc(x + r, y + d - r, r, Math.PI / 2, Math.PI, false);
  s.lineTo(x, y + r);
  s.absarc(x + r, y + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
}

/** Lay an XY-plane geometry flat (facing +Y), with shape-top pointing to -Z. */
const layFlat = <G extends THREE.BufferGeometry>(g: G) => g.rotateX(-Math.PI / 2);

const geometryCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry) {
  let g = geometryCache.get(key);
  if (!g) {
    g = make();
    geometryCache.set(key, g);
  }
  return g;
}

/**
 * A rounded sheet with thickness, centred on y = 0. Material group 0 = caps (UV-mapped 0..1
 * across the sheet, for textures), group 1 = edges.
 */
function sheetGeometry(w: number, d: number, t: number, r: number) {
  return cached(`sheet:${w}:${d}:${t}:${r}`, () => {
    const g = new THREE.ExtrudeGeometry(roundedRect(w, d, r), {
      depth: t,
      bevelEnabled: false,
      curveSegments: 10,
    });
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const caps = g.groups[0];
    for (let i = caps.start; i < caps.start + caps.count; i++) {
      uv.setXY(i, (pos.getX(i) + w / 2) / w, (pos.getY(i) + d / 2) / d);
    }
    uv.needsUpdate = true;
    return layFlat(g).translate(0, -t / 2, 0);
  });
}

/** Tablet chassis: an aluminium frame with a bay for the display, top face at y = 0. */
function bodyGeometry() {
  return cached("body", () => {
    const outer = roundedRect(BODY_W - 2 * BEVEL, BODY_D - 2 * BEVEL, BODY_R - BEVEL);
    outer.holes.push(roundedRect(W + 0.08 + 2 * BEVEL, D + 0.08 + 2 * BEVEL, SR + 0.04 + BEVEL));
    const depth = BODY_T - 2 * BEVEL;
    const g = new THREE.ExtrudeGeometry(outer, {
      depth,
      bevelEnabled: true,
      bevelThickness: BEVEL,
      bevelSize: BEVEL,
      bevelSegments: 4,
      curveSegments: 20,
    });
    return layFlat(g).translate(0, -(depth + BEVEL), 0);
  });
}

/** The black glass bezel: the body's flat top, with the display cut out. */
function bezelGeometry() {
  return cached("bezel", () => {
    const outer = roundedRect(BODY_W - 2 * BEVEL, BODY_D - 2 * BEVEL, BODY_R - BEVEL);
    outer.holes.push(roundedRect(W, D, SR));
    return layFlat(new THREE.ShapeGeometry(outer, 20));
  });
}

function coverGlassGeometry() {
  return cached("glass", () =>
    layFlat(
      new THREE.ShapeGeometry(
        roundedRect(BODY_W - 2 * BEVEL, BODY_D - 2 * BEVEL, BODY_R - BEVEL),
        20,
      ),
    ),
  );
}

/** Flat rounded-rectangle face (XZ plane, facing +Y), e.g. a trackpad or a screen's glass. */
function flatRounded(w: number, d: number, r: number) {
  return cached(`flat:${w}:${d}:${r}`, () =>
    layFlat(new THREE.ShapeGeometry(roundedRect(w, d, r), 16)),
  );
}

/** Pull thin decals (legends, grilles) toward the camera so they never fight the surface below. */
const decal = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 } as const;

/* Materials ------------------------------------------------------------------------------ */

const darkSteel = new THREE.MeshStandardMaterial({
  color: "#2A2C30",
  metalness: 1,
  roughness: 0.35,
});
/** MacBook "Space Grey": darker, satin-bead-blasted aluminium. */
const spaceGrey = new THREE.MeshStandardMaterial({
  color: "#5B5E64",
  metalness: 1,
  roughness: 0.38,
});
const aluminium = new THREE.MeshStandardMaterial({
  color: "#6A6D74",
  metalness: 0.95,
  roughness: 0.3,
});
const blackGlass = new THREE.MeshStandardMaterial({
  color: "#030304",
  metalness: 0.6,
  roughness: 0.08,
});
const sheetEdge = new THREE.MeshStandardMaterial({
  color: "#1C1D22",
  metalness: 0.7,
  roughness: 0.3,
});
const component = new THREE.MeshStandardMaterial({
  color: "#1A1B1F",
  metalness: 0.4,
  roughness: 0.55,
});
const componentTop = new THREE.MeshStandardMaterial({
  color: "#222328",
  metalness: 0.15,
  roughness: 0.7,
});
const board = new THREE.MeshStandardMaterial({ color: "#0F1013", metalness: 0.3, roughness: 0.6 });

/** Cover glass; its opacity is animated per frame (there is only ever one). */
const glassMaterial = new THREE.MeshStandardMaterial({
  color: "#FFFFFF",
  metalness: 1,
  roughness: 0.04,
  transparent: true,
  opacity: 0.12,
  depthWrite: false,
});

/** Crop a region (in plane px) out of a full-screen texture. */
function crop(base: THREE.Texture, [l, t, w, h]: Part["rect"]) {
  const tex = base.clone();
  tex.repeat.set(w / PLANE_W, h / PLANE_H);
  tex.offset.set(l / PLANE_W, 1 - (t + h) / PLANE_H);
  tex.needsUpdate = true;
  return tex;
}

/** A rounded sheet with a texture on top. `materialRef` exposes the cap material for dimming. */
function Sheet({
  w,
  d,
  t = T,
  r,
  map,
  materialRef,
}: {
  w: number;
  d: number;
  t?: number;
  r: number;
  map: THREE.Texture;
  materialRef?: (m: THREE.MeshBasicMaterial | null) => void;
}) {
  const cap = useMemo(() => new THREE.MeshBasicMaterial({ map, toneMapped: false }), [map]);
  return (
    <mesh
      geometry={sheetGeometry(w, d, t, r)}
      material={[cap, sheetEdge]}
      castShadow
      ref={() => materialRef?.(cap)}
    />
  );
}

/* The room ------------------------------------------------------------------------------ */

/*
 * A trader's desk at night: grey oak desk against a glass wall onto a city skyline, an arm lamp on
 * (its spotlight is the key light and casts the shadows), a laptop running a trade terminal, an LED
 * clock showing the real time, a face-down phone and coffee — with the tablet's chart live. The lamp is a CC0 photoscan from
 * Poly Haven (re-finished matte black); everything else is modelled here. See public/scene.
 */
const SCENE = "/scene";
const HDRI_URL = `${SCENE}/hdri/brown_photostudio_02_1k.hdr`;
const LAMP_URL = `${SCENE}/models/desk_lamp_arm_01/desk_lamp_arm_01.gltf`;
useGLTF.preload(LAMP_URL);

const WALL_Z = -10;
const DESK_FRONT_Z = 28;
const UNITS_PER_METRE = 36.7; // tablet: 28 cm ≈ 10.3 units
const LAMP_SCALE = 0.78 * UNITS_PER_METRE * 0.55;
const LAMP_INTENSITY = 2400;

/* Seeded random, so procedural content is identical on every load. */
function rng(seed: number) {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

/** Bump a texture's version so three.js re-uploads it (kept outside components on purpose). */
function refresh(...textures: THREE.Texture[]) {
  for (const t of textures) t.needsUpdate = true;
}

/* Steam ------------------------------------------------------------------------------------ */

/** A soft, irregular wisp: a few blurred blobs, drawn once. */
function steamTexture() {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  const rand = rng(3);
  if (ctx) {
    ctx.filter = "blur(10px)";
    for (let i = 0; i < 7; i++) {
      const x = 40 + rand() * 48;
      const y = 30 + rand() * 68;
      const r = 14 + rand() * 18;
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, "rgba(255,255,255,0.55)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  return new THREE.CanvasTexture(canvas);
}

const STEAM_COUNT = 14;
const STEAM_LIFE = 4.2; // seconds

/** Wisps that rise from the coffee, drift, widen and fade; each restarts when it dies. */
function Steam() {
  const texture = useMemo(() => steamTexture(), []);
  const wisps = useMemo(
    () =>
      Array.from({ length: STEAM_COUNT }, (_, i) => {
        const material = new THREE.SpriteMaterial({
          map: texture,
          color: "#E9E4DC",
          transparent: true,
          depthWrite: false,
          opacity: 0,
        });
        return {
          sprite: new THREE.Sprite(material),
          age: (i / STEAM_COUNT) * STEAM_LIFE,
          seed: i * 1.7,
        };
      }),
    [texture],
  );
  useFrame((_, dt) => advanceSteam(wisps, Math.min(dt, 0.05)));
  return (
    <group position-y={1.75}>
      {wisps.map((w, i) => (
        <primitive key={i} object={w.sprite} />
      ))}
    </group>
  );
}

type Wisp = { sprite: THREE.Sprite; age: number; seed: number };

/** Per-frame particle update, kept outside React's render model on purpose. */
function advanceSteam(wisps: Wisp[], dt: number) {
  for (const w of wisps) {
    w.age = (w.age + dt) % STEAM_LIFE;
    const t = w.age / STEAM_LIFE;
    const sway = Math.sin(w.age * 1.3 + w.seed) * 0.35 * t;
    w.sprite.position.set(sway + Math.sin(w.seed) * 0.15, t * 4.2, Math.cos(w.seed) * 0.15);
    const size = 0.7 + t * 2.6;
    w.sprite.scale.set(size, size * 1.3, 1);
    w.sprite.material.rotation = w.seed + t * 0.8;
    // Fade in quickly, linger, fade out.
    w.sprite.material.opacity = 0.13 * Math.min(1, t * 6) * (1 - t) ** 1.5;
  }
}

/* Wedge LED clock ----------------------------------------------------------------------- */

/*
 * A black wooden wedge whose white segment digits glow through the wood: 12-hour time with a
 * blinking colon, AM/PM, the date and a room temperature. Real local time. The face texture is
 * transparent so the grain shows around the digits.
 */
type LiveClock = {
  ctx: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture;
  last: string;
};
const CLOCK_W = 1024;
const CLOCK_H = 420;

function createClock(): LiveClock {
  const canvas = document.createElement("canvas");
  canvas.width = CLOCK_W;
  canvas.height = CLOCK_H;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  return { ctx: canvas.getContext("2d"), texture, last: "" };
}

// Seven segments: a, b, c, d, e, f, g.
const SEGMENTS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abdeg",
  "3": "abcdg",
  "4": "bcfg",
  "5": "acdfg",
  "6": "acdefg",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
};

/** One seven-segment digit with slim, square-ended segments (like the clock in the reference). */
function drawDigit(
  ctx: CanvasRenderingContext2D,
  d: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const t = Math.max(3, w * 0.11); // stroke
  const g = t * 0.55; // gap at joints
  const mid = y + h / 2;
  const on = SEGMENTS[d] ?? "";
  const seg: Record<string, [number, number, number, number]> = {
    a: [x + g, y, w - 2 * g, t],
    b: [x + w - t, y + g, t, h / 2 - 2 * g],
    c: [x + w - t, mid + g, t, h / 2 - 2 * g],
    d: [x + g, y + h - t, w - 2 * g, t],
    e: [x, mid + g, t, h / 2 - 2 * g],
    f: [x, y + g, t, h / 2 - 2 * g],
    g: [x + g, mid - t / 2, w - 2 * g, t],
  };
  for (const k of on) ctx.fillRect(...seg[k]);
}

function drawText7(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  let cx = x;
  for (const ch of text) {
    if (ch === ".") {
      ctx.fillRect(cx - w * 0.12, y + h - w * 0.14, w * 0.14, w * 0.14);
      cx += w * 0.12;
    } else if (ch === "/") {
      ctx.save();
      ctx.translate(cx + w * 0.35, y);
      ctx.transform(1, 0, -0.45, 1, 0, 0);
      ctx.fillRect(w * 0.45, 0, w * 0.12, h);
      ctx.restore();
      cx += w * 0.9;
    } else {
      drawDigit(ctx, ch, cx, y, w, h);
      cx += w * 1.32;
    }
  }
}

/** Redraw when the minute or the colon blink changes. Returns true when the face changed. */
function drawClock(clock: LiveClock, now: Date) {
  const h24 = now.getHours();
  const h12 = h24 % 12 || 12;
  const mm = String(now.getMinutes()).padStart(2, "0");
  const colon = now.getSeconds() % 2 === 0;
  const key = `${h12}${mm}${colon}`;
  if (key === clock.last || !clock.ctx) return false;
  clock.last = key;
  const ctx = clock.ctx;
  ctx.clearRect(0, 0, CLOCK_W, CLOCK_H);
  ctx.fillStyle = "#F4F7FF";
  ctx.shadowColor = "rgba(220,232,255,0.9)";
  ctx.shadowBlur = 14;

  // Time: big digits, no leading zero on the hour.
  const dw = 120;
  const dh = 236;
  const top = 46;
  const hourText = String(h12);
  let x = 150 + (hourText.length === 1 ? dw * 1.32 : 0);
  drawText7(ctx, hourText, x, top, dw, dh);
  x += hourText.length * dw * 1.32;
  if (colon) {
    ctx.fillRect(x + 4, top + dh * 0.28, 16, 16);
    ctx.fillRect(x + 4, top + dh * 0.66, 16, 16);
  }
  drawText7(ctx, mm, x + 44, top, dw, dh);

  // Small readouts.
  ctx.font = "700 52px ui-sans-serif, -apple-system, sans-serif";
  ctx.textBaseline = "top";
  ctx.fillText(h24 < 12 ? "AM" : "PM", 850, top + 4);
  const date = `${now.getMonth() + 1}/${now.getDate()}`;
  drawText7(ctx, date, 70, 316, 38, 70);
  drawText7(ctx, "72.5", 700, 316, 38, 70);
  ctx.font = "700 60px ui-sans-serif, -apple-system, sans-serif";
  ctx.fillText("°F", 900, 312);
  ctx.shadowBlur = 0;
  return true;
}

/** The wedge: an isosceles triangular prism, extruded along x and centred. */
function wedgeGeometry(width: number, depth: number, height: number) {
  return cached(`wedge:${width}:${depth}:${height}`, () => {
    const shape = new THREE.Shape();
    shape.moveTo(depth / 2, 0);
    shape.lineTo(-depth / 2, 0);
    shape.lineTo(0, height);
    shape.closePath();
    const g = new THREE.ExtrudeGeometry(shape, {
      depth: width,
      bevelEnabled: true,
      bevelThickness: 0.06,
      bevelSize: 0.06,
      bevelSegments: 3,
    });
    // Shape x → world z (front is +z), extrusion → world x; centre it.
    return g.rotateY(-Math.PI / 2).translate(width / 2, 0, 0);
  });
}

const matteBlack = new THREE.MeshStandardMaterial({
  color: "#121212",
  roughness: 0.62,
  metalness: 0.15,
});
const ceramicWhite = new THREE.MeshPhysicalMaterial({
  color: "#E9E7E2",
  roughness: 0.32,
  clearcoat: 0.6,
  clearcoatRoughness: 0.2,
  side: THREE.DoubleSide, // the mug is a single turned surface: show its inside wall too
});
const keyCap = new THREE.MeshStandardMaterial({ color: "#151517", roughness: 0.55 });

/** Lathe a profile ([radius, height] in scene units) into a turned object. */
function turned(profile: [number, number][], segments = 64) {
  return new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );
}
/** Mug: outer wall up to the rim, then back down the inside to the floor of the cup. */
const MUG = turned([
  [0, 0],
  [0.84, 0],
  [0.9, 0.08],
  [0.92, 2.0],
  [0.9, 2.04],
  [0.84, 2.02],
  [0.82, 0.22],
  [0, 0.22],
]);

/*
 * MacBook Pro keyboard, in key units (1u = one letter key). Every row is 14.5u wide: a
 * half-height function row with Touch ID, then the real widths for tab, caps, shift, return,
 * command and the inverted-T arrows. One instanced mesh of rounded keycaps.
 */
const KEY_ROWS: number[][] = [
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1], // esc, F1–F12, Touch ID
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.5],
  [1.5, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1.75, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1.75],
  [2.25, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 2.25],
  [1, 1, 1, 1.25, 5, 1.25, 1, 3], // fn ctrl opt cmd space cmd opt [arrows]
];
const KEYBOARD_W = 9.3;
const KEY_PITCH = KEYBOARD_W / 14.5;
const KEY_GAP = 0.09;
const KEYBOARD_D = KEY_PITCH * 5 + KEY_PITCH * 0.55;

const KEY_LABELS: string[][] = [
  ["esc", "F1", "F2", "F3", "F4", "F5", "F6", "F7", "F8", "F9", "F10", "F11", "F12", ""],
  ["`", "1", "2", "3", "4", "5", "6", "7", "8", "9", "0", "-", "=", "delete"],
  ["tab", "Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "[", "]", "\\"],
  ["caps lock", "A", "S", "D", "F", "G", "H", "J", "K", "L", ";", "'", "return"],
  ["shift", "Z", "X", "C", "V", "B", "N", "M", ",", ".", "/", "shift"],
  ["fn", "control", "option", "command", "", "command", "option"],
];
const ARROWS = ["◀", "▲", "▼", "▶"];

type KeySpec = { x: number; z: number; w: number; d: number; label: string };

/** Every key's centre, size and legend, in keyboard-local units. */
const KEY_LAYOUT: KeySpec[] = (() => {
  const list: KeySpec[] = [];
  let z = -KEYBOARD_D / 2;
  KEY_ROWS.forEach((row, r) => {
    const depth = (r === 0 ? 0.55 : 1) * KEY_PITCH;
    let x = -KEYBOARD_W / 2;
    row.forEach((units, k) => {
      const w = units * KEY_PITCH;
      if (r === 5 && units === 3) {
        // Arrows: ← and → are half height at the bottom; ↑ ↓ share the middle column.
        const u = KEY_PITCH;
        const half = depth / 2;
        const spots = [
          [x + u / 2, z + half * 1.5],
          [x + u * 1.5, z + half / 2],
          [x + u * 1.5, z + half * 1.5],
          [x + u * 2.5, z + half * 1.5],
        ];
        spots.forEach(([sx, sz], i) =>
          list.push({ x: sx, z: sz, w: u, d: half, label: ARROWS[i] }),
        );
      } else {
        list.push({ x: x + w / 2, z: z + depth / 2, w, d: depth, label: KEY_LABELS[r][k] ?? "" });
      }
      x += w;
    });
    z += depth;
  });
  return list;
})();

function useLaptopKeys() {
  return useMemo(() => {
    const keys = new THREE.InstancedMesh(
      new RoundedBoxGeometry(1, 1, 1, 2, 0.16),
      keyCap,
      KEY_LAYOUT.length,
    );
    const m = new THREE.Matrix4();
    KEY_LAYOUT.forEach((k, i) => {
      m.makeScale(k.w - KEY_GAP, 0.07, k.d - KEY_GAP).setPosition(k.x, 0, k.z);
      keys.setMatrixAt(i, m);
    });
    keys.receiveShadow = true;
    return keys;
  }, []);
}

/** Legends for every keycap, drawn once to a transparent texture laid over the key tops. */
function keyLegendTexture() {
  const PX = 160; // canvas pixels per scene unit
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(KEYBOARD_W * PX);
  canvas.height = Math.round(KEYBOARD_D * PX);
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "rgba(226,229,234,0.88)";
    for (const k of KEY_LAYOUT) {
      if (!k.label) continue;
      const cx = (k.x + KEYBOARD_W / 2) * PX;
      const cz = (k.z + KEYBOARD_D / 2) * PX;
      const word = k.label.length > 1 && !k.label.startsWith("F") && !ARROWS.includes(k.label);
      ctx.font = word
        ? "500 15px ui-sans-serif, -apple-system, sans-serif"
        : `500 ${k.d < KEY_PITCH * 0.7 ? 14 : 24}px ui-sans-serif, -apple-system, sans-serif`;
      if (word) {
        // Modifier words sit bottom-left (or bottom-right on the right-hand side), like a Mac.
        const right = k.x > 0 && k.label !== "command";
        ctx.textAlign = right ? "right" : "left";
        ctx.textBaseline = "bottom";
        const pad = 10;
        const half = ((k.w - KEY_GAP) * PX) / 2;
        ctx.fillText(
          k.label,
          right ? cx + half - pad : cx - half + pad,
          cz + ((k.d - KEY_GAP) * PX) / 2 - 8,
        );
      } else {
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(k.label, cx, cz);
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/** Speaker grille: a fine grid of perforations, transparent between the holes. */
function grilleTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 512;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#050506";
    for (let y = 4; y < 512; y += 9) {
      for (let x = 4 + ((y / 9) % 2) * 4; x < 64; x += 9) {
        ctx.beginPath();
        ctx.arc(x, y, 1.9, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 8;
  return tex;
}

/**
 * A 14" aluminium laptop, lid open about 110°, showing the code editor — the product on the
 * tablet, the code behind it on the laptop. Units: ~31 × 22 cm footprint.
 */
function Laptop() {
  const keys = useLaptopKeys();
  const grille = useMemo(() => grilleTexture(), []);
  const legends = useMemo(() => keyLegendTexture(), []);
  const screen = useTexture(LAPTOP_SCREEN, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
  });
  const BW = 11.4; // 31 cm
  const BD = 8.1; // 22 cm
  const BT = 0.4;
  const LD = 7.6; // lid height
  const deckZ = -0.95; // keyboard centre
  return (
    <group>
      {/* Unibody base: flat sides, large corner radius. */}
      <mesh
        geometry={sheetGeometry(BW, BD, BT, 0.42)}
        material={[spaceGrey, spaceGrey]}
        position-y={BT / 2}
        castShadow
        receiveShadow
      />
      {/* Black keyboard surround, keys, and speaker grilles either side. */}
      <mesh
        geometry={flatRounded(KEYBOARD_W + 0.24, KEYBOARD_D + 0.24, 0.12)}
        position={[0, BT + 0.01, deckZ]}
      >
        <meshStandardMaterial color="#09090A" roughness={0.75} />
      </mesh>
      <primitive object={keys} position={[0, BT + 0.05, deckZ]} />
      <mesh rotation-x={-Math.PI / 2} position={[0, BT + 0.05 + 0.04, deckZ]}>
        <planeGeometry args={[KEYBOARD_W, KEYBOARD_D]} />
        <meshBasicMaterial map={legends} transparent depthWrite={false} {...decal} />
      </mesh>
      {[-1, 1].map((side) => (
        <mesh
          key={side}
          rotation-x={-Math.PI / 2}
          position={[side * (KEYBOARD_W / 2 + 0.55), BT + 0.01, deckZ]}
        >
          <planeGeometry args={[0.52, KEYBOARD_D + 0.1]} />
          <meshBasicMaterial
            map={grille}
            transparent
            opacity={0.85}
            depthWrite={false}
            {...decal}
          />
        </mesh>
      ))}
      {/* Glass trackpad. */}
      <mesh geometry={flatRounded(5.4, 3.2, 0.18)} position={[0, BT + 0.01, 2.45]} receiveShadow>
        <meshPhysicalMaterial
          color="#55585E"
          metalness={0.6}
          roughness={0.28}
          clearcoat={0.6}
          clearcoatRoughness={0.25}
        />
      </mesh>
      {/* Hinge barrel. */}
      <mesh
        position={[0, BT + 0.02, -BD / 2 + 0.16]}
        rotation-z={Math.PI / 2}
        material={darkSteel}
        castShadow
      >
        <cylinderGeometry args={[0.13, 0.13, BW - 2.2, 24]} />
      </mesh>
      {/* Lid, hinged at the back edge, open ~110°. */}
      <group position={[0, BT + 0.02, -BD / 2 + 0.16]} rotation-x={Math.PI / 2 - 0.34}>
        <group position-z={-LD / 2}>
          <mesh
            geometry={sheetGeometry(BW, LD, 0.16, 0.42)}
            material={[spaceGrey, spaceGrey]}
            castShadow
            receiveShadow
          />
          {/* Black glass front, edge to edge. */}
          <mesh geometry={flatRounded(BW - 0.06, LD - 0.06, 0.4)} position-y={0.09}>
            <primitive object={blackGlass} attach="material" />
          </mesh>
          {/* Display: a trader's GPTChart, on a different market to the tablet. */}
          <mesh rotation-x={-Math.PI / 2} position={[0, 0.1, 0.12]}>
            <planeGeometry args={[10.95, 6.85]} />
            <meshBasicMaterial map={screen} color="#D2D4D9" toneMapped={false} />
          </mesh>
          {/* Notch with the camera, over the menu bar. */}
          <mesh geometry={flatRounded(1.25, 0.34, 0.12)} position={[0, 0.11, 0.12 - 3.425 + 0.1]}>
            <meshBasicMaterial color="#000000" />
          </mesh>
          <mesh position={[0, 0.115, 0.12 - 3.425 + 0.1]} rotation-x={-Math.PI / 2}>
            <circleGeometry args={[0.045, 20]} />
            <meshStandardMaterial color="#1C2433" metalness={0.8} roughness={0.1} />
          </mesh>
          {/* Glossy cover glass, to catch the lamp. */}
          <mesh geometry={flatRounded(BW - 0.06, LD - 0.06, 0.4)} position-y={0.125}>
            <meshPhysicalMaterial
              color="#FFFFFF"
              transparent
              opacity={0.06}
              depthWrite={false}
              roughness={0.04}
              metalness={0}
              clearcoat={1}
            />
          </mesh>
        </group>
      </group>
    </group>
  );
}

const titanium = new THREE.MeshStandardMaterial({ color: "#9C9892", metalness: 1, roughness: 0.3 });
const frostedGlass = new THREE.MeshPhysicalMaterial({
  color: "#6E6C67",
  roughness: 0.55,
  clearcoat: 0.4,
  clearcoatRoughness: 0.5,
});
const lensGlass = new THREE.MeshPhysicalMaterial({
  color: "#050507",
  roughness: 0.05,
  clearcoat: 1,
  clearcoatRoughness: 0.02,
});

/** iPhone Pro-sized (≈ 7.2 × 14.7 cm), lying face down — so we see its back. */
function IPhone() {
  const W = 2.6; // 71 mm
  const L = 5.4; // 147 mm
  const H = 0.3; // 8 mm
  return (
    <group>
      {/* Flat titanium sides, big corner radius; frosted glass back on top (face down). */}
      <mesh
        geometry={sheetGeometry(W, L, H, 0.4)}
        material={[frostedGlass, titanium]}
        position-y={H / 2}
        castShadow
        receiveShadow
      />
      {/* Camera plateau, top-left of the back (the phone's top points away from us). */}
      <group position={[-W / 2 + 0.78, H, -L / 2 + 0.78]}>
        <mesh
          geometry={sheetGeometry(1.36, 1.36, 0.06, 0.32)}
          material={[frostedGlass, frostedGlass]}
          position-y={0.03}
          castShadow
        />
        {/* The triangle of lenses: two stacked on the left, one on the right. */}
        {[
          [-0.3, -0.3],
          [-0.3, 0.3],
          [0.3, 0],
        ].map(([x, z], i) => (
          <group key={i} position={[x, 0.06, z]}>
            <mesh material={titanium} position-y={0.06} castShadow>
              <cylinderGeometry args={[0.27, 0.28, 0.12, 48]} />
            </mesh>
            <mesh material={lensGlass} position-y={0.121}>
              <circleGeometry args={[0.2, 40]} />
            </mesh>
            <mesh position-y={0.122} rotation-x={-Math.PI / 2}>
              <ringGeometry args={[0.07, 0.11, 32]} />
              <meshStandardMaterial color="#1B2333" metalness={0.6} roughness={0.1} />
            </mesh>
          </group>
        ))}
        {/* Flash and LiDAR. */}
        <mesh position={[0.32, 0.065, -0.44]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.08, 24]} />
          <meshStandardMaterial color="#E4DDC8" roughness={0.4} />
        </mesh>
        <mesh material={lensGlass} position={[0.32, 0.065, 0.44]} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.08, 24]} />
        </mesh>
      </group>
    </group>
  );
}

function useFinishedModel(url: string, finish: (mesh: THREE.Mesh) => void) {
  const { scene } = useGLTF(url);
  return useMemo(() => {
    const root = scene.clone(true);
    root.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        finish(mesh);
      }
    });
    return root;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- finish is a stable module function
  }, [scene]);
}

/**
 * The scanned lamp is orange: re-finish it matte black. Its bulb is hidden — the spotlight sits
 * where the bulb was, and a visible bulb only glints through small gaps in the scanned shade.
 */
function finishLamp(mesh: THREE.Mesh) {
  const isBulb = (mesh.material as THREE.Material).name.includes("light");
  mesh.userData.bulb = isBulb;
  mesh.material = matteBlack;
  if (isBulb) {
    mesh.visible = false;
    mesh.castShadow = false;
  }
}

/**
 * The room is laid out around its own origin and then offset, so the tablet (which stays at the
 * world origin for the teardown) lands front-right on the desk.
 */
const MAT_T = 0.11; // 3 mm rubber desk mat
// Lowered by the mat's thickness, so the mat's top is the surface the tablet rests on.
const ROOM_OFFSET: [number, number, number] = [-5, -MAT_T, -9];

const OAK = `${SCENE}/textures/grey_oak_veneer_01`;

/** Grey oak veneer (CC0 scan) for the desk top: colour, roughness and normal, tiled across it. */
function useDeskTop() {
  return useTexture(
    { map: `${OAK}_diff.webp`, roughnessMap: `${OAK}_rough.webp`, normalMap: `${OAK}_nor.webp` },
    (loaded) => {
      for (const tex of Array.isArray(loaded) ? loaded : [loaded]) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(3, 1.4);
        tex.anisotropy = 16;
      }
    },
  );
}

const MAT = { x: 4, z: 3, w: 24, d: 18 };
const MAT_STITCH: [number, number, number][] = roundedRect(MAT.w - 0.5, MAT.d - 0.5, 0.5)
  .getPoints(10)
  .map((v) => [v.x, MAT_T / 2 + 0.006, -v.y]);

/** Fine pebbled texture for the rubber, used as a bump map. */
function rubberBump() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(size, size);
    const rand = rng(5);
    for (let i = 0; i < size * size; i++) {
      const v = 110 + rand() * 60;
      img.data.set([v, v, v, 255], i * 4);
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 18);
  return tex;
}
const matRubber = new THREE.MeshStandardMaterial({
  color: "#121213",
  roughness: 0.88,
  bumpMap: typeof document === "undefined" ? null : rubberBump(),
  bumpScale: 0.6,
});
const matEdge = new THREE.MeshStandardMaterial({ color: "#0A0A0B", roughness: 0.7 });

const LINEN = `${SCENE}/textures/rough_linen`;

/** Linen weave (CC0 scan): normal + roughness only — the colour is set on the material. */
function useLinen() {
  return useTexture(
    { normalMap: `${LINEN}_nor.webp`, roughnessMap: `${LINEN}_rough.webp` },
    (loaded) => {
      for (const tex of Array.isArray(loaded) ? loaded : [loaded]) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(14, 7);
        tex.anisotropy = 16;
      }
    },
  );
}

/**
 * Ripple-fold curtain: evenly spaced, rounded pleats (like a hotel blackout track), with a
 * slight long sway and a hem that kicks out a little at the bottom.
 */
function curtainGeometry(width: number, height: number) {
  const g = new THREE.PlaneGeometry(width, height, 720, 24);
  const pos = g.attributes.position;
  const pleat = 3.4; // pleat spacing
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = 1 - (y / height + 0.5); // 0 at the top, 1 at the hem
    const ripple = Math.sin((x / pleat) * Math.PI * 2);
    const sway = Math.sin(x * 0.07 + 0.8) * 0.25;
    pos.setZ(i, ripple * (0.55 + 0.12 * t) + sway);
  }
  g.computeVertexNormals();
  return g;
}

/* The opening: curtains part between these x positions (room-local), behind the laptop's right. */
const CURTAIN_GAP = { x: 8, width: 12 };
const CURTAIN_PANELS = [
  { x: (-60 + CURTAIN_GAP.x) / 2, width: CURTAIN_GAP.x + 60 },
  {
    x: (CURTAIN_GAP.x + CURTAIN_GAP.width + 60) / 2,
    width: 60 - CURTAIN_GAP.x - CURTAIN_GAP.width,
  },
];

/** A low, slow ripple as a normal map — just enough to make the refraction feel liquid. */
function rippleNormalTexture() {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = (x / size) * Math.PI * 2;
        const v = (y / size) * Math.PI * 2;
        // Slopes of a sum of soft waves.
        const dx = Math.cos(u * 2 + v) * 0.5 + Math.cos(u * 3 - v * 2) * 0.3;
        const dy = Math.cos(v * 2 - u) * 0.5 + Math.cos(v * 3 + u * 2) * 0.3;
        const i = (y * size + x) * 4;
        img.data[i] = 128 + dx * 60;
        img.data[i + 1] = 128 + dy * 60;
        img.data[i + 2] = 255;
        img.data[i + 3] = 255;
      }
    }
    ctx.putImageData(img, 0, 0);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 4);
  return tex;
}

/** Real refractive glass: it bends the night view behind it, with a clear, glossy surface. */
const windowGlass = new THREE.MeshPhysicalMaterial({
  color: "#DCE4EE",
  transmission: 1,
  thickness: 0.8,
  ior: 1.45,
  roughness: 0.02,
  metalness: 0,
  clearcoat: 1,
  clearcoatRoughness: 0.03,
  normalMap: typeof document === "undefined" ? null : rippleNormalTexture(),
  normalScale: new THREE.Vector2(0.18, 0.18),
});
const mullion = new THREE.MeshStandardMaterial({
  color: "#0C0C0D",
  roughness: 0.5,
  metalness: 0.6,
});

/** A whisper of sheen on the glass: two faint diagonal bands and the lamp's warm reflection. */
function glassSheenTexture() {
  const w = 256;
  const h = 1280;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, w, h);
    // Long diagonal sheen bands.
    ctx.save();
    ctx.filter = "blur(18px)";
    for (const [x, a] of [
      [70, 0.03],
      [190, 0.015],
    ] as const) {
      ctx.fillStyle = `rgba(190,205,225,${a})`;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 40, 0);
      ctx.lineTo(x - 120, h);
      ctx.lineTo(x - 160, h);
      ctx.fill();
    }
    // The desk lamp's warm reflection, low in the pane.
    const lamp = ctx.createRadialGradient(70, h * 0.78, 0, 70, h * 0.78, 90);
    lamp.addColorStop(0, "rgba(255,226,190,0.14)");
    lamp.addColorStop(1, "rgba(255,226,190,0)");
    ctx.fillStyle = lamp;
    ctx.fillRect(0, h * 0.6, w, h * 0.4);
    ctx.restore();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Pitch-black night outside, with just enough detail: a faint skyline and sparse lights. */
function nightViewTexture() {
  const w = 2048;
  const h = 768;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  const rand = rng(404);
  if (ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#020306");
    sky.addColorStop(0.55, "#06080E");
    sky.addColorStop(0.62, "#0A0D15"); // faint glow on the horizon
    sky.addColorStop(1, "#020204");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
    // Skyline silhouette, barely lighter than the sky, and its windows.
    let x = 0;
    while (x < w) {
      const bw = 30 + rand() * 90;
      const bh = 60 + rand() * 260 * (rand() < 0.15 ? 1.8 : 1);
      const top = h * 0.64 - bh;
      ctx.fillStyle = "#07090F";
      ctx.fillRect(x, top, bw, h - top);
      for (let wy = top + 8; wy < h * 0.64; wy += 9) {
        for (let wx = x + 5; wx < x + bw - 5; wx += 8) {
          if (rand() < 0.1) {
            ctx.fillStyle = rand() < 0.75 ? "rgba(255,196,130,0.8)" : "rgba(190,215,255,0.75)";
            ctx.fillRect(wx, wy, 2.5, 3);
          }
        }
      }
      if (bh > 280 && rand() < 0.6) {
        ctx.fillStyle = "rgba(255,60,50,0.9)"; // aircraft warning light
        ctx.fillRect(x + bw / 2 - 2, top - 4, 4, 4);
      }
      x += bw + rand() * 12;
    }
    // Distant street lights below the skyline.
    for (let i = 0; i < 900; i++) {
      ctx.fillStyle = `rgba(255,${170 + rand() * 50},${100 + rand() * 60},${0.3 + rand() * 0.5})`;
      ctx.fillRect(rand() * w, h * 0.66 + rand() * h * 0.3, 2, 2);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/* Cable management ------------------------------------------------------------------------ */

const cableMaterial = new THREE.MeshStandardMaterial({ color: "#121214", roughness: 0.62 });
const CABLE_R = 0.07; // ~2.5 mm

/** A cable following a smooth curve through points (room-local), resting on the surfaces. */
function Cable({ points }: { points: [number, number, number][] }) {
  const geometry = useMemo(
    () =>
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))),
        160,
        CABLE_R,
        10,
      ),
    [points],
  );
  return <mesh geometry={geometry} material={cableMaterial} castShadow receiveShadow />;
}

const MAT_TOP = TABLE_Y + MAT_T;
const ON_MAT = MAT_TOP + CABLE_R;
const ON_DESK = TABLE_Y + CABLE_R;
const RACEWAY = { x0: -5.6, x1: 13.8, z: -9.0, h: 0.34, w: 0.72 };

const CABLES: [number, number, number][][] = [
  // MacBook, from its left-side USB-C port, clipped at the mat edge, into the raceway.
  [
    [-6.05, MAT_TOP + 0.2, -3.3],
    [-6.6, MAT_TOP + 0.1, -3.45],
    [-7.15, ON_MAT, -4.2],
    [-7.25, ON_MAT, -5.2],
    [-7.3, ON_MAT, -5.85],
    [-7.3, ON_DESK, -6.35],
    [-7.05, ON_DESK, -7.7],
    [-6.3, ON_DESK, -8.55],
    [-5.55, TABLE_Y + 0.17, -8.95],
  ],
  // Lamp cord, from the back of its base.
  [
    [-9.6, ON_DESK, -6.7],
    [-9.4, ON_DESK, -7.6],
    [-8.4, ON_DESK, -8.4],
    [-6.9, ON_DESK, -8.85],
    [-5.55, TABLE_Y + 0.1, -9.08],
  ],
  // Clock, from the back of the wedge, off the mat and into the far end of the raceway.
  [
    [12.55, MAT_TOP + 0.12, -4.2],
    [12.8, ON_MAT, -4.8],
    [13.0, ON_MAT, -5.85],
    [13.1, ON_DESK, -6.35],
    [13.35, ON_DESK, -7.6],
    [13.75, ON_DESK, -8.5],
    [13.85, TABLE_Y + 0.17, -8.95],
  ],
];

function CableManagement() {
  const length = RACEWAY.x1 - RACEWAY.x0;
  return (
    <group>
      {/* Low-profile raceway along the back edge of the desk. */}
      <mesh
        position={[(RACEWAY.x0 + RACEWAY.x1) / 2, TABLE_Y + RACEWAY.h / 2, RACEWAY.z]}
        material={matteBlack}
        castShadow
        receiveShadow
      >
        <boxGeometry args={[length, RACEWAY.h, RACEWAY.w]} />
      </mesh>
      {/* Its lid seam, and open ends where the cables go in. */}
      <mesh
        position={[(RACEWAY.x0 + RACEWAY.x1) / 2, TABLE_Y + RACEWAY.h + 0.002, RACEWAY.z + 0.18]}
        rotation-x={-Math.PI / 2}
      >
        <planeGeometry args={[length, 0.02]} />
        <meshBasicMaterial color="#050506" />
      </mesh>
      {CABLES.map((points, i) => (
        <Cable key={i} points={points} />
      ))}
      {/* USB-C plug at the MacBook. */}
      <mesh
        position={[-5.92, MAT_TOP + 0.2, -3.28]}
        rotation-z={Math.PI / 2}
        material={cableMaterial}
      >
        <capsuleGeometry args={[0.1, 0.32, 6, 12]} />
      </mesh>
      {/* Aluminium cable clip holding the MacBook cable at the mat edge. */}
      <mesh position={[-7.27, MAT_TOP + 0.1, -5.25]} castShadow receiveShadow>
        <boxGeometry args={[0.56, 0.2, 0.42]} />
        <primitive object={spaceGrey} attach="material" />
      </mesh>
    </group>
  );
}

function Room({ progress }: { progress: MotionValue<number> }) {
  const deskTop = useDeskTop();
  const lamp = useFinishedModel(LAMP_URL, finishLamp);
  const clock = useMemo(() => createClock(), []);
  const lampLight = useRef<THREE.SpotLight>(null);
  const linen = useLinen();
  const nightView = useMemo(() => nightViewTexture(), []);
  const glassSheen = useMemo(() => glassSheenTexture(), []);
  const washTarget = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(2, TABLE_Y + 4, WALL_Z - 1);
    return o;
  }, []);
  const lampTarget = useMemo(() => {
    const o = new THREE.Object3D();
    o.position.set(-ROOM_OFFSET[0] + 0.5, TABLE_Y, -ROOM_OFFSET[2] - 1); // on the tablet
    return o;
  }, []);

  // Put the spotlight inside the lamp's head, wherever the scanned bulb ends up after placement.
  useLayoutEffect(() => {
    lamp.updateWorldMatrix(true, true);
    let bulb: THREE.Object3D | undefined;
    lamp.traverse((o) => {
      if (o.userData.bulb) bulb = o;
    });
    if (bulb && lampLight.current) {
      const world = new THREE.Box3().setFromObject(bulb).getCenter(new THREE.Vector3());
      lampLight.current.position.copy(lampLight.current.parent?.worldToLocal(world) ?? world);
    }
  }, [lamp]);

  useFrame(() => {
    // While the stack is apart the lamp dims, so the room recedes behind the layers and the
    // index; it comes back up for the closing shot.
    const apart = spread(progress.get());
    if (lampLight.current) {
      lampLight.current.intensity = LAMP_INTENSITY * (1 - 0.6 * apart);
    }
    if (drawClock(clock, new Date())) refresh(clock.texture);
  });

  const deskDepth = DESK_FRONT_Z - WALL_Z;
  return (
    <group position={ROOM_OFFSET}>
      {/* Desk: light-grey matte top, dark edges. Box faces: +x, -x, top, bottom, front, back. */}
      <mesh position={[0, TABLE_Y - 0.7, WALL_Z + deskDepth / 2]} receiveShadow castShadow>
        <boxGeometry args={[60, 1.4, deskDepth]} />
        <meshStandardMaterial attach="material-0" color="#1A1A1A" roughness={0.7} />
        <meshStandardMaterial attach="material-1" color="#1A1A1A" roughness={0.7} />
        <meshPhysicalMaterial
          attach="material-2"
          {...deskTop}
          map-colorSpace={THREE.SRGBColorSpace}
          color="#8C8C8A"
          normalScale={[0.6, 0.6]}
          clearcoat={0.08}
          clearcoatRoughness={0.6}
        />
        <meshStandardMaterial attach="material-3" color="#050505" roughness={1} />
        <meshStandardMaterial attach="material-4" color="#2A2A29" roughness={0.6} />
        <meshStandardMaterial attach="material-5" color="#1A1A1A" roughness={0.7} />
      </mesh>

      {/* Black rubber desk mat under the laptop, tablet, phone and mug. */}
      <group position={[MAT.x, TABLE_Y + MAT_T / 2, MAT.z]}>
        <mesh
          geometry={sheetGeometry(MAT.w, MAT.d, MAT_T, 0.7)}
          material={[matRubber, matEdge]}
          receiveShadow
        />
        <Line
          points={MAT_STITCH}
          color="#2B2B2D"
          lineWidth={1.1}
          dashed
          dashSize={0.16}
          gapSize={0.1}
        />
      </group>

      {/* Night view through the glass: near-black sky, a faint skyline and scattered lights. */}
      <mesh position={[12, TABLE_Y + 14, WALL_Z - 70]}>
        <planeGeometry args={[220, 80]} />
        <meshBasicMaterial map={nightView} toneMapped={false} />
      </mesh>
      {/* The glass in the opening: streaks, faint smudges and the lamp's warm reflection. */}
      <mesh position={[CURTAIN_GAP.x + CURTAIN_GAP.width / 2, TABLE_Y + 20, WALL_Z - 1.95]}>
        <planeGeometry args={[CURTAIN_GAP.width + 2, 60]} />
        <meshBasicMaterial
          map={glassSheen}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
          toneMapped={false}
        />
      </mesh>
      {/* Floor-to-ceiling glass behind the curtains, with a mullion in the opening. */}
      <mesh
        position={[CURTAIN_GAP.x + CURTAIN_GAP.width / 2, TABLE_Y + 20, WALL_Z - 2]}
        material={windowGlass}
      >
        <planeGeometry args={[CURTAIN_GAP.width + 4, 60]} />
      </mesh>
      <mesh position={[CURTAIN_GAP.x + 4, TABLE_Y + 20, WALL_Z - 1.9]} material={mullion}>
        <boxGeometry args={[0.28, 60, 0.3]} />
      </mesh>

      {/* Ripple-fold curtains in a graphite linen, drawn open a little; a grazing light above. */}
      {CURTAIN_PANELS.map(({ x, width }) => (
        <mesh
          key={x}
          geometry={curtainGeometry(width, 60)}
          position={[x, TABLE_Y + 20, WALL_Z - 0.8]}
          receiveShadow
        >
          <meshPhysicalMaterial
            {...linen}
            color="#2B2C30"
            roughness={1}
            normalScale={[0.9, 0.9]}
            sheen={0.7}
            sheenColor="#6A6D75"
            sheenRoughness={0.45}
          />
        </mesh>
      ))}
      <primitive object={washTarget} />
      <spotLight
        position={[2, TABLE_Y + 34, WALL_Z + 6]}
        target={washTarget}
        color="#FFE7CF"
        intensity={900}
        angle={1.05}
        penumbra={1}
        decay={2}
        distance={70}
      />

      {/* Lamp — the key light, aimed at the tablet. */}
      {/*
        The scan is a clamp lamp: sink its clamp into the desk (model y 0.012 m = top of the
        clamp) and stand it on a weighted round base instead. Base sizes are in model metres.
      */}
      <group
        position={[-9.5, TABLE_Y - 0.012 * LAMP_SCALE, -5.5]}
        rotation-y={0.9 + Math.PI}
        scale={LAMP_SCALE}
      >
        <primitive object={lamp} />
        <mesh material={matteBlack} position={[0, 0.012 + 0.009, 0.012]} castShadow receiveShadow>
          <cylinderGeometry args={[0.07, 0.075, 0.018, 64]} />
        </mesh>
        <mesh material={matteBlack} position={[0, 0.012 + 0.024, 0.012]} castShadow>
          <cylinderGeometry args={[0.016, 0.02, 0.012, 32]} />
        </mesh>
      </group>
      <primitive object={lampTarget} />
      <spotLight
        ref={lampLight}
        target={lampTarget}
        color="#FFF2E2"
        intensity={LAMP_INTENSITY}
        angle={0.72}
        penumbra={0.7}
        decay={2}
        distance={90}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0001}
        shadow-normalBias={0.004}
        shadow-camera-near={0.5}
        shadow-camera-far={80}
      />

      <CableManagement />

      {/* Laptop, back centre — the code behind the product. */}
      <group position={[0, TABLE_Y + MAT_T, -1.6]} rotation-y={0.04}>
        <Laptop />
      </group>

      {/* Wedge clock in black-stained wood, digits glowing through its front face. */}
      <group position={[11.6, TABLE_Y + MAT_T, -3.2]} rotation-y={-0.78}>
        <mesh geometry={wedgeGeometry(6.2, 2.8, 2.6)} castShadow receiveShadow>
          <meshStandardMaterial
            color="#141414"
            roughness={0.72}
            normalMap={deskTop.normalMap}
            normalScale={[0.8, 0.8]}
          />
        </mesh>
        {/*
          The front face runs from (z 1.4, y 0) up to the ridge (z 0, y 2.6); its outward normal
          is (y 0.474, z 0.880). Sit the digits 0.08 out from the face's middle, past the bevel.
        */}
        <mesh position={[0, 1.3 + 0.038, 0.7 + 0.07]} rotation-x={-Math.atan2(1.4, 2.6)}>
          <planeGeometry args={[5.6, 2.3]} />
          <meshBasicMaterial
            map={clock.texture}
            transparent
            depthWrite={false}
            toneMapped={false}
            {...decal}
          />
        </mesh>
      </group>

      {/* iPhone, face down: titanium frame, frosted glass back, triple-camera bump. */}
      <group position={[14.2, TABLE_Y + MAT_T, 4.4]} rotation-y={-0.3}>
        <IPhone />
      </group>

      {/* Coffee, still steaming. */}
      <group position={[-5.8, TABLE_Y + MAT_T, 8.6]} rotation-y={-2.4} scale={1.6}>
        <Steam />
        <mesh geometry={MUG} material={ceramicWhite} castShadow receiveShadow />
        {/* Handle: a half-ring on its side, ends meeting the wall. */}
        <mesh
          position={[0.9, 1.08, 0]}
          rotation-z={-Math.PI / 2}
          material={ceramicWhite}
          castShadow
        >
          <torusGeometry args={[0.5, 0.11, 18, 48, Math.PI]} />
        </mesh>
        <mesh position-y={1.62} rotation-x={-Math.PI / 2}>
          <circleGeometry args={[0.82, 48]} />
          <meshPhysicalMaterial color="#120B07" roughness={0.08} clearcoat={1} />
        </mesh>
      </group>
    </group>
  );
}

/* The tablet ----------------------------------------------------------------------------- */

function Device({ progress }: { progress: MotionValue<number> }) {
  const glass = useRef<THREE.Mesh>(null);

  useFrame(() => {
    // The cover glass lifts off first, and drops back on at the very end.
    const p = progress.get();
    const g = phase(p, TL.glass) * (1 - phase(p, [0.85, 0.9]));
    if (glass.current) {
      glass.current.position.y = 0.012 + g * 6;
      glass.current.rotation.set(-0.12 * g, 0, 0.05 * g);
    }
    glassMaterial.opacity = 0.12 * (1 - g);
  });

  const floorY = -BODY_T + 0.03;
  const floorTop = floorY + 0.025;
  return (
    <group>
      <mesh geometry={bodyGeometry()} material={aluminium} castShadow receiveShadow />
      {/* Back plate sealing the bay: matte dark inside (caps), aluminium edges. */}
      <mesh
        geometry={sheetGeometry(W + 0.1, D + 0.1, 0.05, SR + 0.05)}
        material={[board, aluminium]}
        position-y={floorY}
      />
      <mesh geometry={bezelGeometry()} material={blackGlass} position-y={0.006} />
      {/* Front camera. */}
      <mesh position={[0, 0.008, -(D / 2 + BEZEL / 2)]} rotation-x={-Math.PI / 2}>
        <circleGeometry args={[0.05, 24]} />
        <meshStandardMaterial color="#14161C" metalness={0.9} roughness={0.15} />
      </mesh>

      {/* Internals, revealed once the display lifts out. */}
      <group position-y={floorTop}>
        {[-2.7, 1.1].map((x) => (
          <group key={x} position={[x, 0.045, 0]}>
            <mesh material={component}>
              <boxGeometry args={[3.6, 0.09, 4.6]} />
            </mesh>
            <mesh material={componentTop} position-y={0.046} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[3.3, 4.3]} />
            </mesh>
          </group>
        ))}
        <mesh material={board} position={[3.85, 0.02, 0]}>
          <boxGeometry args={[1.6, 0.04, 5.2]} />
        </mesh>
        {[
          [3.85, -1.6, 0.8],
          [3.6, 0.1, 0.45],
          [4.15, 0.1, 0.35],
          [3.85, 1.3, 0.55],
        ].map(([x, z, s]) => (
          <mesh key={`${x}:${z}`} material={componentTop} position={[x, 0.07, z]}>
            <boxGeometry args={[s, 0.06, s]} />
          </mesh>
        ))}
      </group>

      <mesh
        ref={glass}
        geometry={coverGlassGeometry()}
        material={glassMaterial}
        position-y={0.012}
      />
    </group>
  );
}

/* The display stack ---------------------------------------------------------------------- */

function Display({
  progress,
  active,
  pointer,
}: {
  progress: MotionValue<number>;
  active: number;
  pointer: Pointer;
}) {
  const textures = useTexture(TEXTURES);
  useMemo(() => {
    for (const tex of Object.values(textures)) {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 8;
    }
  }, [textures]);

  return (
    <group>
      <VisualSheet
        texture={textures.visual}
        progress={progress}
        active={active}
        pointer={pointer}
      />
      {LAYERS.slice(1).map((layer, i) => (
        <PlainSheet
          key={layer.id}
          index={i + 1}
          texture={textures[layer.id]}
          progress={progress}
          active={active}
          pointer={pointer}
        />
      ))}
    </group>
  );
}

const POINTER_ANCHOR = new THREE.Vector3(W / 2, T / 2, 0); // middle of a sheet's right edge
const scratch = new THREE.Vector3();

/** Imperative per-frame DOM write, kept outside React's render model on purpose. */
function placePointer(dot: HTMLDivElement, line: SVGLineElement, x: number, y: number) {
  dot.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
  line.setAttribute("x2", x.toFixed(1));
  line.setAttribute("y2", y.toFixed(1));
}

/** Shared per-sheet behaviour: position, peel-away, dimming, leader-line anchoring. */
function useSheetMotion(
  index: number,
  progress: MotionValue<number>,
  active: number,
  pointer: Pointer,
) {
  const group = useRef<THREE.Group>(null);
  const materials = useRef<THREE.MeshBasicMaterial[]>([]);
  const peel = useRef(0);
  const bright = useRef(1);
  const { camera, size } = useThree();

  useFrame((_, dt) => {
    const p = progress.get();
    const above = active !== -1 && index < active;
    const focused = active === index;

    // Sheets above the focus lift out of frame; sheets below it dim.
    peel.current = THREE.MathUtils.damp(peel.current, above ? 24 : 0, 3, dt);
    const targetBright = active === -1 || focused ? 1 : 0.28;
    bright.current = THREE.MathUtils.damp(bright.current, targetBright, 5, dt);

    if (group.current)
      group.current.position.y = sheetY(index, layerSpread(p, index)) + peel.current;
    for (const m of materials.current) m.color.setScalar(bright.current);

    // The focused sheet carries the leader line from the index column.
    const target = pointer.current;
    if (focused && group.current && target?.dot && target.line) {
      scratch.copy(POINTER_ANCHOR);
      group.current.localToWorld(scratch).project(camera);
      placePointer(
        target.dot,
        target.line,
        ((scratch.x + 1) / 2) * size.width,
        ((1 - scratch.y) / 2) * size.height,
      );
    }
  });

  const addMaterial = (m: THREE.MeshBasicMaterial | null) => {
    if (m && !materials.current.includes(m)) materials.current.push(m);
  };
  return { group, addMaterial, focused: active === index };
}

const OUTLINE: [number, number, number][] = roundedRect(W + 0.12, D + 0.12, SR + 0.06)
  .getPoints(8)
  .map((v) => [v.x, T / 2 + 0.01, -v.y]);

function PlainSheet({
  index,
  texture,
  progress,
  active,
  pointer,
}: {
  index: number;
  texture: THREE.Texture;
  progress: MotionValue<number>;
  active: number;
  pointer: Pointer;
}) {
  const { group, addMaterial, focused } = useSheetMotion(index, progress, active, pointer);
  return (
    <group ref={group}>
      <Sheet w={W} d={D} r={SR} map={texture} materialRef={addMaterial} />
      <Line points={OUTLINE} color={ACCENT} lineWidth={2} visible={focused} />
    </group>
  );
}

/* Live chart ------------------------------------------------------------------------------ */

/*
 * The screenshot's candlestick plot is repainted onto a canvas with a live, simulated feed: the
 * last candle ticks, new candles roll in, and the price line and tag follow. Coordinates are in
 * the 1920×1200 screenshot's pixels (scaled if the image differs).
 */
type Candle = { o: number; h: number; l: number; c: number };
type LiveChart = {
  ctx: CanvasRenderingContext2D | null;
  texture: THREE.CanvasTexture;
  candles: Candle[];
  rand: () => number;
  scale: number;
  tickIn: number;
  newIn: number;
};
const CANDLES = 84;
const PLOT = { x: 110, y: 306, w: 1240, h: 820 };
const AXIS = { x: 1352, w: 96 };
const UP = "#38D860";
const DOWN = "#E03030";

function createLiveChart(image: HTMLImageElement): LiveChart {
  const canvas = document.createElement("canvas");
  canvas.width = image.width;
  canvas.height = image.height;
  const ctx = canvas.getContext("2d");
  ctx?.drawImage(image, 0, 0);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  const rand = rng(42);
  const candles: Candle[] = [];
  let price = 61200;
  for (let i = 0; i < CANDLES; i++) {
    const o = price;
    const c = o + (rand() - 0.47) * 150;
    candles.push({ o, c, h: Math.max(o, c) + rand() * 70, l: Math.min(o, c) - rand() * 70 });
    price = c;
  }
  const chart = { ctx, texture, candles, rand, scale: image.width / 1920, tickIn: 0, newIn: 3 };
  drawChart(chart);
  return chart;
}

/** Advance the feed. Returns true when the chart was redrawn. */
function stepChart(chart: LiveChart, dt: number) {
  chart.tickIn -= dt;
  if (chart.tickIn > 0) return false;
  chart.tickIn = 0.25;
  const last = chart.candles[chart.candles.length - 1];
  last.c += (chart.rand() - 0.5) * 32;
  last.h = Math.max(last.h, last.c);
  last.l = Math.min(last.l, last.c);
  chart.newIn -= 0.25;
  if (chart.newIn <= 0) {
    chart.newIn = 3;
    chart.candles.push({ o: last.c, c: last.c, h: last.c, l: last.c });
    chart.candles.shift();
  }
  drawChart(chart);
  return true;
}

function drawChart({ ctx, candles, scale }: LiveChart) {
  if (!ctx) return;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.fillStyle = "#151515";
  ctx.fillRect(PLOT.x, PLOT.y, AXIS.x + AXIS.w - PLOT.x, PLOT.h);

  let max = -Infinity;
  let min = Infinity;
  for (const k of candles) {
    max = Math.max(max, k.h);
    min = Math.min(min, k.l);
  }
  const pad = (max - min) * 0.08;
  max += pad;
  min -= pad;
  const y = (p: number) => PLOT.y + ((max - p) / (max - min)) * PLOT.h;

  // Grid + price axis labels.
  ctx.strokeStyle = "rgba(255,255,255,0.045)";
  ctx.lineWidth = 1;
  ctx.font = "500 17px ui-sans-serif, system-ui, sans-serif";
  ctx.fillStyle = "#6E6E6E";
  ctx.textBaseline = "middle";
  for (let i = 1; i < 7; i++) {
    const gy = PLOT.y + (PLOT.h / 7) * i;
    ctx.beginPath();
    ctx.moveTo(PLOT.x, gy);
    ctx.lineTo(PLOT.x + PLOT.w, gy);
    ctx.stroke();
    ctx.fillText((max - ((max - min) / 7) * i).toFixed(2), AXIS.x + 8, gy);
  }
  for (let i = 1; i < 6; i++) {
    const gx = PLOT.x + (PLOT.w / 6) * i;
    ctx.beginPath();
    ctx.moveTo(gx, PLOT.y);
    ctx.lineTo(gx, PLOT.y + PLOT.h);
    ctx.stroke();
  }

  // Candles.
  const step = PLOT.w / CANDLES;
  candles.forEach((k, i) => {
    const x = PLOT.x + step * i + step / 2;
    const color = k.c >= k.o ? UP : DOWN;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y(k.h));
    ctx.lineTo(x, y(k.l));
    ctx.stroke();
    const top = y(Math.max(k.o, k.c));
    ctx.fillRect(x - step * 0.31, top, step * 0.62, Math.max(1.5, y(Math.min(k.o, k.c)) - top));
  });

  // Live price line and tag.
  const last = candles[candles.length - 1];
  const color = last.c >= last.o ? UP : DOWN;
  const py = y(last.c);
  ctx.strokeStyle = color;
  ctx.setLineDash([5, 5]);
  ctx.beginPath();
  ctx.moveTo(PLOT.x, py);
  ctx.lineTo(PLOT.x + PLOT.w, py);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = color;
  ctx.fillRect(AXIS.x, py - 15, AXIS.w, 30);
  ctx.fillStyle = "#FFFFFF";
  ctx.font = "600 17px ui-sans-serif, system-ui, sans-serif";
  ctx.fillText(last.c.toFixed(2), AXIS.x + 8, py);
  ctx.restore();
}

function VisualSheet({
  texture,
  progress,
  active,
  pointer,
}: {
  texture: THREE.Texture;
  progress: MotionValue<number>;
  active: number;
  pointer: Pointer;
}) {
  const { group, addMaterial } = useSheetMotion(0, progress, active, pointer);
  const chart = useMemo(() => createLiveChart(texture.image as HTMLImageElement), [texture]);
  const parts = useMemo(
    () => PARTS.map((part) => ({ ...part, map: crop(chart.texture, part.rect) })),
    [chart],
  );
  const partRefs = useRef<(THREE.Group | null)[]>([]);
  const socketRefs = useRef<(THREE.Mesh | null)[]>([]);

  useFrame((_, dt) => {
    // Keep the chart live; every crop of the screen shares the same canvas.
    if (stepChart(chart, dt)) refresh(chart.texture, ...parts.map((part) => part.map));

    const p = progress.get();
    const e = phase(p, TL.parts) * (1 - phase(p, TL.reassemble));
    parts.forEach((part, i) => {
      const g = partRefs.current[i];
      if (!g) return;
      const [cx, cz] = centreOf(part.rect);
      // Chips ride along with their parent, then lift out of it.
      const parentTo = part.parent ? PART_BY_ID[part.parent].to : [0, 0, 0];
      const lift = part.chip ? T / 2 + 0.04 : 0;
      g.position.set(
        cx + (parentTo[0] + part.to[0]) * e,
        lift + (parentTo[1] + part.to[1]) * e,
        cz + (parentTo[2] + part.to[2]) * e,
      );
      const [rx, ry, rz] = part.rot ?? [0, 0, 0];
      g.rotation.set(rx * e, ry * e, rz * e);
      // Pop-out details (and the sockets they leave) only exist once things separate.
      if (part.chip) g.visible = e > 0.04;
    });
    for (const socket of socketRefs.current) if (socket) socket.visible = e > 0.04;
  });

  return (
    <group ref={group}>
      {parts.map((part, i) => (
        <group
          key={part.id}
          ref={(g) => {
            partRefs.current[i] = g;
          }}
        >
          <Sheet
            w={part.rect[2] / U}
            d={part.rect[3] / U}
            t={part.chip ? 0.06 : T}
            r={part.chip ? 0.04 : 0.02}
            map={part.map}
            materialRef={addMaterial}
          />
          {/* Empty sockets where this part's pop-out details came from. */}
          {parts
            .filter((chip) => chip.parent === part.id)
            .map((chip) => {
              const [pcx, pcz] = centreOf(part.rect);
              const [ccx, ccz] = centreOf(chip.rect);
              return (
                <mesh
                  key={chip.id}
                  ref={(m) => {
                    socketRefs.current[PARTS.indexOf(PART_BY_ID[chip.id])] = m;
                  }}
                  rotation-x={-Math.PI / 2}
                  position={[ccx - pcx, T / 2 + 0.004, ccz - pcz]}
                  visible={false}
                >
                  <planeGeometry args={[chip.rect[2] / U, chip.rect[3] / U]} />
                  <meshBasicMaterial color="#060607" toneMapped={false} />
                </mesh>
              );
            })}
        </group>
      ))}
    </group>
  );
}
