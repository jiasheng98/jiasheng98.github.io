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
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { HDRLoader } from "three/examples/jsm/loaders/HDRLoader.js";

/*
 * The live scenes behind three of the homepage tiles, built and finished the way the desk and the
 * race are: lit by the same photo studio, with one key lamp, a little bloom, a vignette and grain.
 * Each is its own shot of its project rather than one set re-dressed:
 *
 * - showroom: Steelcase. Low and close, as a product is shot: a task chair with a knit back turning
 *   on a lit plinth, beside an in-store screen showing the store.
 * - battlestation: TTRacing. Over the shoulder of a racing chair, at a curved monitor showing the
 *   store, in the red of the brand's underglow.
 * - flatlay: the continuity planner. Straight down on a pale oak desk in morning light through
 *   blinds: the plan on a tablet among the things a disaster plan is for.
 *
 * Every scene moves a little on its own, and `progress` (0 at rest, 1 while the tile is hovered)
 * moves its camera to a second view.
 */

export type StudioKind = "showroom" | "battlestation" | "flatlay";

const HDRI_URL = "/scene/hdri/brown_photostudio_02_1k.hdr";
const BACKDROP = "#0A0908";
const OAK = "/scene/textures/grey_oak_veneer_01";
const LINEN = "/scene/textures/rough_linen";

type Pose = { eye: [number, number, number]; look: [number, number, number]; fov: number };
type Built = {
  rest: Pose;
  hover: Pose;
  /** How far the camera sways at rest, in metres. */
  sway: number;
  exposure: number;
  /** Runs every frame: t is seconds since the start, h the hover (0–1, eased). */
  update: (t: number, dt: number, h: number) => void;
};
type Kit = {
  scene: THREE.Scene;
  lite: boolean;
  texture: (url: string) => Promise<THREE.Texture>;
  owned: THREE.Texture[];
};

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/* Small helpers --------------------------------------------------------------------------- */

const rbox = (w: number, h: number, d: number, r = 0.01) =>
  new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2) * 0.999);

function put<T extends THREE.Object3D>(
  object: T,
  parent: THREE.Object3D,
  [x, y, z]: [number, number, number],
  [rx, ry, rz]: [number, number, number] = [0, 0, 0],
  shadow = true,
) {
  object.position.set(x, y, z);
  object.rotation.set(rx, ry, rz);
  object.traverse((child) => {
    if ((child as THREE.Mesh).isMesh) {
      child.castShadow = shadow;
      child.receiveShadow = true;
    }
  });
  parent.add(object);
  return object;
}

const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material) =>
  new THREE.Mesh(geometry, material);

function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  owned: THREE.Texture[],
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  owned.push(texture);
  return texture;
}

function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
}

/** A lit display: the screenshot as it glows, untouched by the lamps or the grade. */
const screen = (map: THREE.Texture, level = 0.86) =>
  new THREE.MeshBasicMaterial({
    map,
    color: new THREE.Color(level, level, level),
    toneMapped: false,
  });

/** Curves a flat part round its vertical axis, the edges coming forward by k·x². */
function bend(geometry: THREE.BufferGeometry, k: number) {
  const position = geometry.attributes.position;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    position.setZ(i, position.getZ(i) + k * x * x);
  }
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}

function roundedRect<T extends THREE.Path>(
  shape: T,
  w: number,
  h: number,
  r: number,
  x = 0,
  y = 0,
) {
  const [l, b, rt, t] = [x - w / 2, y, x + w / 2, y + h];
  shape.moveTo(l + r, b);
  shape.lineTo(rt - r, b);
  shape.quadraticCurveTo(rt, b, rt, b + r);
  shape.lineTo(rt, t - r);
  shape.quadraticCurveTo(rt, t, rt - r, t);
  shape.lineTo(l + r, t);
  shape.quadraticCurveTo(l, t, l, t - r);
  shape.lineTo(l, b + r);
  shape.quadraticCurveTo(l, b, l + r, b);
  return shape;
}

/** A five-star chair base on casters, with its gas column: about 0.42 m tall. */
function chairBase(metal: THREE.Material, dark: THREE.Material) {
  const base = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const arm = new THREE.Group();
    arm.rotation.y = a;
    const leg = mesh(rbox(0.05, 0.035, 0.31, 0.012), metal);
    leg.position.set(0, 0.085, 0.17);
    leg.rotation.x = 0.1;
    const fork = mesh(rbox(0.03, 0.05, 0.03, 0.008), dark);
    fork.position.set(0, 0.055, 0.32);
    const wheel = mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.035, 20), dark);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(0, 0.028, 0.33);
    arm.add(leg, fork, wheel);
    base.add(arm);
  }
  const hub = mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.07, 24), metal);
  hub.position.y = 0.1;
  const sleeve = mesh(new THREE.CylinderGeometry(0.03, 0.032, 0.12, 20), dark);
  sleeve.position.y = 0.19;
  const column = mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.16, 20), metal);
  column.position.y = 0.3;
  base.add(hub, sleeve, column);
  return base;
}

/* Steelcase: the showroom ----------------------------------------------------------------- */

async function showroom({ scene, texture, owned }: Kit): Promise<Built> {
  const [linenNormal, store] = await Promise.all([
    texture(`${LINEN}_nor.webp`),
    texture("/work/steelcase/pdp-mobile.webp"),
  ]);
  linenNormal.colorSpace = THREE.NoColorSpace;
  linenNormal.wrapS = linenNormal.wrapT = THREE.RepeatWrapping;
  linenNormal.repeat.set(3, 3);

  // The floor: near-black and polished, so the plinth and the chair stand in their reflections.
  const floor = mesh(
    new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2),
    new THREE.MeshPhysicalMaterial({ color: "#0b0b0c", roughness: 0.32, clearcoat: 0.4 }),
  );
  floor.receiveShadow = true;
  scene.add(floor);

  // The plinth, with a line of warm light under its lip.
  const plinth = put(
    mesh(
      new THREE.CylinderGeometry(0.78, 0.8, 0.16, 96),
      new THREE.MeshStandardMaterial({ color: "#3e3c39", roughness: 0.7 }),
    ),
    scene,
    [0, 0.09, 0],
  );
  plinth.castShadow = false;
  const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 1.7, 1.1) });
  put(
    mesh(new THREE.TorusGeometry(0.79, 0.006, 8, 160), glow),
    scene,
    [0, 0.012, 0],
    [Math.PI / 2, 0, 0],
    false,
  );

  // The chair: polished aluminium base, a dark knit seat and a translucent knit back in a thin frame.
  const metal = new THREE.MeshStandardMaterial({ color: "#d4d6da", metalness: 1, roughness: 0.22 });
  const dark = new THREE.MeshStandardMaterial({ color: "#16171a", roughness: 0.45 });
  const knit = new THREE.MeshStandardMaterial({
    color: "#4a4c55",
    roughness: 0.95,
    normalMap: linenNormal,
    normalScale: new THREE.Vector2(0.6, 0.6),
  });
  const weave = canvasTexture(
    256,
    256,
    (ctx) => {
      ctx.clearRect(0, 0, 256, 256);
      ctx.fillStyle = "rgba(78,80,88,0.88)";
      ctx.fillRect(0, 0, 256, 256);
      // An open knit: rows of small openings, offset row to row.
      for (let y = 0; y < 256; y += 8) {
        for (let x = (y / 8) % 2 ? 4 : 0; x < 256; x += 8) {
          ctx.clearRect(x + 3, y + 3, 3, 3);
        }
      }
    },
    owned,
  );
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(5, 6);

  const turntable = new THREE.Group();
  turntable.position.y = 0.17;
  scene.add(turntable);
  const chair = new THREE.Group();
  turntable.add(chair);
  put(chairBase(metal, dark), chair, [0, 0, 0]);
  put(mesh(rbox(0.26, 0.05, 0.24, 0.015), dark), chair, [0, 0.4, 0]);
  put(mesh(bend(rbox(0.5, 0.07, 0.48, 0.03), -0.15), knit), chair, [0, 0.46, 0.01]);
  for (const side of [-1, 1]) {
    put(
      mesh(rbox(0.03, 0.2, 0.045, 0.01), dark),
      chair,
      [side * 0.27, 0.53, -0.02],
      [0, 0, side * -0.08],
    );
    put(mesh(rbox(0.075, 0.028, 0.25, 0.012), dark), chair, [side * 0.28, 0.64, 0.0]);
  }
  // The back: one thin loop of frame, the knit stretched across it, curved round the sitter.
  const back = new THREE.Group();
  back.position.set(0, 0.52, -0.25);
  back.rotation.x = -0.2;
  chair.add(back);
  const outline = roundedRect(new THREE.Shape(), 0.46, 0.66, 0.13);
  outline.holes.push(roundedRect(new THREE.Path(), 0.43, 0.63, 0.115, 0, 0.015));
  const frame = new THREE.ExtrudeGeometry(outline, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 12,
  });
  put(mesh(bend(frame, 0.9), dark), back, [0, 0, 0]);
  const panel = bend(
    new THREE.ShapeGeometry(roundedRect(new THREE.Shape(), 0.44, 0.64, 0.12, 0, 0.01), 12),
    0.9,
  );
  // Shape UVs are in metres: scale them to the knit.
  const uv = panel.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2.2, uv.getY(i) * 2.2);
  const knitBack = put(
    mesh(
      panel,
      new THREE.MeshStandardMaterial({
        map: weave,
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.9,
        depthWrite: false,
      }),
    ),
    back,
    [0, 0, 0.009],
  );
  knitBack.castShadow = true;
  put(mesh(rbox(0.07, 0.2, 0.03, 0.012), dark), chair, [0, 0.47, -0.22], [0.5, 0, 0]);

  // The in-store screen: a tall display on a foot, turned to the room.
  const kiosk = new THREE.Group();
  put(kiosk, scene, [1.6, 0, -1.15], [0, -0.45, 0]);
  put(mesh(rbox(0.46, 0.03, 0.3, 0.01), dark), kiosk, [0, 0.015, 0]);
  put(mesh(rbox(0.06, 0.35, 0.04, 0.01), metal), kiosk, [0, 0.2, -0.03]);
  put(mesh(rbox(0.66, 1.3, 0.045, 0.02), dark), kiosk, [0, 1.02, 0]);
  const display = mesh(new THREE.PlaneGeometry(0.62, 1.24), screen(store, 0.9));
  display.position.set(0, 1.02, 0.024);
  kiosk.add(display);

  // Light: one warm lamp over the plinth, a cool edge from behind, and the screen's own spill.
  const key = new THREE.SpotLight("#ffe9d2", 6, 0, 0.36, 0.85, 0);
  key.position.set(-1.2, 4.6, 1.6);
  key.target.position.set(0, 0.4, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  const rim = new THREE.DirectionalLight("#b9c7ff", 1.6);
  rim.position.set(1.8, 2.6, -3);
  const spill = new THREE.PointLight("#cfd8ff", 0.5, 3, 2);
  spill.position.set(1.0, 1.1, -0.4);
  scene.add(key, key.target, rim, spill, new THREE.HemisphereLight("#cfd6e6", "#0b0c0b", 0.06));

  return {
    rest: { eye: [-1.6, 1.15, 3.2], look: [0.38, 0.7, -0.2], fov: 30 },
    hover: { eye: [-1.15, 1.25, 2.45], look: [0.12, 0.7, -0.05], fov: 30 },
    sway: 0.035,
    exposure: 1,
    update: (t, dt, h) => {
      // The turntable: slow at rest, a little quicker while the tile is hovered.
      turntable.rotation.y += dt * (0.16 + 0.3 * h);
      glow.color.setRGB(2.4, 1.7, 1.1).multiplyScalar(0.9 + 0.1 * Math.sin(t * 1.3));
    },
  };
}

/* TTRacing: the battlestation ------------------------------------------------------------- */

async function battlestation({ scene, texture, owned }: Kit): Promise<Built> {
  const store = await texture("/work/ttracing/home.webp");
  // The monitor shows it on the inside of a curve: mirror it back the right way round.
  store.wrapS = THREE.RepeatWrapping;
  store.repeat.x = -1;

  const leather = new THREE.MeshPhysicalMaterial({
    color: "#141416",
    roughness: 0.5,
    clearcoat: 0.35,
    clearcoatRoughness: 0.4,
  });
  const red = new THREE.MeshPhysicalMaterial({ color: "#b3121b", roughness: 0.45, clearcoat: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: "#0c0c0e", roughness: 0.5 });
  const metal = new THREE.MeshStandardMaterial({
    color: "#1d1e21",
    metalness: 0.8,
    roughness: 0.35,
  });

  // The room: a dark floor and the wall behind the desk.
  const floor = mesh(
    new THREE.PlaneGeometry(14, 14).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ color: "#0d0c0c", roughness: 0.7 }),
  );
  floor.receiveShadow = true;
  const wall = mesh(
    new THREE.PlaneGeometry(14, 6),
    new THREE.MeshStandardMaterial({ color: "#151314", roughness: 0.85 }),
  );
  wall.position.set(0, 3, -1.5);
  wall.receiveShadow = true;
  scene.add(floor, wall);

  // The desk, with a mat on it.
  put(mesh(rbox(1.9, 0.04, 0.72, 0.012), black), scene, [0, 0.73, -1.05]);
  for (const side of [-1, 1]) {
    put(mesh(rbox(0.06, 0.71, 0.06, 0.01), metal), scene, [side * 0.85, 0.355, -1.05]);
    put(mesh(rbox(0.07, 0.03, 0.66, 0.01), metal), scene, [side * 0.85, 0.015, -1.05]);
  }
  put(mesh(rbox(1.34, 0.006, 0.44, 0.02), red), scene, [-0.05, 0.751, -0.92], [0, 0, 0], false);
  put(
    mesh(
      rbox(1.32, 0.008, 0.42, 0.02),
      new THREE.MeshStandardMaterial({ color: "#161618", roughness: 0.9 }),
    ),
    scene,
    [-0.05, 0.753, -0.92],
    [0, 0, 0],
    false,
  );

  // The monitor: wide and curved, on one arm.
  const R = 1.7;
  const W = 1.22;
  const H = W / (1920 / 1074);
  const arc = W / R;
  const curve = (radius: number, height: number, span: number) =>
    new THREE.CylinderGeometry(radius, radius, height, 64, 1, true, Math.PI - span / 2, span);
  const monitor = new THREE.Group();
  monitor.position.set(0, 1.13, -1.22 + R);
  scene.add(monitor);
  const shell = mesh(
    curve(R + 0.018, H + 0.04, arc + 0.022),
    new THREE.MeshStandardMaterial({ color: "#0b0b0d", roughness: 0.4, side: THREE.DoubleSide }),
  );
  shell.castShadow = true;
  const panel = mesh(curve(R, H, arc), screen(store, 0.95));
  (panel.material as THREE.MeshBasicMaterial).side = THREE.DoubleSide;
  monitor.add(shell, panel);
  put(mesh(rbox(0.07, 0.36, 0.05, 0.01), metal), scene, [0, 0.93, -1.27]);
  put(mesh(rbox(0.42, 0.018, 0.24, 0.008), metal), scene, [0, 0.759, -1.22]);

  // Keyboard, lit red from under its keys, and a mouse.
  put(mesh(rbox(0.44, 0.025, 0.14, 0.006), black), scene, [-0.12, 0.77, -0.86]);
  const keys = canvasTexture(
    256,
    80,
    (ctx) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, 256, 80);
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 16; col++) {
          ctx.fillStyle = "rgba(255,40,40,0.9)";
          ctx.fillRect(4 + col * 15.6, 4 + row * 15, 13, 12);
          ctx.fillStyle = "#111";
          ctx.fillRect(5.5 + col * 15.6, 5.5 + row * 15, 10, 9);
        }
      }
    },
    owned,
  );
  const keyGlow = new THREE.MeshBasicMaterial({
    map: keys,
    color: new THREE.Color(2.2, 2.2, 2.2),
    blending: THREE.AdditiveBlending,
    transparent: true,
  });
  put(
    mesh(new THREE.PlaneGeometry(0.42, 0.12).rotateX(-Math.PI / 2), keyGlow),
    scene,
    [-0.12, 0.7835, -0.86],
    [0, 0, 0],
    false,
  );
  put(
    mesh(new THREE.SphereGeometry(1, 24, 16).scale(0.033, 0.018, 0.058), black),
    scene,
    [0.22, 0.765, -0.85],
  );

  // The PC, its glass side to the room and three fans lit red.
  const tower = new THREE.Group();
  put(tower, scene, [0.78, 0.75, -1.08], [0, -0.06, 0]);
  put(mesh(rbox(0.22, 0.48, 0.45, 0.01), black), tower, [0, 0.24, 0]);
  const fans: THREE.Mesh[] = [];
  const fanGlow = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.25, 0.25) });
  for (let i = 0; i < 3; i++) {
    const ring = mesh(new THREE.TorusGeometry(0.055, 0.006, 8, 40), fanGlow);
    ring.position.set(-0.112, 0.11 + i * 0.13, 0.13);
    ring.rotation.y = Math.PI / 2;
    const blades = mesh(
      new THREE.CircleGeometry(0.05, 7),
      new THREE.MeshStandardMaterial({ color: "#222", roughness: 0.5 }),
    );
    blades.position.set(-0.111, 0.11 + i * 0.13, 0.13);
    blades.rotation.y = -Math.PI / 2;
    tower.add(ring, blades);
    fans.push(blades);
  }
  const glass = mesh(
    new THREE.PlaneGeometry(0.43, 0.46),
    new THREE.MeshPhysicalMaterial({
      color: "#222",
      roughness: 0.05,
      transparent: true,
      opacity: 0.25,
    }),
  );
  glass.position.set(-0.113, 0.24, 0);
  glass.rotation.y = -Math.PI / 2;
  tower.add(glass);
  const fanLight = new THREE.PointLight("#ff2a2a", 0.5, 1.2, 2);
  fanLight.position.set(0.55, 1.0, -0.95);
  scene.add(fanLight);

  // The chair: a racing seat with wings and harness slots, black with red piping, facing the screen.
  const chair = new THREE.Group();
  put(chair, scene, [0.36, 0, 0.3], [0, Math.PI - 0.25, 0]);
  put(chairBase(metal, black), chair, [0, 0, 0]);
  put(mesh(rbox(0.3, 0.06, 0.26, 0.015), black), chair, [0, 0.4, 0]);
  put(mesh(bend(rbox(0.54, 0.11, 0.5, 0.04), -0.5), leather), chair, [0, 0.48, 0.02]);
  for (const side of [-1, 1]) {
    put(mesh(rbox(0.08, 0.15, 0.48, 0.035), leather), chair, [side * 0.27, 0.53, 0.02]);
    put(mesh(rbox(0.035, 0.22, 0.05, 0.01), black), chair, [side * 0.33, 0.6, -0.02]);
    put(mesh(rbox(0.085, 0.03, 0.25, 0.012), black), chair, [side * 0.33, 0.72, 0.0]);
  }
  const half: [number, number][] = [
    [0.25, 0],
    [0.3, 0.08],
    [0.28, 0.3],
    [0.3, 0.52],
    [0.27, 0.64],
    [0.16, 0.69],
    [0.15, 0.82],
    [0.1, 0.875],
  ];
  const silhouette = new THREE.Shape();
  silhouette.moveTo(0, 0);
  for (const [x, y] of half) silhouette.lineTo(x, y);
  silhouette.quadraticCurveTo(0, 0.9, -0.1, 0.875);
  for (const [x, y] of [...half].reverse().slice(1)) silhouette.lineTo(-x, y);
  silhouette.lineTo(0, 0);
  for (const side of [-1, 1]) {
    silhouette.holes.push(roundedRect(new THREE.Path(), 0.045, 0.075, 0.02, side * 0.09, 0.6));
  }
  const back = new THREE.Group();
  back.position.set(0, 0.52, -0.26);
  back.rotation.x = -0.16;
  chair.add(back);
  const shellBack = new THREE.ExtrudeGeometry(silhouette, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.022,
    bevelSegments: 4,
    curveSegments: 10,
  });
  put(mesh(bend(shellBack, 0.8), leather), back, [0, 0, -0.04]);
  const piping = new THREE.ExtrudeGeometry(silhouette, {
    depth: 0.02,
    bevelEnabled: false,
    curveSegments: 10,
  });
  piping.scale(1.11, 1.035, 1);
  piping.translate(0, -0.012, 0);
  put(mesh(bend(piping, 0.8), red), back, [0, 0, 0.0]);
  // Two red stripes down the back of the seat, as the brand's chairs have.
  for (const side of [-1, 1]) {
    put(
      mesh(rbox(0.035, 0.42, 0.01, 0.004), red),
      back,
      [side * 0.1, 0.25, -0.08 + 0.8 * 0.01],
      [0, 0, 0],
      false,
    );
  }
  put(mesh(rbox(0.06, 0.24, 0.04, 0.01), black), chair, [0, 0.5, -0.24], [0.5, 0, 0]);

  // Light: the underglow and the wall it washes, the screen's own light, and one soft lamp.
  const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 0.18, 0.2) });
  put(mesh(rbox(1.8, 0.01, 0.01, 0.004), strip), scene, [0, 0.705, -1.38], [0, 0, 0], false);
  const wash = new THREE.SpotLight("#ff1a24", 14, 0, 0.9, 1, 0);
  wash.position.set(0, 0.68, -1.3);
  wash.target.position.set(0, 2.4, -1.5);
  const under = new THREE.PointLight("#ff1a24", 0.9, 2.2, 2);
  under.position.set(0, 0.45, -1.0);
  const glowFromScreen = new THREE.SpotLight("#dfe6ff", 2.2, 0, 0.75, 1, 0);
  glowFromScreen.position.set(0, 1.13, -1.1);
  glowFromScreen.target.position.set(0.15, 0.8, 0.6);
  const key = new THREE.SpotLight("#ffe4d6", 3.2, 0, 0.5, 1, 0);
  key.position.set(-1.6, 3.4, 1.4);
  key.target.position.set(0.1, 0.8, -0.6);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  scene.add(wash, wash.target, under, glowFromScreen, glowFromScreen.target, key, key.target);
  scene.add(new THREE.HemisphereLight("#cfd6e6", "#0b0c0b", 0.04));

  return {
    rest: { eye: [-0.45, 1.75, 2.05], look: [-0.02, 0.98, -0.9], fov: 36 },
    hover: { eye: [-0.42, 1.32, 0.42], look: [0.0, 1.1, -1.2], fov: 38 },
    sway: 0.03,
    exposure: 1,
    update: (t, dt, h) => {
      // The underglow breathes; the fans turn.
      const breath = 0.78 + 0.22 * Math.sin(t * 1.1);
      strip.color.setRGB(4 * breath, 0.18 * breath, 0.2 * breath);
      wash.intensity = 14 * breath;
      under.intensity = 0.9 * breath;
      for (const fan of fans) fan.rotation.z += dt * 9;
      glowFromScreen.intensity = 2.2 + 0.8 * h;
    },
  };
}

/* The continuity planner: the flat lay ---------------------------------------------------- */

async function flatlay({ scene, texture, owned }: Kit): Promise<Built> {
  const [oakMap, oakNormal, oakRough, plan] = await Promise.all([
    texture(`${OAK}_diff.webp`),
    texture(`${OAK}_nor.webp`),
    texture(`${OAK}_rough.webp`),
    texture("/work/continuity/core-business.webp"),
  ]);
  for (const t of [oakMap, oakNormal, oakRough]) {
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1.4, 1.4);
  }
  oakNormal.colorSpace = oakRough.colorSpace = THREE.NoColorSpace;

  // The desk: pale oak, filling the frame.
  const desk = mesh(
    new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({
      map: oakMap,
      normalMap: oakNormal,
      roughnessMap: oakRough,
      color: "#cfc6b8",
    }),
  );
  desk.receiveShadow = true;
  scene.add(desk);

  // The tablet, with the plan open on it.
  const TW = 0.27;
  const TH = TW / 1.6;
  const tablet = new THREE.Group();
  put(tablet, scene, [-0.07, 0, 0.03], [0, 0.07, 0]);
  put(
    mesh(
      rbox(TW + 0.018, 0.007, TH + 0.018, 0.012),
      new THREE.MeshStandardMaterial({ color: "#2b2c30", metalness: 0.6, roughness: 0.35 }),
    ),
    tablet,
    [0, 0.0035, 0],
  );
  const display = mesh(new THREE.PlaneGeometry(TW, TH).rotateX(-Math.PI / 2), screen(plan, 0.9));
  display.position.y = 0.0072;
  tablet.add(display);

  // The disaster helmet: a yellow hard hat with its ridge.
  const yellow = new THREE.MeshPhysicalMaterial({
    color: "#f0b21a",
    roughness: 0.38,
    clearcoat: 0.6,
  });
  const helmet = new THREE.Group();
  put(helmet, scene, [-0.24, 0, -0.17], [0, 0.6, 0]);
  const dome = mesh(new THREE.SphereGeometry(0.1, 48, 24, 0, Math.PI * 2, 0, Math.PI / 2), yellow);
  dome.scale.set(0.85, 0.75, 1.0);
  dome.position.y = 0.012;
  const brim = mesh(new THREE.CylinderGeometry(0.118, 0.122, 0.012, 48), yellow);
  brim.scale.set(0.85, 1, 1.04);
  brim.position.set(0, 0.006, 0.012);
  const ridge = mesh(new THREE.TorusGeometry(0.1, 0.009, 10, 48, Math.PI), yellow);
  ridge.rotation.y = Math.PI / 2;
  ridge.scale.set(1, 0.75, 1.0);
  ridge.position.y = 0.012;
  helmet.add(dome, brim, ridge);
  helmet.traverse((child) => {
    child.castShadow = true;
  });

  // An open notebook with a checklist, and a pen across it.
  const page = canvasTexture(
    512,
    360,
    (ctx) => {
      ctx.fillStyle = "#f4f1ea";
      ctx.fillRect(0, 0, 512, 360);
      ctx.fillStyle = "rgba(0,0,0,0.06)";
      ctx.fillRect(254, 0, 4, 360);
      const random = rng(3);
      for (const x0 of [26, 284]) {
        for (let i = 0; i < 9; i++) {
          const y = 40 + i * 34;
          ctx.strokeStyle = "rgba(40,60,110,0.12)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(x0 - 8, y + 10);
          ctx.lineTo(x0 + 212, y + 10);
          ctx.stroke();
          if (x0 === 26 || i < 5) {
            ctx.strokeStyle = "#2c3e66";
            ctx.lineWidth = 2;
            ctx.strokeRect(x0, y - 8, 12, 12);
            if (x0 === 26 && i < 6) {
              ctx.beginPath();
              ctx.moveTo(x0 + 2, y - 2);
              ctx.lineTo(x0 + 6, y + 3);
              ctx.lineTo(x0 + 14, y - 12);
              ctx.stroke();
            }
            // A line of handwriting: a run of short strokes.
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            let x = x0 + 22;
            const end = x0 + 90 + random() * 110;
            ctx.moveTo(x, y);
            while (x < end) {
              x += 3 + random() * 5;
              ctx.lineTo(x, y - 4 + random() * 7);
            }
            ctx.stroke();
          }
        }
      }
    },
    owned,
  );
  const notebook = new THREE.Group();
  put(notebook, scene, [0.26, 0, 0.13], [0, -0.16, 0]);
  put(
    mesh(
      rbox(0.31, 0.006, 0.215, 0.006),
      new THREE.MeshStandardMaterial({ color: "#23365c", roughness: 0.8 }),
    ),
    notebook,
    [0, 0.003, 0],
  );
  const pages = mesh(
    new THREE.PlaneGeometry(0.296, 0.205).rotateX(-Math.PI / 2),
    new THREE.MeshStandardMaterial({ map: page, roughness: 0.95 }),
  );
  pages.position.y = 0.0064;
  pages.receiveShadow = true;
  notebook.add(pages);
  const pen = put(
    mesh(
      new THREE.CylinderGeometry(0.0055, 0.0055, 0.14, 16),
      new THREE.MeshStandardMaterial({ color: "#1d1f24", metalness: 0.5, roughness: 0.3 }),
    ),
    notebook,
    [0.09, 0.013, 0.01],
    [Math.PI / 2, 0, 0.5],
  );
  pen.castShadow = true;

  // Coffee.
  const mug = new THREE.Group();
  put(mug, scene, [0.3, 0, -0.17]);
  put(
    mesh(
      new THREE.CylinderGeometry(0.043, 0.04, 0.095, 40, 1, true),
      new THREE.MeshPhysicalMaterial({
        color: "#efece6",
        roughness: 0.25,
        clearcoat: 0.6,
        side: THREE.DoubleSide,
      }),
    ),
    mug,
    [0, 0.0475, 0],
  );
  put(
    mesh(
      new THREE.CircleGeometry(0.04, 40).rotateX(-Math.PI / 2),
      new THREE.MeshPhysicalMaterial({ color: "#2a170c", roughness: 0.05, clearcoat: 1 }),
    ),
    mug,
    [0, 0.08, 0],
  );
  put(
    mesh(
      new THREE.TorusGeometry(0.024, 0.006, 10, 24),
      new THREE.MeshPhysicalMaterial({ color: "#efece6", roughness: 0.25, clearcoat: 0.6 }),
    ),
    mug,
    [0.05, 0.05, 0],
    [0, 0, 0],
  );

  // A torch, and two sticky notes by the tablet.
  const torch = new THREE.Group();
  put(torch, scene, [-0.24, 0.019, 0.24], [0, 0.5, Math.PI / 2]);
  put(
    mesh(
      new THREE.CylinderGeometry(0.017, 0.017, 0.13, 24),
      new THREE.MeshStandardMaterial({ color: "#1b1c1f", metalness: 0.7, roughness: 0.35 }),
    ),
    torch,
    [0, 0, 0],
  );
  put(
    mesh(
      new THREE.CylinderGeometry(0.024, 0.018, 0.04, 24),
      new THREE.MeshStandardMaterial({ color: "#c8341f", roughness: 0.4 }),
    ),
    torch,
    [0, 0.08, 0],
  );
  const notes = ["#ffd75e", "#8fd1f0"];
  notes.forEach((colour, i) => {
    put(
      mesh(
        new THREE.BoxGeometry(0.075, 0.0015, 0.075),
        new THREE.MeshStandardMaterial({ color: colour, roughness: 0.9 }),
      ),
      scene,
      [0.12 + i * 0.02, 0.001 + i * 0.0016, -0.15 + i * 0.03],
      [0, 0.2 - i * 0.35, 0],
    );
  });

  // Morning light through blinds: a slatted pattern thrown across the desk.
  const blinds = canvasTexture(
    512,
    512,
    (ctx) => {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, 512, 512);
      ctx.filter = "blur(4px)";
      ctx.fillStyle = "#fff";
      for (let y = 10; y < 512; y += 42) ctx.fillRect(-20, y, 552, 27);
    },
    owned,
  );
  const sun = new THREE.SpotLight("#fff2df", 6, 0, 0.42, 0.25, 0);
  sun.map = blinds;
  sun.position.set(-1.6, 2.4, -1.2);
  sun.target.position.set(0.02, 0, 0.02);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.01;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 6;
  const sky = new THREE.HemisphereLight("#dde6ff", "#5a5048", 0.55);
  scene.add(sun, sun.target, sky);

  return {
    rest: { eye: [0.02, 1.18, 0.22], look: [0.02, 0, 0.0], fov: 32 },
    hover: { eye: [-0.06, 0.62, 0.15], look: [-0.06, 0, 0.03], fov: 32 },
    sway: 0.012,
    exposure: 0.9,
    update: (t) => {
      // The blinds stir, so their light drifts across the desk.
      sun.position.x = -1.6 + 0.06 * Math.sin(t * 0.35);
      sun.position.z = -1.2 + 0.04 * Math.sin(t * 0.23 + 1);
    },
  };
}

const BUILDERS: Record<StudioKind, (kit: Kit) => Promise<Built>> = {
  showroom,
  battlestation,
  flatlay,
};

/* The component --------------------------------------------------------------------------- */

type SceneProps = {
  kind: StudioKind;
  /** 0 at rest, 1 while the tile is hovered. */
  progress: MotionValue<number>;
  running: boolean;
  onProgress?: (percent: number) => void;
  onReady?: () => void;
};

export default function StudioScene({ kind, progress, running, onProgress, onReady }: SceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  const live = useRef({ progress, running, onProgress, onReady });
  useEffect(() => {
    live.current = { progress, running, onProgress, onReady };
  }, [progress, running, onProgress, onReady]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      live.current.onProgress?.(8);
      await nextFrame();
      if (disposed) return;

      const lite = window.matchMedia("(pointer: coarse), (max-width: 767px)").matches;
      const renderer = new THREE.WebGLRenderer({
        antialias: lite,
        powerPreference: "high-performance",
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.5 : 2));
      renderer.toneMapping = lite ? THREE.ACESFilmicToneMapping : THREE.NoToneMapping;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.style.display = "block";
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      scene.background = new THREE.Color(BACKDROP);
      scene.fog = new THREE.Fog(BACKDROP, 4, 9);
      scene.environmentIntensity = 0.35;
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

      const owned: THREE.Texture[] = [];
      const loader = new THREE.TextureLoader();
      const texture = async (url: string) => {
        const t = await loader.loadAsync(url);
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        owned.push(t);
        return t;
      };
      live.current.onProgress?.(30);
      let built: Built;
      try {
        built = await BUILDERS[kind]({ scene, lite, texture, owned });
      } catch {
        renderer.dispose();
        renderer.domElement.remove();
        return;
      }
      if (lite) {
        scene.traverse((object) => {
          const light = object as THREE.SpotLight;
          if (light.isLight && light.shadow) light.shadow.mapSize.set(1024, 1024);
        });
      }
      renderer.toneMappingExposure = built.exposure * (lite ? 0.8 : 1);
      live.current.onProgress?.(75);

      const camera = new THREE.PerspectiveCamera(built.rest.fov, 1, 0.05, 60);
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
            return composer;
          })();

      const resize = () => {
        const width = mount.clientWidth;
        const height = mount.clientHeight;
        renderer.setSize(width, height);
        post?.setSize(width, height);
        camera.aspect = width / Math.max(1, height);
        camera.updateProjectionMatrix();
      };
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(mount);

      const eye = new THREE.Vector3();
      const look = new THREE.Vector3();
      const a = new THREE.Vector3();
      const b = new THREE.Vector3();
      const state = { t: 0, frames: 0, h: live.current.progress.get() };
      let lastFrame = performance.now();
      let frameId = 0;
      const tick = () => {
        frameId = requestAnimationFrame(tick);
        const now = performance.now();
        const dt = Math.min((now - lastFrame) / 1000, 0.05);
        lastFrame = now;
        if (!live.current.running && state.frames >= 4) return;
        state.t += dt;
        const h = smooth(clamp01(live.current.progress.get()));
        built.update(state.t, dt, h);
        // Between the resting and the hovered view, with a slow drift as if held by hand.
        eye.fromArray(built.rest.eye).lerp(a.fromArray(built.hover.eye), h);
        look.fromArray(built.rest.look).lerp(b.fromArray(built.hover.look), h);
        const s = built.sway * (1 - 0.5 * h);
        eye.x += s * Math.sin(state.t * 0.31);
        eye.y += s * 0.6 * Math.sin(state.t * 0.23 + 1.3);
        eye.z += s * 0.5 * Math.sin(state.t * 0.17 + 2.1);
        camera.position.copy(eye);
        camera.lookAt(look);
        const fov = built.rest.fov + (built.hover.fov - built.rest.fov) * h;
        if (Math.abs(camera.fov - fov) > 0.01) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        if (post) post.render(dt);
        else renderer.render(scene, camera);
        state.frames += 1;
        if (state.frames === 4) {
          live.current.onProgress?.(100);
          live.current.onReady?.();
        }
      };

      cleanup = () => {
        cancelAnimationFrame(frameId);
        observer.disconnect();
        scene.traverse((object) => {
          const m = object as THREE.Mesh;
          m.geometry?.dispose();
          for (const material of ([] as THREE.Material[]).concat(m.material ?? [])) {
            material.dispose();
          }
        });
        owned.forEach((t) => t.dispose());
        envTarget?.dispose();
        post?.dispose();
        renderer.domElement.remove();
        renderer.dispose();
        renderer.forceContextLoss();
      };
      if (disposed) {
        cleanup();
        return;
      }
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
  }, [kind]);

  return <div ref={mountRef} className="h-full w-full" aria-hidden="true" />;
}
