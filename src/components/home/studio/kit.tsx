"use client";

import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";

/*
 * Parts shared by the studio scenes (home/StudioScene): small geometry helpers, canvas textures,
 * the chair bases and the scanned plant. Scenes are in metres.
 */

export const SCENE = "/scene";
export const PLANT_URL = `${SCENE}/models/potted_plant_04/potted_plant_04.gltf`;
export const OAK = `${SCENE}/textures/grey_oak_veneer_01`;
export const WALNUT = `${SCENE}/textures/american_walnut_veneer`;
export const LINEN = `${SCENE}/textures/rough_linen`;

export type V3 = [number, number, number];

export const rbox = (w: number, h: number, d: number, r = 0.01, segments = 3) =>
  new RoundedBoxGeometry(w, h, d, segments, Math.min(r, w / 2, h / 2, d / 2) * 0.999);

export function rng(seed: number) {
  let a = seed;
  return () => {
    a = (a * 1664525 + 1013904223) % 4294967296;
    return a / 4294967296;
  };
}

export function canvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
  { srgb = true, repeat = false }: { srgb?: boolean; repeat?: boolean } = {},
) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  texture.anisotropy = 8;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** Lathe a profile ([radius, height] in metres) into a turned object. */
export const turned = (profile: [number, number][], segments = 48) =>
  new THREE.LatheGeometry(
    profile.map(([r, y]) => new THREE.Vector2(r, y)),
    segments,
  );

/** A tube along a smooth path through the given points. */
export const tube = (points: V3[], radius: number, closed = false, segments = 64) =>
  new THREE.TubeGeometry(
    new THREE.CatmullRomCurve3(
      points.map((p) => new THREE.Vector3(...p)),
      closed,
      "centripetal",
    ),
    segments,
    radius,
    10,
    closed,
  );

/** A lit display: the screenshot as it glows, untouched by the lamps or the grade. */
export function ScreenMaterial({ map, level = 0.9 }: { map: THREE.Texture; level?: number }) {
  return <meshBasicMaterial map={map} color={[level, level, level]} toneMapped={false} />;
}

/** Fine knit: a fabric with open stitches, as a transparent tiling map (tinted by the material). */
export function knitTexture() {
  const texture = canvasTexture(
    64,
    64,
    (ctx) => {
      ctx.clearRect(0, 0, 64, 64);
      // Rows of stitches: light ribs with small openings between them, offset row to row.
      ctx.fillStyle = "rgba(255,255,255,0.92)";
      ctx.fillRect(0, 0, 64, 64);
      // Open stitches in offset rows: the light through them is what makes the knit read.
      for (let y = 0; y < 64; y += 8) {
        for (let x = (y / 8) % 2 ? 4 : 0; x < 72; x += 8) {
          ctx.clearRect(x - 2.5, y + 2, 5, 4);
        }
      }
    },
    { srgb: false, repeat: true },
  );
  return texture;
}

/** A fine pebble for leather and plastics, as a bump map. */
export function grainTexture(seed = 7, size = 256, dots = 9000) {
  return canvasTexture(
    size,
    size,
    (ctx) => {
      const random = rng(seed);
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, size, size);
      for (let i = 0; i < dots; i++) {
        ctx.fillStyle = random() > 0.5 ? "rgba(255,255,255,0.18)" : "rgba(0,0,0,0.2)";
        ctx.beginPath();
        ctx.arc(random() * size, random() * size, 0.6 + random() * 1.2, 0, Math.PI * 2);
        ctx.fill();
      }
    },
    { srgb: false, repeat: true },
  );
}

/* Chair bases ----------------------------------------------------------------------------- */

/** One leg of a five-star base: tapering and dropping from the hub to the caster. */
function legGeometry(length: number, width: number, height: number) {
  const g = new THREE.BoxGeometry(width, height, length, 2, 2, 8);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getZ(i) + length / 2) / length; // 0 at the hub, 1 at the tip
    p.setX(i, p.getX(i) * (1 - 0.45 * t));
    p.setY(i, p.getY(i) * (1 - 0.35 * t) - 0.035 * t * t);
  }
  g.translate(0, 0, length / 2);
  g.computeVertexNormals();
  return g;
}

/**
 * A five-star base on twin-wheel casters, with its gas column and bellows: the seat sits on top,
 * at `height` metres.
 */
export function ChairBase({
  finish,
  dark,
  height = 0.4,
  span = 0.33,
  wheel = 0.03,
}: {
  finish: THREE.Material;
  dark: THREE.Material;
  height?: number;
  span?: number;
  wheel?: number;
}) {
  const g = useMemo(
    () => ({
      leg: legGeometry(span - 0.02, 0.055, 0.045),
      hood: new THREE.CylinderGeometry(wheel * 1.05, wheel * 1.05, 0.026, 18, 1, false, 0, Math.PI),
      wheel: new THREE.CylinderGeometry(wheel, wheel, 0.013, 24),
      hub: new THREE.CylinderGeometry(0.05, 0.062, 0.07, 32),
      column: new THREE.CylinderGeometry(0.022, 0.022, 1, 24),
      sleeve: new THREE.CylinderGeometry(0.032, 0.034, 1, 24),
      fold: new THREE.TorusGeometry(0.034, 0.005, 8, 24),
    }),
    [span, wheel],
  );
  const legY = 0.1;
  const sleeveTop = legY + 0.05 + (height - legY) * 0.45;
  return (
    <group>
      {[0, 1, 2, 3, 4].map((i) => (
        <group key={i} rotation={[0, (i / 5) * Math.PI * 2 + 0.3, 0]}>
          <mesh geometry={g.leg} material={finish} position={[0, legY, 0.03]} castShadow />
          {/* The caster: a hood over two wheels, on a stem that swivels. */}
          <group position={[0, 0, span + 0.01]} rotation={[0, 0.4 * (i - 2), 0]}>
            <mesh
              geometry={g.hood}
              material={dark}
              position={[0, wheel + 0.004, 0]}
              rotation={[0, 0, Math.PI / 2]}
              castShadow
            />
            {[-1, 1].map((s) => (
              <mesh
                key={s}
                geometry={g.wheel}
                material={dark}
                position={[s * 0.011, wheel, 0.004]}
                rotation={[0, 0, Math.PI / 2]}
                castShadow
              />
            ))}
          </group>
        </group>
      ))}
      <mesh geometry={g.hub} material={finish} position={[0, legY, 0]} castShadow />
      <mesh
        geometry={g.sleeve}
        material={dark}
        position={[0, (legY + sleeveTop) / 2, 0]}
        scale={[1, sleeveTop - legY, 1]}
        castShadow
      />
      {[0, 1, 2, 3].map((i) => (
        <mesh
          key={i}
          geometry={g.fold}
          material={dark}
          position={[0, sleeveTop - 0.012 - i * 0.022, 0]}
          rotation={[Math.PI / 2, 0, 0]}
        />
      ))}
      <mesh
        geometry={g.column}
        material={chrome}
        position={[0, (sleeveTop + height) / 2, 0]}
        scale={[1, height - sleeveTop, 1]}
        castShadow
      />
    </group>
  );
}

export const chrome = new THREE.MeshStandardMaterial({
  color: "#e8eaee",
  metalness: 1,
  roughness: 0.12,
});

/* The plant ------------------------------------------------------------------------------- */

const matteBlack = new THREE.MeshStandardMaterial({ color: "#151515", roughness: 0.85 });

/** The scanned plant (CC0, the same as on the GPTChart desk), its pot re-finished. */
export function Plant({
  scale = 1,
  pot = matteBlack,
  lift = 1.6,
  ...props
}: {
  scale?: number;
  pot?: THREE.Material;
  /** How much to brighten the leaves, which go near-black in a dark room. */
  lift?: number;
  position?: V3;
  rotation?: V3;
}) {
  const { scene } = useGLTF(PLANT_URL);
  const plant = useMemo(() => {
    const copy = scene.clone(true);
    copy.traverse((child) => {
      const mesh = child as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      const part = mesh.name.split("_").pop();
      if (part === "ground") mesh.visible = false;
      else if (part === "pot") mesh.material = pot;
      else if (part === "plant") {
        const leaf = (mesh.material as THREE.MeshStandardMaterial).clone();
        leaf.color.setScalar(lift);
        leaf.envMapIntensity = 2.5;
        leaf.emissive.set("#12280c");
        leaf.emissiveMap = leaf.map;
        leaf.emissiveIntensity = 0.4;
        mesh.material = leaf;
      }
    });
    return copy;
  }, [scene, pot, lift]);
  return <primitive object={plant} scale={scale} {...props} />;
}

useGLTF.preload(PLANT_URL);

/* Lights ---------------------------------------------------------------------------------- */

type SpotProps = {
  position: V3;
  /** Where the light points, in the same space as its position. */
  target: V3;
  angle?: number;
  penumbra?: number;
  intensity?: number;
  color?: string;
  castShadow?: boolean;
  shadowSize?: number;
  map?: THREE.Texture | null;
};

/** A spotlight aimed at a point: its target lives in the scene, so it follows the light's group. */
export function Spot({
  position,
  target,
  angle = 0.5,
  penumbra = 1,
  intensity = 1,
  color = "#ffffff",
  castShadow = false,
  shadowSize = 2048,
  map = null,
}: SpotProps) {
  const aim = useMemo(() => new THREE.Object3D(), []);
  return (
    <>
      <primitive object={aim} position={target} />
      <spotLight
        position={position}
        target={aim}
        angle={angle}
        penumbra={penumbra}
        intensity={intensity}
        decay={0}
        color={color}
        castShadow={castShadow}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-bias={-0.0003}
        shadow-normalBias={0.02}
        map={map}
      />
    </>
  );
}
