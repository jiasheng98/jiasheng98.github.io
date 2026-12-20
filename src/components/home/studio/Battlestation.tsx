"use client";

import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import { useMemo, useRef } from "react";
import * as THREE from "three";

import {
  canvasTexture,
  ChairBase,
  grainTexture,
  LINEN,
  Plant,
  rbox,
  rng,
  ScreenMaterial,
  Spot,
  tube,
  turned,
  type V3,
} from "./kit";

/*
 * TTRacing: a gaming room at night, over the shoulder of one of the brand's racing chairs. A
 * curved monitor and a portrait one show the store; the room is lit by the screens and by red
 * light: under the desk, behind the shelf, in the PC and the hexagon panels on the wall. The
 * lights breathe and the fans turn; on hover the camera comes past the chair to the screens.
 */

export const BATTLESTATION_SHOT = {
  rest: { eye: [-0.98, 1.6, 1.38] as V3, look: [0.02, 1.0, -1.1] as V3, fov: 38 },
  hover: { eye: [-0.42, 1.32, 0.46] as V3, look: [0.05, 1.08, -1.3] as V3, fov: 38 },
  focus: { rest: [-0.05, 1.05, -1.25] as V3, hover: [0, 1.1, -1.3] as V3, range: 1.6 },
  sway: 0.025,
  exposure: 1.0,
  environment: 0.18,
};

const RED = new THREE.Color(3.2, 0.12, 0.14);

/* Materials -------------------------------------------------------------------------------- */

function useMaterials() {
  return useMemo(() => {
    const grain = grainTexture(11, 256, 14000);
    grain.repeat.set(6, 6);
    return {
      leather: new THREE.MeshPhysicalMaterial({
        color: "#141416",
        roughness: 0.48,
        clearcoat: 0.25,
        clearcoatRoughness: 0.5,
        bumpMap: grain,
        bumpScale: 0.6,
      }),
      redLeather: new THREE.MeshPhysicalMaterial({
        color: "#a3101a",
        roughness: 0.45,
        clearcoat: 0.3,
        bumpMap: grain,
        bumpScale: 0.6,
      }),
      black: new THREE.MeshStandardMaterial({ color: "#0d0d0f", roughness: 0.45 }),
      satin: new THREE.MeshStandardMaterial({ color: "#1a1b1e", roughness: 0.35, metalness: 0.6 }),
      alu: new THREE.MeshStandardMaterial({ color: "#2a2b2f", metalness: 0.9, roughness: 0.3 }),
      glow: new THREE.MeshBasicMaterial({ color: RED.clone(), toneMapped: false }),
    };
  }, []);
}
type Materials = ReturnType<typeof useMaterials>;

/* The racing chair ------------------------------------------------------------------------- */

/** The back's outline (right half), from the seat up to the top of the headrest. */
const BACK: [number, number][] = [
  [0.24, 0],
  [0.29, 0.07],
  [0.3, 0.15],
  [0.275, 0.32],
  [0.29, 0.5],
  [0.3, 0.58],
  [0.27, 0.66],
  [0.17, 0.7],
  [0.155, 0.76],
  [0.16, 0.84],
  [0.13, 0.885],
];

function backShape(scale = 1) {
  const s = new THREE.Shape();
  s.moveTo(0, 0);
  for (const [x, y] of BACK) s.lineTo(x * scale, y);
  s.quadraticCurveTo(0, 0.905, -0.13 * scale, 0.885);
  for (const [x, y] of [...BACK].reverse().slice(1)) s.lineTo(-x * scale, y);
  s.lineTo(0, 0);
  return s;
}

/** Curves a part round its vertical axis: the edges come forward by k·x². */
function wrap(g: THREE.BufferGeometry, k: number) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + k * p.getX(i) ** 2);
  p.needsUpdate = true;
  g.computeVertexNormals();
  return g;
}

function RacingChair({ m }: { m: Materials }) {
  const g = useMemo(() => {
    const shape = backShape();
    for (const side of [-1, 1]) {
      const slot = new THREE.Path();
      slot.absellipse(side * 0.095, 0.62, 0.022, 0.04, 0, Math.PI * 2, false, 0);
      shape.holes.push(slot);
    }
    const shell = new THREE.ExtrudeGeometry(shape, {
      depth: 0.07,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.028,
      bevelSegments: 6,
      curveSegments: 16,
    });
    const piping = new THREE.ExtrudeGeometry(backShape(1.0), {
      depth: 0.012,
      bevelEnabled: true,
      bevelThickness: 0.004,
      bevelSize: 0.034,
      bevelSegments: 2,
      curveSegments: 16,
    });
    piping.translate(0, 0, 0.03);
    // The back panel: a fabric inset on the rear, with two red stripes.
    const panel = new THREE.ShapeGeometry(backShape(0.78), 16);
    panel.scale(1, 0.9, 1);
    panel.translate(0, 0.03, 0);
    return {
      shell: wrap(shell, 0.9),
      piping: wrap(piping, 0.9),
      panel: wrap(panel, 0.9),
      stripe: rbox(0.03, 0.5, 0.006, 0.003),
      seat: wrap(rbox(0.5, 0.1, 0.5, 0.045, 4), -0.6),
      bolster: rbox(0.085, 0.14, 0.5, 0.04, 4),
      pillow: rbox(0.26, 0.15, 0.08, 0.04, 4),
      strap: rbox(0.035, 0.18, 0.006, 0.002),
      armPost: rbox(0.05, 0.24, 0.07, 0.012),
      armPad: rbox(0.1, 0.035, 0.27, 0.016, 4),
      mechanism: rbox(0.3, 0.06, 0.3, 0.015),
      stem: rbox(0.22, 0.16, 0.05, 0.015),
    };
  }, []);
  const linen = useTexture(
    { normalMap: `${LINEN}_nor.webp`, roughnessMap: `${LINEN}_rough.webp` },
    (t) => {
      for (const tex of Array.isArray(t) ? t : [t]) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(5, 5);
      }
    },
  );
  const fabric = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#1d1d20",
        normalMap: linen.normalMap,
        roughnessMap: linen.roughnessMap,
      }),
    [linen],
  );
  return (
    <group>
      <ChairBase finish={m.satin} dark={m.black} height={0.42} span={0.36} wheel={0.035} />
      <mesh geometry={g.mechanism} material={m.black} position={[0, 0.43, 0]} castShadow />
      <mesh
        geometry={g.seat}
        material={m.leather}
        position={[0, 0.5, 0.02]}
        castShadow
        receiveShadow
      />
      {[-1, 1].map((s) => (
        <group key={s}>
          <mesh
            geometry={g.bolster}
            material={m.redLeather}
            position={[s * 0.255, 0.535, 0.02]}
            rotation={[0, 0, s * -0.25]}
            castShadow
          />
          <mesh
            geometry={g.armPost}
            material={m.black}
            position={[s * 0.33, 0.58, -0.04]}
            castShadow
          />
          <mesh
            geometry={g.armPad}
            material={m.leather}
            position={[s * 0.33, 0.715, -0.01]}
            castShadow
          />
        </group>
      ))}
      {/* The back, reclined a touch, joined to the seat by a stem. */}
      <mesh
        geometry={g.stem}
        material={m.black}
        position={[0, 0.5, -0.26]}
        rotation={[0.3, 0, 0]}
        castShadow
      />
      <group position={[0, 0.53, -0.27]} rotation={[-0.17, 0, 0]}>
        <mesh
          geometry={g.shell}
          material={m.leather}
          position={[0, 0, -0.035]}
          castShadow
          receiveShadow
        />
        <mesh geometry={g.piping} material={m.redLeather} position={[0, 0, -0.035]} castShadow />
        {/* The rear: a fabric panel and two red stripes, facing back. */}
        <mesh
          geometry={g.panel}
          material={fabric}
          position={[0, 0, -0.073]}
          rotation={[0, Math.PI, 0]}
        />
        {[-1, 1].map((s) => (
          <mesh
            key={s}
            geometry={g.stripe}
            material={m.redLeather}
            position={[s * 0.07, 0.36, -0.068 + 0.9 * 0.0049]}
          />
        ))}
        {/* The headrest pillow's straps, through the slots. */}
        {[-1, 1].map((s) => (
          <mesh
            key={`strap${s}`}
            geometry={g.strap}
            material={m.black}
            position={[s * 0.095, 0.6, -0.074]}
          />
        ))}
        <mesh geometry={g.pillow} material={m.leather} position={[0, 0.66, 0.08]} castShadow />
        <mesh
          geometry={g.pillow}
          material={m.leather}
          position={[0, 0.17, 0.09]}
          scale={[1.2, 1, 1]}
          castShadow
        />
      </group>
    </group>
  );
}

/* The desk and what's on it --------------------------------------------------------------- */

function curvedPanel(radius: number, width: number, height: number) {
  const span = width / radius;
  const g = new THREE.CylinderGeometry(
    radius,
    radius,
    height,
    64,
    1,
    true,
    Math.PI - span / 2,
    span,
  );
  g.translate(0, 0, radius);
  return g;
}

function Monitors({ m }: { m: Materials }) {
  const [home, mobile] = useTexture(
    ["/work/ttracing/home.webp", "/work/ttracing/home-mobile.webp"],
    (t) => {
      for (const tex of Array.isArray(t) ? t : [t]) tex.colorSpace = THREE.SRGBColorSpace;
    },
  );
  const curved = useMemo(() => {
    const flipped = home.clone();
    flipped.wrapS = THREE.RepeatWrapping;
    flipped.repeat.x = -1;
    flipped.needsUpdate = true;
    const W = 0.84;
    const H = W / (1920 / 1074);
    return {
      map: flipped,
      W,
      H,
      screen: curvedPanel(1.5, W, H),
      shell: curvedPanel(1.515, W + 0.022, H + 0.03),
    };
  }, [home]);
  return (
    <group>
      {/* The main screen: wide and curved. */}
      <group position={[-0.17, 1.13, -1.3]}>
        <mesh geometry={curved.shell} castShadow>
          <meshStandardMaterial color="#0b0b0d" roughness={0.4} side={THREE.DoubleSide} />
        </mesh>
        <mesh geometry={curved.screen} position={[0, 0, 0.002]}>
          <meshBasicMaterial
            map={curved.map}
            color={[0.95, 0.95, 0.95]}
            toneMapped={false}
            side={THREE.DoubleSide}
          />
        </mesh>
        <rectAreaLight args={["#dfe6ff", 3.2, curved.W, curved.H]} position={[0, 0, 0.05]} />
      </group>
      {/* A second screen on its side, angled in: the store on a phone. */}
      <group position={[0.5, 1.17, -1.24]} rotation={[0, -0.5, 0]}>
        <mesh castShadow>
          <primitive object={rbox(0.3, 0.6, 0.03, 0.008)} attach="geometry" />
          <meshStandardMaterial color="#0b0b0d" roughness={0.4} />
        </mesh>
        <mesh position={[0, 0, 0.016]}>
          <planeGeometry
            args={[0.272, 0.272 / (780 / 1692) > 0.58 ? 0.58 : 0.272 / (780 / 1692)]}
          />
          <ScreenMaterial map={mobile} level={0.9} />
        </mesh>
        <rectAreaLight args={["#dfe6ff", 1.6, 0.27, 0.57]} position={[0, 0, 0.03]} />
      </group>
      {/* The arm both screens hang from, clamped to the back of the desk. */}
      <mesh material={m.alu} position={[0.15, 0.98, -1.42]} castShadow>
        <cylinderGeometry args={[0.018, 0.018, 0.48, 16]} />
      </mesh>
      <mesh
        material={m.alu}
        geometry={tube(
          [
            [0.15, 1.12, -1.42],
            [-0.05, 1.13, -1.38],
            [-0.17, 1.13, -1.33],
          ],
          0.016,
        )}
        castShadow
      />
      <mesh
        material={m.alu}
        geometry={tube(
          [
            [0.15, 1.15, -1.42],
            [0.38, 1.16, -1.38],
            [0.48, 1.17, -1.28],
          ],
          0.016,
        )}
        castShadow
      />
    </group>
  );
}

/** A tenkeyless board: every key a cap, lit red from beneath. */
function Keyboard({ m }: { m: Materials }) {
  const caps = useMemo(() => {
    const list: { x: number; z: number; w: number }[] = [];
    const pitch = 0.019;
    const rows = [15, 14.5, 13.5, 12.5, 9];
    rows.forEach((keys, r) => {
      let x = 0;
      const widths =
        r === 4
          ? [1.25, 1.25, 1.25, 6.25, 1.25, 1.25, 1.25, 1.25]
          : Array.from({ length: Math.round(keys) }, () => (r === 0 ? 1 : 1 + (r % 2) * 0.04));
      for (const w of widths) {
        list.push({ x: x + (w * pitch) / 2, z: r * pitch, w: w * pitch - 0.003 });
        x += w * pitch;
      }
    });
    return list;
  }, []);
  const setUp = (mesh: THREE.InstancedMesh | null) => {
    if (!mesh) return;
    const matrix = new THREE.Matrix4();
    caps.forEach((c, i) => {
      matrix.compose(
        new THREE.Vector3(c.x - 0.145, 0.012, c.z - 0.04),
        new THREE.Quaternion(),
        new THREE.Vector3(c.w / 0.016, 1, 1),
      );
      mesh.setMatrixAt(i, matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };
  const cap = useMemo(() => rbox(0.016, 0.009, 0.016, 0.003), []);
  return (
    <group position={[-0.2, 0.755, -0.93]} rotation={[0, 0.04, 0]}>
      <mesh material={m.black} castShadow>
        <primitive object={rbox(0.36, 0.022, 0.13, 0.008)} attach="geometry" />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0115, 0]}>
        <planeGeometry args={[0.34, 0.11]} />
        <meshBasicMaterial color={[2.4, 0.1, 0.12]} toneMapped={false} />
      </mesh>
      <instancedMesh ref={setUp} args={[cap, undefined, caps.length]} castShadow>
        <meshStandardMaterial color="#121214" roughness={0.6} />
      </instancedMesh>
    </group>
  );
}

function Headset({ m }: { m: Materials }) {
  const band = useMemo(() => {
    const g = new THREE.TorusGeometry(0.085, 0.011, 10, 40, Math.PI);
    return g;
  }, []);
  return (
    <group position={[-0.72, 0.74, -1.25]} rotation={[0, 0.5, 0]}>
      <mesh material={m.alu} position={[0, 0.006, 0]} castShadow>
        <cylinderGeometry args={[0.065, 0.075, 0.012, 32]} />
      </mesh>
      <mesh material={m.alu} position={[0, 0.14, 0]} castShadow>
        <cylinderGeometry args={[0.008, 0.008, 0.27, 12]} />
      </mesh>
      <group position={[0, 0.2, 0]}>
        <mesh geometry={band} material={m.leather} castShadow />
        {[-1, 1].map((s) => (
          <group key={s} position={[s * 0.088, -0.035, 0]} rotation={[0, 0, Math.PI / 2]}>
            <mesh material={m.black} castShadow>
              <cylinderGeometry args={[0.048, 0.048, 0.035, 32]} />
            </mesh>
            <mesh material={m.glow} position={[0, s * 0.019, 0]}>
              <torusGeometry args={[0.03, 0.0015, 6, 32]} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

function Microphone({ m }: { m: Materials }) {
  const arm = useMemo(
    () =>
      tube(
        [
          [-0.78, 0.76, -1.45],
          [-0.78, 1.08, -1.4],
          [-0.66, 1.22, -1.2],
          [-0.52, 1.12, -1.02],
        ],
        0.009,
      ),
    [],
  );
  return (
    <group>
      <mesh geometry={arm} material={m.black} castShadow />
      <group position={[-0.5, 1.07, -0.99]} rotation={[0.35, 0.3, 0]}>
        <mesh material={m.satin} castShadow>
          <cylinderGeometry args={[0.025, 0.025, 0.14, 24]} />
        </mesh>
        <mesh position={[0, -0.075, 0]} material={m.glow}>
          <torusGeometry args={[0.025, 0.002, 6, 24]} />
        </mesh>
      </group>
    </group>
  );
}

function Tower({ m, fans }: { m: Materials; fans: React.RefObject<(THREE.Mesh | null)[]> }) {
  return (
    <group position={[1.0, 0, -1.18]} rotation={[0, -0.12, 0]}>
      <mesh material={m.black} position={[0, 0.25, 0]} castShadow receiveShadow>
        <primitive object={rbox(0.24, 0.5, 0.48, 0.01)} attach="geometry" />
      </mesh>
      {/* The glass side, and three lit fans behind it. */}
      <mesh position={[-0.121, 0.26, 0]} rotation={[0, -Math.PI / 2, 0]}>
        <planeGeometry args={[0.44, 0.44]} />
        <meshPhysicalMaterial color="#202024" roughness={0.04} transparent opacity={0.28} />
      </mesh>
      {[0, 1, 2].map((i) => (
        <group key={i} position={[-0.1, 0.12 + i * 0.13, 0.17]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh material={m.glow}>
            <torusGeometry args={[0.055, 0.005, 8, 40]} />
          </mesh>
          <mesh
            ref={(el) => {
              fans.current[i] = el;
            }}
          >
            <circleGeometry args={[0.05, 7]} />
            <meshStandardMaterial color="#1c1c1f" roughness={0.5} />
          </mesh>
        </group>
      ))}
      <pointLight
        position={[-0.2, 0.3, 0.1]}
        color="#ff2230"
        intensity={0.25}
        distance={1.4}
        decay={2}
      />
    </group>
  );
}

/* The room --------------------------------------------------------------------------------- */

const HEX = new THREE.CylinderGeometry(0.15, 0.15, 0.035, 6);
HEX.rotateX(Math.PI / 2);
HEX.rotateZ(Math.PI / 6);

const HEXES: { q: number; r: number; lit: boolean; red: boolean }[] = [
  { q: 0, r: 0, lit: true, red: false },
  { q: 1, r: 0, lit: false, red: true },
  { q: 2, r: 0, lit: false, red: false },
  { q: 0, r: 1, lit: false, red: false },
  { q: 1, r: 1, lit: true, red: false },
  { q: -1, r: 1, lit: false, red: true },
  { q: 1, r: -1, lit: false, red: false },
  { q: 2, r: -1, lit: true, red: true },
  { q: 3, r: -1, lit: false, red: false },
];

function Wall({ m, felt }: { m: Materials; felt: THREE.Material }) {
  const redFelt = useMemo(() => {
    const f = (felt as THREE.MeshStandardMaterial).clone();
    f.color.set("#7a0f16");
    return f;
  }, [felt]);
  return (
    <group>
      {/* The back wall and the left one, in a dark plaster. */}
      <mesh position={[0, 1.6, -1.6]} receiveShadow>
        <planeGeometry args={[8, 3.2]} />
        <meshStandardMaterial color="#141314" roughness={0.9} />
      </mesh>
      <mesh position={[-1.75, 1.6, 0.4]} rotation={[0, Math.PI / 2, 0]} receiveShadow>
        <planeGeometry args={[5, 3.2]} />
        <meshStandardMaterial color="#121112" roughness={0.9} />
      </mesh>
      {/* Hexagon acoustic panels in a cluster above the second screen. */}
      <group position={[0.78, 1.66, -1.58]} scale={0.8}>
        {HEXES.map(({ q, r, lit, red }) => {
          const x = q * 0.27 + r * 0.135;
          const y = r * 0.235;
          return (
            <group key={`${q}:${r}`} position={[x, y, 0.018]}>
              <mesh geometry={HEX} material={red ? redFelt : felt} castShadow receiveShadow />
              {lit && (
                <mesh
                  geometry={HEX}
                  material={m.glow}
                  position={[0, 0, -0.012]}
                  scale={[1.1, 1.1, 0.3]}
                />
              )}
            </group>
          );
        })}
      </group>
      {/* A floating shelf on the left wall, lit red from beneath. */}
      <group position={[-1.62, 1.42, -0.85]}>
        <mesh material={m.black} castShadow receiveShadow>
          <primitive object={rbox(0.24, 0.035, 0.9, 0.006)} attach="geometry" />
        </mesh>
        <mesh material={m.glow} position={[-0.05, -0.02, 0]}>
          <boxGeometry args={[0.01, 0.006, 0.86]} />
        </mesh>
        <pointLight
          position={[0.0, -0.12, 0]}
          color="#ff1f2b"
          intensity={0.5}
          distance={1.6}
          decay={2}
        />
        {/* Books, a trophy and a little plant along it. */}
        {[
          ["#2a2a2e", 0.22, 0.035],
          ["#7a1218", 0.2, 0.03],
          ["#3b3c40", 0.24, 0.04],
          ["#1a1a1c", 0.21, 0.028],
        ].map(([colour, h, w], i) => (
          <mesh key={i} position={[0, 0.0175 + (h as number) / 2, 0.3 + i * 0.038]} castShadow>
            <boxGeometry args={[0.16, h as number, w as number]} />
            <meshStandardMaterial color={colour as string} roughness={0.7} />
          </mesh>
        ))}
        <group position={[0.0, 0.0175, -0.05]}>
          <mesh castShadow>
            <primitive
              object={turned([
                [0, 0],
                [0.04, 0],
                [0.04, 0.025],
                [0.012, 0.035],
                [0.01, 0.08],
                [0.045, 0.11],
                [0.05, 0.17],
                [0.045, 0.17],
                [0.0, 0.12],
              ])}
              attach="geometry"
            />
            <meshStandardMaterial color="#c8a24a" metalness={1} roughness={0.25} />
          </mesh>
        </group>
        <Plant scale={0.75} position={[0, 0.0175, -0.33]} />
      </group>
    </group>
  );
}

/* The scene -------------------------------------------------------------------------------- */

export function Battlestation({ progress }: { progress: MotionValue<number> }) {
  const m = useMaterials();
  const fans = useRef<(THREE.Mesh | null)[]>([]);
  const lights = useRef<{ wash: THREE.SpotLight | null; under: THREE.PointLight | null }>({
    wash: null,
    under: null,
  });
  const linen = useTexture(
    { normalMap: `${LINEN}_nor.webp`, roughnessMap: `${LINEN}_rough.webp` },
    (t) => {
      for (const tex of Array.isArray(t) ? t : [t]) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(2, 2);
      }
    },
  );
  const felt = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#222226",
        normalMap: linen.normalMap,
        roughness: 0.95,
      }),
    [linen],
  );
  const rug = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: "#1b1b1d",
        normalMap: linen.normalMap,
        roughnessMap: linen.roughnessMap,
      }),
    [linen],
  );
  const mat = useMemo(
    () =>
      canvasTexture(1024, 400, (ctx) => {
        ctx.fillStyle = "#141416";
        ctx.fillRect(0, 0, 1024, 400);
        const random = rng(9);
        for (let i = 0; i < 6000; i++) {
          ctx.fillStyle = random() > 0.5 ? "rgba(255,255,255,0.025)" : "rgba(0,0,0,0.05)";
          ctx.fillRect(random() * 1024, random() * 400, 2, 2);
        }
        // Red stitching round the edge.
        ctx.strokeStyle = "#c0141f";
        ctx.lineWidth = 6;
        ctx.setLineDash([14, 8]);
        ctx.strokeRect(10, 10, 1004, 380);
      }),
    [],
  );
  const state = useRef({ t: 0 });
  useFrame((_, dt) => {
    state.current.t += Math.min(dt, 0.05);
    const t = state.current.t;
    const h = progress.get();
    // The red light breathes; the fans turn.
    const breath = 0.75 + 0.25 * Math.sin(t * 1.05);
    m.glow.color.copy(RED).multiplyScalar(breath * (1 + 0.2 * h));
    if (lights.current.wash) lights.current.wash.intensity = 9 * breath;
    if (lights.current.under) lights.current.under.intensity = 0.8 * breath;
    for (const fan of fans.current) if (fan) fan.rotation.z += dt * 10;
  });
  return (
    <group>
      {/* Floor: dark boards, and a rug under the chair. */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[8, 8]} />
        <meshStandardMaterial color="#121011" roughness={0.6} />
      </mesh>
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0.1, 0.004, -0.2]}
        receiveShadow
        material={rug}
      >
        <circleGeometry args={[1.0, 64]} />
      </mesh>
      <Wall m={m} felt={felt} />

      {/* The desk: a black top on a steel frame, with a stitched mat. */}
      <group>
        <mesh material={m.black} position={[-0.08, 0.725, -1.17]} castShadow receiveShadow>
          <primitive object={rbox(1.7, 0.035, 0.76, 0.01)} attach="geometry" />
        </mesh>
        {[-1, 1].map((s) => (
          <group key={s} position={[-0.08 + s * 0.78, 0, -1.17]}>
            <mesh material={m.alu} position={[0, 0.355, 0]} castShadow>
              <boxGeometry args={[0.05, 0.71, 0.05]} />
            </mesh>
            <mesh material={m.alu} position={[0, 0.012, 0]} castShadow>
              <boxGeometry args={[0.06, 0.025, 0.68]} />
            </mesh>
          </group>
        ))}
        <mesh position={[-0.1, 0.744, -0.95]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[1.25, 0.49]} />
          <meshStandardMaterial map={mat} roughness={0.9} />
        </mesh>
        {/* The underglow along the back edge, washing the wall red. */}
        <mesh material={m.glow} position={[-0.08, 0.705, -1.53]}>
          <boxGeometry args={[1.6, 0.008, 0.008]} />
        </mesh>
        <spotLight
          ref={(l) => {
            lights.current.wash = l;
            if (l) {
              l.target.position.set(-0.08, 2.4, -1.6);
              l.target.updateMatrixWorld();
            }
          }}
          position={[-0.08, 0.7, -1.48]}
          angle={1.0}
          penumbra={1}
          intensity={9}
          decay={0}
          color="#ff1a26"
        />
        <pointLight
          ref={(l) => {
            lights.current.under = l;
          }}
          position={[-0.08, 0.45, -1.1]}
          color="#ff1a26"
          intensity={0.8}
          distance={2.2}
          decay={2}
        />
      </group>
      <Monitors m={m} />
      <Keyboard m={m} />
      <mesh
        material={m.black}
        position={[0.25, 0.757, -0.93]}
        scale={[0.032, 0.018, 0.058]}
        castShadow
      >
        <sphereGeometry args={[1, 32, 16]} />
      </mesh>
      <Headset m={m} />
      <Microphone m={m} />
      <Tower m={m} fans={fans} />
      {/* A can, half drunk. */}
      <mesh position={[0.36, 0.805, -1.0]} castShadow>
        <cylinderGeometry args={[0.033, 0.033, 0.12, 32]} />
        <meshStandardMaterial color="#b0131c" metalness={0.8} roughness={0.3} />
      </mesh>

      <group position={[0.12, 0, -0.18]} rotation={[0, Math.PI - 0.12, 0]}>
        <RacingChair m={m} />
      </group>

      {/* A cool lamp from above and behind, just enough to draw the chair out of the dark. */}
      <Spot
        position={[-1.2, 2.9, 1.4]}
        target={[0.1, 0.8, -0.5]}
        angle={0.5}
        intensity={4}
        color="#d6deff"
        castShadow
      />
      <Spot
        position={[1.6, 1.8, 0.9]}
        target={[0.12, 0.9, -0.25]}
        angle={0.35}
        intensity={3}
        color="#ff5a5f"
      />
      <hemisphereLight args={["#c8ceda", "#0a0a0a", 0.05]} />
    </group>
  );
}
