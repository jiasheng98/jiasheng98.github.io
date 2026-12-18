import * as THREE from "three";
import {
  BONE,
  HEAD,
  LEGS,
  headPoint,
  NECK_PIVOT,
  TAIL_LINKS,
  TAIL_ROOT,
  type HorseBody,
  type HorseField,
} from "./horseBody";

/**
 * What goes on the body: the coat painted per vertex (colour, darker points on bays, white
 * socks and face markings, a dark muzzle, dapples on greys), the mane, forelock and tail as
 * strands of hair, and tack shaped to the body (saddle cloth, saddle, girth).
 */

export type Coat = {
  /** 毛色 as on a Japanese race card. */
  name: string;
  body: string;
  mane: string;
  /** Black lower legs (bays). */
  points: boolean;
  /** Share of Japanese thoroughbreds, for horses whose card gives no 毛色. */
  weight: number;
};

export const COATS: Coat[] = [
  { name: "鹿毛", body: "#7d401d", mane: "#15100c", points: true, weight: 45 },
  { name: "黒鹿毛", body: "#45281a", mane: "#110b08", points: true, weight: 20 },
  { name: "栗毛", body: "#a95a26", mane: "#9c5426", points: false, weight: 18 },
  { name: "芦毛", body: "#a6a49f", mane: "#cfccc5", points: false, weight: 8 },
  { name: "青鹿毛", body: "#28180f", mane: "#0c0806", points: true, weight: 5 },
  { name: "青毛", body: "#121010", mane: "#0a0807", points: false, weight: 2 },
  { name: "栃栗毛", body: "#5c3018", mane: "#c4a06a", points: false, weight: 2 },
  { name: "白毛", body: "#eeebe4", mane: "#f4f1ea", points: false, weight: 0.3 },
];

/** The card's 毛色 when it has one; otherwise one by share, fixed by the horse's name. */
export const coatFor = (coatColor: string | null | undefined, seed: number): Coat => {
  const named = coatColor ? COATS.find((coat) => coat.name === coatColor.trim()) : undefined;
  if (named) return named;
  const total = COATS.reduce((sum, coat) => sum + coat.weight, 0);
  let roll = (seed % 1000) / (1000 / total);
  for (const coat of COATS) {
    if (roll < coat.weight) return coat;
    roll -= coat.weight;
  }
  return COATS[0];
};

export type Markings = {
  /** White socks by leg (LH, RH, LF, RF): 0 none, 1 pastern, 2 up the cannon. */
  socks: number[];
  face: "none" | "star" | "blaze";
};

export const markingsFor = (seed: number): Markings => ({
  socks: [
    (seed >>> 4) % 5 === 0 ? 1 + ((seed >>> 12) % 2) : 0,
    (seed >>> 5) % 6 === 0 ? 1 + ((seed >>> 13) % 2) : 0,
    (seed >>> 7) % 4 === 0 ? 1 + ((seed >>> 14) % 2) : 0,
    (seed >>> 8) % 7 === 0 ? 1 + ((seed >>> 15) % 2) : 0,
  ],
  face: (["none", "star", "blaze", "none", "blaze"] as const)[(seed >>> 10) % 5],
});

const smoothstep = THREE.MathUtils.smoothstep;
/** 1 below `edge`, 0 above, blending over ±`soft` (three's smoothstep needs min < max). */
const below = (x: number, edge: number, soft: number) =>
  1 - smoothstep(x, edge - soft, edge + soft);

/** Value noise in 3D, 0..1, for dapples. */
const noise3 = (x: number, y: number, z: number) => {
  const hash = (i: number, j: number, k: number) => {
    const h = Math.sin(i * 127.1 + j * 311.7 + k * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const zi = Math.floor(z);
  const fx = x - xi;
  const fy = y - yi;
  const fz = z - zi;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const w = fz * fz * (3 - 2 * fz);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const corner = (i: number, j: number, k: number) => hash(xi + i, yi + j, zi + k);
  return lerp(
    lerp(lerp(corner(0, 0, 0), corner(1, 0, 0), u), lerp(corner(0, 1, 0), corner(1, 1, 0), u), v),
    lerp(lerp(corner(0, 0, 1), corner(1, 0, 1), u), lerp(corner(0, 1, 1), corner(1, 1, 1), u), v),
    w,
  );
};

/** The face's axis (forehead to nose) and the direction its front looks. */
const FACE_TOP = new THREE.Vector3(...headPoint(0.1, 0));
const FACE_AXIS = new THREE.Vector3(...HEAD.axis);
const FACE_FRONT = new THREE.Vector3(...HEAD.front);

/** Linear vertex colours for one horse. */
export const paintCoat = (body: HorseBody, coat: Coat, markings: Markings, seed: number) => {
  const colors = new Float32Array(body.points.length * 3);
  const base = new THREE.Color(coat.body);
  if (coat.name === "芦毛") {
    // Greys run from steel to nearly white with age.
    base.lerp(new THREE.Color("#d8d6d1"), ((seed >>> 3) % 100) / 140);
  }
  const dark = new THREE.Color(coat.mane);
  const white = new THREE.Color("#f1eee7");
  const muzzle = new THREE.Color(
    coat.name === "白毛" || coat.name === "芦毛" ? "#7d6f6b" : "#241c18",
  );
  const hoofDark = new THREE.Color("#2a2420");
  const hoofPale = new THREE.Color("#a3927d");
  const color = new THREE.Color();
  const offset = new THREE.Vector3();

  body.points.forEach((p, v) => {
    const region = body.regions[v];
    const leg = body.legs[v];
    const n = body.normals[v];
    color.copy(base);

    if (coat.name === "芦毛" && p.y > 0.7) {
      const dapple = smoothstep(noise3(p.x * 16, p.y * 16, p.z * 16), 0.55, 0.8);
      color.lerp(white, 0.35 * dapple);
    }

    if (leg >= 0) {
      const rig = LEGS[leg];
      const knee = rig.top[1] - rig.upperLength;
      const fetlock = knee - rig.cannonLength;
      if (coat.points) {
        // Black from just above the knee or hock down.
        color.lerp(dark, below(p.y, knee + 0.02, 0.08));
      }
      const sock = markings.socks[leg];
      if (sock) {
        const top = sock === 1 ? fetlock + 0.03 : fetlock + 0.17;
        color.lerp(white, below(p.y, top, 0.015));
      }
      if (region === "hoof") color.copy(sock ? hoofPale : hoofDark);
      // The inside of each leg sits in shade.
      if (Math.abs(p.x) < Math.abs(rig.x) - 0.01) color.multiplyScalar(0.88);
    }

    if (region === "head" || region === "muzzle") {
      offset.subVectors(p, FACE_TOP);
      const along = offset.dot(FACE_AXIS);
      const front = n.dot(FACE_FRONT);
      if (markings.face !== "none" && front > 0.45) {
        const reach = markings.face === "star" ? 0.1 : 0.4;
        const half = markings.face === "star" ? 0.028 : 0.018 + 0.03 * Math.max(0, along);
        const mark =
          below(Math.abs(p.x), half, 0.008) *
          smoothstep(along, -0.01, 0.03) *
          below(along, reach, 0.02);
        color.lerp(white, mark);
      }
      // A darker, finer-haired muzzle.
      color.lerp(muzzle, 0.7 * smoothstep(along, 0.34, 0.44));
    }

    // Light from above: the underside and belly a shade darker; creases (behind the elbow,
    // between the thighs, under the jaw) darker still.
    color.multiplyScalar(
      (0.78 + 0.22 * smoothstep(n.y, -0.7, 0.5)) * (0.5 + 0.5 * body.occlusion[v]),
    );
    color.toArray(colors, v * 3);
  });
  return colors;
};

// ---------------------------------------------------------------------------------------------
// Hair.

/** Strands drawn white on black: alpha for the mane and tail ribbons. */
export const hairTexture = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, 64, 256);
  let s = 19;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 70; i += 1) {
    // Root at the top, thinning toward a ragged tip.
    const x = 2 + rand() * 60;
    const end = 150 + rand() * 106;
    const gradient = ctx.createLinearGradient(0, 0, 0, end);
    gradient.addColorStop(0, "rgba(255,255,255,1)");
    gradient.addColorStop(0.8, "rgba(255,255,255,0.9)");
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.strokeStyle = gradient;
    ctx.lineWidth = 1.5 + rand() * 2.5;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.quadraticCurveTo(x + (rand() - 0.5) * 10, end / 2, x + (rand() - 0.5) * 16, end);
    ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  return texture;
};

/** A ribbon through `points`, `width` wide across `across`, tapering toward the end. */
const ribbon = (
  points: THREE.Vector3[],
  across: THREE.Vector3[],
  width: number,
  taper: number,
  out: { positions: number[]; uvs: number[]; indices: number[] },
  u0: number,
) => {
  const start = out.positions.length / 3;
  points.forEach((point, j) => {
    const t = j / (points.length - 1);
    const half = (width / 2) * (1 - taper * t);
    const side = across[j];
    out.positions.push(
      point.x - side.x * half,
      point.y - side.y * half,
      point.z - side.z * half,
      point.x + side.x * half,
      point.y + side.y * half,
      point.z + side.z * half,
    );
    out.uvs.push(u0, 1 - t, u0 + 0.25, 1 - t);
    if (j < points.length - 1) {
      const k = start + j * 2;
      out.indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  });
};

const toGeometry = (out: { positions: number[]; uvs: number[]; indices: number[] }) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(out.positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(out.uvs, 2));
  geometry.setIndex(out.indices);
  geometry.computeVertexNormals();
  return geometry;
};

const pivot = new THREE.Vector3(...NECK_PIVOT);

/**
 * The mane: locks lying along the crest from withers to poll, falling down the off side,
 * plus a forelock over the forehead. In the neck bone's frame.
 */
export const maneGeometry = (field: HorseField) => {
  const out = { positions: [] as number[], uvs: [] as number[], indices: [] as number[] };
  const crest = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 1.62, 0.5),
    new THREE.Vector3(0, 1.74, 0.76),
    new THREE.Vector3(0, 1.87, 1.02),
    new THREE.Vector3(0, 1.96, 1.24),
  ]);
  const down = new THREE.Vector3(0, -1, 0);
  // Many fine locks: a mane is hair, not a row of flaps.
  const locks = 280;
  let s = 5;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < locks; i += 1) {
    const t = i / (locks - 1);
    const guide = crest.getPoint(t);
    const top = field.surface(guide.clone().setY(guide.y + 0.4), down, 0.004);
    const tangent = crest.getTangent(t);
    // Around the neck from the crest down the right side: 0 at the top.
    const centre = top.clone().setY(top.y - 0.13);
    const length = (0.17 - 0.05 * t) * (0.75 + rand() * 0.5);
    const sweep = length / 0.13;
    const points: THREE.Vector3[] = [];
    const across: THREE.Vector3[] = [];
    for (let j = 0; j <= 4; j += 1) {
      const angle = (j / 4) * sweep;
      const direction = new THREE.Vector3(Math.sin(angle), Math.cos(angle), 0);
      const point = field.surface(
        centre.clone().addScaledVector(direction, 0.5),
        direction.clone().negate(),
        0.006 + 0.012 * (j / 4),
      );
      points.push(point.sub(pivot));
      across.push(tangent);
    }
    ribbon(points, across, 0.034, 0.5, out, rand());
  }
  // Forelock: a few locks from the poll over the forehead.
  const poll = field.surface(new THREE.Vector3(0, 2.4, HEAD.poll[2] + 0.04), down, 0.004);
  for (let i = 0; i < 7; i += 1) {
    const sideways = (i - 3) * 0.012;
    const points: THREE.Vector3[] = [];
    const across: THREE.Vector3[] = [];
    for (let j = 0; j <= 3; j += 1) {
      const along = poll
        .clone()
        .addScaledVector(FACE_AXIS, 0.03 + j * 0.035)
        .setX(sideways * (1 + j * 0.3));
      const point = field.surface(
        along.clone().addScaledVector(FACE_FRONT, 0.4),
        FACE_FRONT.clone().negate(),
        0.006,
      );
      points.push(point.sub(pivot));
      across.push(new THREE.Vector3(1, 0, 0));
    }
    ribbon(points, across, 0.03, 0.4, out, rand());
  }
  return toGeometry(out);
};

/**
 * The tail: strands from the dock along the three-bone chain, spreading toward the tips, in
 * the body's frame and skinned to the tail bones.
 */
export const tailGeometry = () => {
  const out = { positions: [] as number[], uvs: [] as number[], indices: [] as number[] };
  const root = new THREE.Vector3(...TAIL_ROOT);
  const joint1 = root.clone().add(new THREE.Vector3(...TAIL_LINKS[0]));
  const joint2 = joint1.clone().add(new THREE.Vector3(...TAIL_LINKS[1]));
  const end = joint2.clone().add(new THREE.Vector3(0, -0.42, -0.03));
  const path = new THREE.CatmullRomCurve3([root, joint1, joint2, end]);
  /** Path parameter of every vertex, for the skin weights. */
  const along: number[] = [];
  let s = 23;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const strands = 110;
  for (let i = 0; i < strands; i += 1) {
    const reach = 0.72 + rand() * 0.28;
    const spreadX = (rand() - 0.5) * 0.26;
    const spreadZ = (rand() - 0.5) * 0.1;
    const startX = (rand() - 0.5) * 0.06;
    // Half the strands face sideways, half fore and aft, so the tail has body from any side.
    const sideways = i % 2 === 0;
    const points: THREE.Vector3[] = [];
    const across: THREE.Vector3[] = [];
    const segments = 9;
    for (let j = 0; j <= segments; j += 1) {
      const t = (j / segments) * reach;
      const point = path.getPoint(t);
      point.x += startX + spreadX * t * t;
      point.z += spreadZ * t;
      points.push(point);
      const tangent = path.getTangent(t);
      across.push(
        sideways
          ? new THREE.Vector3(1, 0, 0)
          : new THREE.Vector3().crossVectors(tangent, new THREE.Vector3(1, 0, 0)).normalize(),
      );
      along.push(t, t);
    }
    ribbon(points, across, 0.08, 0.6, out, rand());
  }
  const geometry = toGeometry(out);
  // Root on the first bone, the middle on the second, the tips on the third.
  const index = new Uint16Array(along.length * 4);
  const weight = new Float32Array(along.length * 4);
  along.forEach((t, v) => {
    const w0 = 1 - smoothstep(t, 0.08, 0.38);
    const w2 = smoothstep(t, 0.45, 0.8);
    const w1 = Math.max(0, 1 - w0 - w2);
    index.set([BONE.tail[0], BONE.tail[1], BONE.tail[2], 0], v * 4);
    weight.set([w0, w1, w2, 0], v * 4);
  });
  geometry.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(index, 4));
  geometry.setAttribute("skinWeight", new THREE.Float32BufferAttribute(weight, 4));
  return geometry;
};

// ---------------------------------------------------------------------------------------------
// Tack shaped to the body.

/**
 * A patch over the barrel: for each z in [z0, z1] and angle around the barrel's axis
 * (0 = on top, + toward the horse's right), the surface point lifted `lift` off the coat.
 */
export const barrelPatch = (
  field: HorseField,
  [z0, z1]: [number, number],
  [a0, a1]: [number, number],
  /** Metres off the coat, or by position (a girth passing over the saddle). */
  lift: number | ((z: number, angle: number) => number),
  uvFor: (z: number, angle: number) => [number, number],
  { rows = 10, columns = 24, axisY = 1.25 } = {},
) => {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= rows; i += 1) {
    const z = z0 + ((z1 - z0) * i) / rows;
    for (let j = 0; j <= columns; j += 1) {
      const angle = a0 + ((a1 - a0) * j) / columns;
      const direction = new THREE.Vector3(Math.sin(angle), Math.cos(angle), 0);
      const point = field.surface(
        new THREE.Vector3(0, axisY, z).addScaledVector(direction, 0.7),
        direction.clone().negate(),
        typeof lift === "number" ? lift : lift(z, angle),
      );
      positions.push(point.x, point.y, point.z);
      uvs.push(...uvFor(z, angle));
      if (i < rows && j < columns) {
        const k = i * (columns + 1) + j;
        indices.push(k, k + columns + 1, k + 1, k + 1, k + columns + 1, k + columns + 2);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};
