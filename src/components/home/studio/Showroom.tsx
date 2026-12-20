"use client";

import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import { useMemo, useRef } from "react";
import * as THREE from "three";

import {
  canvasTexture,
  ChairBase,
  knitTexture,
  Plant,
  Spot,
  rbox,
  rng,
  ScreenMaterial,
  tube,
  turned,
  WALNUT,
  type V3,
} from "./kit";

/*
 * Steelcase: one store, five markets. Five task chairs with knit backs in a row on a showroom
 * floor, one for each market the store sold in, each under its own pendant; behind them a wall of
 * walnut slats with the store on a screen. The chairs swivel a little, each in its own time; on
 * hover they turn to face you and the camera slides along the row.
 */

export const SHOWROOM_SHOT = {
  rest: { eye: [-1.55, 1.22, 2.35] as V3, look: [1.2, 0.68, -0.85] as V3, fov: 33 },
  hover: { eye: [-0.55, 1.0, 1.75] as V3, look: [1.55, 0.66, -1.0] as V3, fov: 31 },
  focus: { rest: [0.2, 0.7, -0.15] as V3, hover: [0.9, 0.65, -0.5] as V3, range: 2.6 },
  sway: 0.03,
  exposure: 1.05,
  environment: 0.28,
};

const MARKETS = [
  { name: "China", code: "CN", knit: "#2b2c31", frame: "#151618" },
  { name: "Japan", code: "JP", knit: "#8f8c85", frame: "#b9b6b0" },
  { name: "Singapore", code: "SG", knit: "#2f4566", frame: "#151618" },
  { name: "Australia", code: "AU", knit: "#9b5137", frame: "#151618" },
  { name: "India", code: "IN", knit: "#66735c", frame: "#151618" },
];
const ROW: { at: V3; turn: number }[] = [
  { at: [0.2, 0, -0.15], turn: -0.75 },
  { at: [1.25, 0, -0.62], turn: -0.6 },
  { at: [2.3, 0, -1.09], turn: -0.5 },
  { at: [3.35, 0, -1.56], turn: -0.42 },
  { at: [4.4, 0, -2.03], turn: -0.36 },
];

/* The chair -------------------------------------------------------------------------------- */

/** The right-hand rail of the frame, from the front of the seat round to the top of the back. */
const RAIL: V3[] = [
  [0.232, 0.478, 0.215],
  [0.244, 0.47, 0.08],
  [0.244, 0.47, -0.08],
  [0.236, 0.482, -0.195],
  [0.226, 0.56, -0.255],
  [0.222, 0.68, -0.282],
  [0.224, 0.84, -0.3],
  [0.214, 0.98, -0.33],
  [0.178, 1.07, -0.354],
  [0.11, 1.102, -0.366],
];

const railCurve = new THREE.CatmullRomCurve3(
  RAIL.map((p) => new THREE.Vector3(...p)),
  false,
  "centripetal",
);

/**
 * The knit, stretched between the rails across the seat and up the back: dished a little away
 * from the sitter, as a membrane under load is.
 */
function knitGeometry() {
  const SU = 28;
  const SV = 64;
  const positions: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  const t = new THREE.Vector3();
  const n = new THREE.Vector3();
  const across = new THREE.Vector3(1, 0, 0);
  const length = railCurve.getLength();
  for (let j = 0; j <= SV; j++) {
    const v = j / SV;
    railCurve.getPointAt(v, p);
    railCurve.getTangentAt(v, t);
    n.crossVectors(across, t).normalize();
    for (let i = 0; i <= SU; i++) {
      const u = i / SU;
      const sag = Math.sin(Math.PI * u) * 0.022;
      positions.push((u * 2 - 1) * (p.x - 0.008), p.y - n.y * sag, p.z - n.z * sag);
      uvs.push(u * p.x * 2 * 10, v * length * 10);
    }
  }
  for (let j = 0; j < SV; j++) {
    for (let i = 0; i < SU; i++) {
      const a = j * (SU + 1) + i;
      index.push(a, a + 1, a + SU + 1, a + 1, a + SU + 2, a + SU + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** One continuous frame: up the right rail, over the top, down the left and across the front. */
function frameGeometry() {
  const right = RAIL;
  const left = [...RAIL].reverse().map(([x, y, z]) => [-x, y, z] as V3);
  const top = RAIL[RAIL.length - 1];
  const front = RAIL[0];
  return tube(
    [
      ...right,
      [0, top[1] + 0.008, top[2] - 0.004],
      ...left,
      [0, front[1] - 0.012, front[2] + 0.012],
    ],
    0.0115,
    true,
    260,
  );
}

function useChairParts() {
  return useMemo(() => {
    const knit = knitTexture();
    return {
      knit,
      knitGeometry: knitGeometry(),
      frameGeometry: frameGeometry(),
      stem: tube(
        [
          [0, 0.43, -0.04],
          [0, 0.44, -0.2],
          [0, 0.54, -0.305],
          [0, 0.7, -0.322],
        ],
        0.017,
      ),
      pan: rbox(0.36, 0.02, 0.3, 0.008),
      mechanism: rbox(0.24, 0.055, 0.24, 0.015),
      armPost: rbox(0.032, 0.25, 0.05, 0.012),
      armBridge: rbox(0.16, 0.03, 0.05, 0.01),
      armPad: rbox(0.075, 0.03, 0.24, 0.014, 4),
      lever: tube(
        [
          [0.11, 0.41, 0.06],
          [0.17, 0.4, 0.09],
          [0.2, 0.39, 0.1],
        ],
        0.006,
      ),
    };
  }, []);
}

const darkPlastic = new THREE.MeshStandardMaterial({ color: "#141416", roughness: 0.5 });
const softPad = new THREE.MeshPhysicalMaterial({
  color: "#18181a",
  roughness: 0.65,
  sheen: 0.4,
  sheenColor: new THREE.Color("#555"),
});
const polished = new THREE.MeshStandardMaterial({ color: "#d9dbdf", metalness: 1, roughness: 0.2 });

function KnitChair({
  knitColour,
  frameColour,
  parts,
}: {
  knitColour: string;
  frameColour: string;
  parts: ReturnType<typeof useChairParts>;
}) {
  const materials = useMemo(() => {
    const colour = new THREE.Color(knitColour);
    return {
      knit: new THREE.MeshPhysicalMaterial({
        color: colour,
        alphaMap: parts.knit,
        transparent: true,
        side: THREE.DoubleSide,
        roughness: 0.92,
        sheen: 1,
        sheenRoughness: 0.5,
        sheenColor: colour.clone().lerp(new THREE.Color("#ffffff"), 0.35),
      }),
      frame: new THREE.MeshPhysicalMaterial({
        color: frameColour,
        roughness: 0.42,
        clearcoat: 0.3,
      }),
    };
  }, [knitColour, frameColour, parts.knit]);
  return (
    <group>
      <ChairBase finish={polished} dark={darkPlastic} height={0.4} />
      <mesh geometry={parts.mechanism} material={darkPlastic} position={[0, 0.41, 0]} castShadow />
      <mesh geometry={parts.pan} material={darkPlastic} position={[0, 0.43, 0.01]} castShadow />
      <mesh geometry={parts.lever} material={darkPlastic} castShadow />
      <mesh geometry={parts.stem} material={materials.frame} castShadow />
      <mesh geometry={parts.frameGeometry} material={materials.frame} castShadow />
      <mesh geometry={parts.knitGeometry} material={materials.knit} castShadow receiveShadow />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh
            geometry={parts.armBridge}
            material={darkPlastic}
            position={[s * 0.19, 0.415, -0.03]}
            castShadow
          />
          <mesh
            geometry={parts.armPost}
            material={darkPlastic}
            position={[s * 0.272, 0.53, -0.03]}
            rotation={[0.08, 0, s * -0.05]}
            castShadow
          />
          <mesh
            geometry={parts.armPad}
            material={softPad}
            position={[s * 0.278, 0.665, 0.0]}
            castShadow
          />
        </group>
      ))}
    </group>
  );
}

/* The room --------------------------------------------------------------------------------- */

/** Polished concrete: soft mottling and the odd fleck, with a roughness to match. */
function concreteTextures() {
  const random = rng(17);
  const blots = Array.from({ length: 260 }, () => ({
    x: random() * 1024,
    y: random() * 1024,
    r: 20 + random() * 120,
    a: random() * 0.07,
    light: random() > 0.5,
  }));
  const draw = (ctx: CanvasRenderingContext2D, base: string, light: string, dark: string) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, 1024, 1024);
    for (const b of blots) {
      for (const dx of [-1024, 0, 1024]) {
        for (const dy of [-1024, 0, 1024]) {
          const g = ctx.createRadialGradient(b.x + dx, b.y + dy, 0, b.x + dx, b.y + dy, b.r);
          g.addColorStop(0, (b.light ? light : dark).replace("A", String(b.a)));
          g.addColorStop(1, "rgba(0,0,0,0)");
          ctx.fillStyle = g;
          ctx.fillRect(b.x + dx - b.r, b.y + dy - b.r, b.r * 2, b.r * 2);
        }
      }
    }
    const fleck = rng(4);
    for (let i = 0; i < 5000; i++) {
      ctx.fillStyle = fleck() > 0.5 ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.08)";
      ctx.fillRect(fleck() * 1024, fleck() * 1024, 1 + fleck() * 2, 1 + fleck() * 2);
    }
  };
  const map = canvasTexture(
    1024,
    1024,
    (ctx) => draw(ctx, "#3a3937", "rgba(255,255,255,A)", "rgba(0,0,0,A)"),
    {
      repeat: true,
    },
  );
  const roughness = canvasTexture(
    1024,
    1024,
    (ctx) => draw(ctx, "#5a5a5a", "rgba(255,255,255,A)", "rgba(0,0,0,A)"),
    { srgb: false, repeat: true },
  );
  map.repeat.set(4, 4);
  roughness.repeat.set(4, 4);
  return { map, roughness };
}

/** A small acrylic card naming the market. */
function placardTexture(name: string, code: string) {
  return canvasTexture(512, 256, (ctx) => {
    ctx.fillStyle = "#f3f1ec";
    ctx.fillRect(0, 0, 512, 256);
    ctx.fillStyle = "#1a1a1a";
    ctx.font = "600 34px 'Helvetica Neue', Helvetica, Arial, sans-serif";
    ctx.fillText(code, 40, 80);
    ctx.font = "400 64px 'Helvetica Neue', Helvetica, Arial, sans-serif";
    ctx.fillText(name, 40, 170);
    ctx.fillStyle = "#1a1a1a";
    ctx.fillRect(40, 200, 60, 4);
  });
}

const BULB = new THREE.Color(6, 4.4, 3);

const SHADE = turned([
  [0.0, 0.0],
  [0.03, 0.0],
  [0.035, -0.02],
  [0.09, -0.16],
  [0.13, -0.24],
  [0.128, -0.245],
  [0.085, -0.17],
  [0.03, -0.03],
  [0.0, -0.03],
]);

function Pendant({ at }: { at: V3 }) {
  const [x, , z] = at;

  return (
    <group position={[x, 2.55, z]}>
      <mesh position={[0, 1, 0]}>
        <cylinderGeometry args={[0.0025, 0.0025, 2, 6]} />
        <meshStandardMaterial color="#111" />
      </mesh>
      <mesh geometry={SHADE}>
        <meshStandardMaterial
          color="#121212"
          roughness={0.35}
          metalness={0.6}
          side={THREE.DoubleSide}
        />
      </mesh>
      {/* The bulb's glow in the mouth of the shade. */}
      <mesh position={[0, -0.2, 0]} rotation={[Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.1, 32]} />
        <meshBasicMaterial color={BULB} toneMapped={false} />
      </mesh>
      <Spot
        position={[0, -0.22, 0]}
        target={[0, -2.55, 0]}
        angle={0.42}
        penumbra={0.85}
        intensity={7}
        color="#ffd9b0"
      />
    </group>
  );
}

function Slats() {
  const walnut = useTexture(
    { map: `${WALNUT}_diff.webp`, normalMap: `${WALNUT}_nor.webp` },
    (t) => {
      for (const tex of Array.isArray(t) ? t : [t]) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(0.08, 1.4);
      }
      (Array.isArray(t) ? t[0] : t).colorSpace = THREE.SRGBColorSpace;
    },
  );
  const ref = useRef<THREE.InstancedMesh>(null);
  const COUNT = 150;
  const geometry = useMemo(() => rbox(0.042, 3.2, 0.03, 0.006), []);
  const setUp = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return;
    ref.current = mesh;
    const m = new THREE.Matrix4();
    for (let i = 0; i < COUNT; i++) {
      m.makeTranslation(-2.6 + i * 0.066, 1.6, 0);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  };
  return (
    <group position={[0, 0, -3.25]} rotation={[0, -0.42, 0]}>
      <mesh position={[3.3, 1.6, -0.03]}>
        <planeGeometry args={[12, 3.2]} />
        <meshStandardMaterial color="#0b0a09" roughness={0.9} />
      </mesh>
      <instancedMesh ref={setUp} args={[geometry, undefined, COUNT]} castShadow receiveShadow>
        <meshStandardMaterial
          map={walnut.map}
          normalMap={walnut.normalMap}
          color="#8a7766"
          roughness={0.6}
        />
      </instancedMesh>
    </group>
  );
}

function StoreScreen() {
  const store = useTexture("/work/steelcase/karman.webp", (t) => {
    (t as THREE.Texture).colorSpace = THREE.SRGBColorSpace;
  });
  const W = 2.3;
  const H = W / (1920 / 847);
  return (
    <group position={[0, 0, -3.25]} rotation={[0, -0.42, 0]}>
      <group position={[3.0, 1.62, 0.05]}>
        <mesh castShadow>
          <primitive object={rbox(W + 0.04, H + 0.04, 0.04, 0.01)} attach="geometry" />
          <meshStandardMaterial color="#0c0c0d" roughness={0.35} />
        </mesh>
        <mesh position={[0, 0, 0.021]}>
          <planeGeometry args={[W, H]} />
          <ScreenMaterial map={store} level={0.82} />
        </mesh>
        <rectAreaLight args={["#cfd6ff", 2.2, W, H]} position={[0, 0, 0.04]} />
      </group>
    </group>
  );
}

/* The scene -------------------------------------------------------------------------------- */

export function Showroom({ progress }: { progress: MotionValue<number> }) {
  const parts = useChairParts();
  const floor = useMemo(() => concreteTextures(), []);
  const placards = useMemo(() => MARKETS.map((m) => placardTexture(m.name, m.code)), []);
  const turns = useRef<(THREE.Group | null)[]>([]);
  const state = useRef({ t: 0 });
  const plinthTop = useMemo(
    () => new THREE.MeshStandardMaterial({ color: "#2a2826", roughness: 0.55 }),
    [],
  );
  const glow = useMemo(
    () => new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 1.8, 1.2), toneMapped: false }),
    [],
  );
  useFrame((_, dt) => {
    state.current.t += Math.min(dt, 0.05);
    const t = state.current.t;
    const h = progress.get();
    turns.current.forEach((g, i) => {
      if (!g) return;
      // Each chair swivels a little in its own time; hovered, they all come round to face you.
      const idle = 0.28 * Math.sin(t * 0.35 + i * 1.3);
      const target = ROW[i].turn + idle * (1 - h) + h * (0.55 - i * 0.05);
      g.rotation.y += (target - g.rotation.y) * Math.min(1, dt * 3);
    });
  });
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[30, 30]} />
        <meshPhysicalMaterial
          map={floor.map}
          roughnessMap={floor.roughness}
          roughness={0.55}
          clearcoat={0.45}
          clearcoatRoughness={0.25}
        />
      </mesh>
      <Slats />
      <StoreScreen />
      {ROW.map(({ at }, i) => (
        <group key={MARKETS[i].code} position={at}>
          {/* A low round plinth with a line of warm light under its lip. */}
          <mesh position={[0, 0.035, 0]} castShadow receiveShadow material={plinthTop}>
            <cylinderGeometry args={[0.5, 0.5, 0.06, 96]} />
          </mesh>
          <mesh position={[0, 0.004, 0]} rotation={[Math.PI / 2, 0, 0]} material={glow}>
            <torusGeometry args={[0.49, 0.004, 6, 128]} />
          </mesh>
          <group
            position={[0, 0.065, 0]}
            ref={(g) => {
              turns.current[i] = g;
            }}
            rotation={[0, ROW[i].turn, 0]}
          >
            <KnitChair knitColour={MARKETS[i].knit} frameColour={MARKETS[i].frame} parts={parts} />
          </group>
          {/* The market's card, on a little foot at the front of the plinth. */}
          <group position={[0.18, 0.065, 0.42]} rotation={[-0.25, -0.62, 0]}>
            <mesh position={[0, 0.05, 0]} castShadow>
              <boxGeometry args={[0.16, 0.08, 0.004]} />
              <meshStandardMaterial map={placards[i]} roughness={0.5} />
            </mesh>
            <mesh position={[0, 0.005, -0.012]}>
              <boxGeometry args={[0.1, 0.01, 0.04]} />
              <meshStandardMaterial color="#1a1a1a" roughness={0.4} />
            </mesh>
          </group>
          <Pendant at={[0, 0, 0]} />
        </group>
      ))}
      <Plant scale={2.2} position={[-1.0, 0, -1.4]} rotation={[0, 0.8, 0]} />
      {/* One soft overhead key that carries the shadows for the whole row. */}
      <Spot
        position={[1.0, 6, 1.5]}
        target={[2, 0, -1]}
        angle={0.7}
        intensity={2.2}
        color="#fff1e2"
        castShadow
      />
      <directionalLight position={[4, 3, -4]} intensity={0.6} color="#b8c6ff" />
      <hemisphereLight args={["#d8dce6", "#0a0a0a", 0.08]} />
    </group>
  );
}
