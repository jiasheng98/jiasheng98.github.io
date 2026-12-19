import * as THREE from "three";
import {
  SdfField,
  cone,
  ellipsoid,
  polygonise,
  skinWeights,
  type BoneShape,
  type Primitive,
  type Vec,
} from "./sdfMesh";

/**
 * The jockey as one seamless body, built like the horse (sdfMesh.ts) in the race crouch: seat
 * hovering a hand above the saddle, back flat and a little higher at the shoulders, head up,
 * knees tucked beside the withers, feet in short irons on the horse's sides, hands low on the
 * crest. Silks over a body protector, white breeches, black boots with tan tops, white gloves,
 * a skull cap under its 枠-coloured cover with a short peak.
 *
 * Coordinates are the horse's body frame in its bind pose (horseBody.ts): x across, y up, z
 * forward. The rig's limbs are posed each frame by two-bone IK (jockeyIk below), so the feet
 * stay in the irons and the hands on the reins while the body moves.
 */

export type JockeyRegion =
  "silks" | "neck" | "sleeve" | "breeches" | "boot" | "skin" | "glove" | "cap";

const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const lerp = (a: Vec, b: Vec, t: number): Vec => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t,
];
const v3 = (p: Vec) => new THREE.Vector3(p[0], p[1], p[2]);

// ---------------------------------------------------------------------------------------------
// The pose: joints in the horse's body frame. Side +1 is +x.

/** Seat: the middle of the pelvis, about 12 cm clear of the saddle. */
export const PELVIS: Vec = [0, 1.86, 0.06];
/** Small of the back, where the spine bends. */
export const WAIST: Vec = [0, 1.92, 0.26];
/** Base of the neck (C7), between the shoulders. */
export const NECK_BASE: Vec = [0, 2.0, 0.55];
const HEAD_CENTRE: Vec = [0, 2.1, 0.67];
/** Where the neck meets the skull. */
const NECK_TOP: Vec = [HEAD_CENTRE[0], HEAD_CENTRE[1] - 0.05, HEAD_CENTRE[2] - 0.04];
/** Centre of the goggles' curve, at eye level. */
export const JOCKEY_FACE: Vec = [0, HEAD_CENTRE[1] - 0.005, HEAD_CENTRE[2] - 0.005];

const THIGH = 0.42;
const SHIN = 0.4;
const UPPER_ARM = 0.28;
const FOREARM = 0.27;

const hip = (side: number): Vec => [side * 0.09, 1.85, 0.08];
const shoulder = (side: number): Vec => [side * 0.16, 1.97, 0.5];
/** Ankle in the iron: the iron hangs on the horse's side just behind the shoulder. */
export const ankle = (side: number): Vec => [side * 0.31, 1.3, 0.32];
/** Hands either side of the crest, a fist apart, holding the bridge of the reins. */
export const hand = (side: number): Vec => [side * 0.07, 1.85, 0.9];
const toe = (side: number): Vec => [side * 0.33, 1.27, 0.5];

/** Knees forward and out, past the withers; elbows out and a little down. */
export const kneePole = (side: number) => new THREE.Vector3(side * 0.32, 0.1, 1).normalize();
export const elbowPole = (side: number) => new THREE.Vector3(side * 0.9, -0.5, -0.15).normalize();

/** Middle joint of a two-bone limb from `root` toward `target`, bent toward `pole`. */
const middleJoint = (
  root: THREE.Vector3,
  target: THREE.Vector3,
  upper: number,
  lower: number,
  pole: THREE.Vector3,
  out = new THREE.Vector3(),
) => {
  const toTarget = out.subVectors(target, root);
  const d = THREE.MathUtils.clamp(
    toTarget.length(),
    Math.abs(upper - lower) + 1e-4,
    upper + lower - 1e-4,
  );
  const n = toTarget.normalize();
  const m = pole.clone().addScaledVector(n, -pole.dot(n)).normalize();
  const cos = (upper * upper + d * d - lower * lower) / (2 * upper * d);
  const sin = Math.sqrt(Math.max(0, 1 - cos * cos));
  return m
    .multiplyScalar(upper * sin)
    .addScaledVector(n, upper * cos)
    .add(root);
};

const knee = (side: number): Vec =>
  middleJoint(v3(hip(side)), v3(ankle(side)), THIGH, SHIN, kneePole(side)).toArray() as Vec;
const elbow = (side: number): Vec =>
  middleJoint(
    v3(shoulder(side)),
    v3(hand(side)),
    UPPER_ARM,
    FOREARM,
    elbowPole(side),
  ).toArray() as Vec;

// ---------------------------------------------------------------------------------------------
// Anatomy.

/** The spine's tilt: the back rises toward the shoulders. */
const BACK_TILT = -Math.atan2(NECK_BASE[1] - PELVIS[1], NECK_BASE[2] - PELVIS[2]);

const anatomy = (): Primitive<JockeyRegion>[] => {
  const t = BACK_TILT;
  const items: Primitive<JockeyRegion>[] = [
    // Seat and hips in breeches.
    ellipsoid(add(PELVIS, [0, -0.005, -0.01]), [0.135, 0.085, 0.105], "breeches", { k: 0.06 }),
    // Back and chest: silks over a body protector, a little boxy, widest at the shoulders.
    ellipsoid(lerp(PELVIS, NECK_BASE, 0.33), [0.145, 0.105, 0.16], "silks", { tilt: t, k: 0.08 }),
    ellipsoid(lerp(PELVIS, NECK_BASE, 0.68), [0.18, 0.12, 0.16], "silks", { tilt: t, k: 0.08 }),
    // Shoulder blades and deltoids.
    ellipsoid(add(shoulder(-1), [0, 0.005, -0.02]), [0.07, 0.065, 0.08], "silks", { k: 0.05 }),
    ellipsoid(add(shoulder(1), [0, 0.005, -0.02]), [0.07, 0.065, 0.08], "silks", { k: 0.05 }),
    // Neck, the collar of the silks round its base.
    cone(NECK_BASE, NECK_TOP, 0.055, 0.045, "neck", { k: 0.04 }),
    ellipsoid(add(NECK_BASE, [0, 0.0, 0.01]), [0.075, 0.05, 0.05], "silks", { tilt: t, k: 0.03 }),
    // Head: skull, jaw and a nose, the face looking up the course.
    ellipsoid(HEAD_CENTRE, [0.075, 0.095, 0.095], "skin", { tilt: -0.3, k: 0.04 }),
    ellipsoid(add(HEAD_CENTRE, [0, -0.06, 0.04]), [0.06, 0.04, 0.06], "skin", { k: 0.04 }),
    ellipsoid(add(HEAD_CENTRE, [0, -0.015, 0.098]), [0.014, 0.022, 0.02], "skin", { k: 0.02 }),
    // Skull cap: the cover's crown over the head down to the brow, and its peak.
    ellipsoid(add(HEAD_CENTRE, [0, 0.04, -0.005]), [0.1, 0.085, 0.112], "cap", {
      tilt: -0.3,
      k: 0.008,
    }),
    ellipsoid(add(HEAD_CENTRE, [0, 0.045, 0.1]), [0.075, 0.012, 0.045], "cap", {
      tilt: -0.15,
      k: 0.015,
    }),
  ];
  for (const side of [-1, 1]) {
    const h = hip(side);
    const k = knee(side);
    const a = ankle(side);
    const s = shoulder(side);
    const e = elbow(side);
    const w = hand(side);
    // Wrist a hand's length short of the fist.
    const wrist = lerp(e, w, 1 - 0.07 / FOREARM);
    items.push(
      // Thigh: thick in the breeches, narrowing to the knee.
      cone(h, k, 0.08, 0.056, "breeches", { k: 0.05 }),
      ellipsoid(k, [0.055, 0.055, 0.055], "breeches", { k: 0.03 }),
      // Boot from just under the knee to the ankle, the foot forward in the iron.
      cone(lerp(k, a, 0.12), a, 0.054, 0.04, "boot", { k: 0.03 }),
      cone(a, toe(side), 0.042, 0.032, "boot", { k: 0.03 }),
      ellipsoid(add(a, [0, -0.02, -0.03]), [0.035, 0.04, 0.04], "boot", { k: 0.03 }),
      // Sleeves, loose over the arm, and the gloved fists.
      cone(s, e, 0.056, 0.046, "sleeve", { k: 0.04 }),
      cone(e, wrist, 0.046, 0.036, "sleeve", { k: 0.03 }),
      ellipsoid(w, [0.03, 0.028, 0.042], "glove", { k: 0.025 }),
      cone(wrist, w, 0.028, 0.03, "glove", { k: 0.02 }),
    );
  }
  return items;
};

// ---------------------------------------------------------------------------------------------
// The rig.

const ARM_L = [3, 4, 5] as const;
const ARM_R = [6, 7, 8] as const;
const LEG_L = [9, 10, 11] as const;
const LEG_R = [12, 13, 14] as const;

/** Bone order shared with HorseFigure. */
export const JOCKEY_BONE = {
  pelvis: 0,
  chest: 1,
  head: 2,
  /** upper arm, forearm, hand per side (-x, +x). */
  arm: (side: number): readonly [number, number, number] => (side < 0 ? ARM_L : ARM_R),
  /** thigh, shin, foot per side (-x, +x). */
  leg: (side: number): readonly [number, number, number] => (side < 0 ? LEG_L : LEG_R),
  count: 15,
} as const;

/** Each bone's bind position in the body frame (its joint), in JOCKEY_BONE order. */
export const jockeyJoints = (): Vec[] => [
  PELVIS,
  WAIST,
  NECK_BASE,
  shoulder(-1),
  elbow(-1),
  hand(-1),
  shoulder(1),
  elbow(1),
  hand(1),
  hip(-1),
  knee(-1),
  ankle(-1),
  hip(1),
  knee(1),
  ankle(1),
];

/** Parent of each bone, -1 for the root (which hangs off the horse's body bone). */
export const JOCKEY_PARENTS = [-1, 0, 1, 1, 3, 4, 1, 6, 7, 0, 9, 10, 0, 12, 13];

const boneShapes = (): BoneShape[] => {
  const joints = jockeyJoints();
  const head = add(HEAD_CENTRE, [0, 0.06, 0.02]);
  const shapes: BoneShape[] = [
    { segments: [[hip(-1), hip(1)]], radius: 0.13 },
    { segments: [[WAIST, NECK_BASE]], radius: 0.17 },
    { segments: [[NECK_BASE, head]], radius: 0.1 },
  ];
  for (const side of [-1, 1]) {
    const [s, e, w] = JOCKEY_BONE.arm(side).map((i) => joints[i]);
    shapes[JOCKEY_BONE.arm(side)[0]] = { segments: [[s, e]], radius: 0.06 };
    shapes[JOCKEY_BONE.arm(side)[1]] = { segments: [[e, lerp(e, w, 0.8)]], radius: 0.05 };
    shapes[JOCKEY_BONE.arm(side)[2]] = { segments: [[lerp(e, w, 0.85), w]], radius: 0.04 };
    const [h, k, a] = JOCKEY_BONE.leg(side).map((i) => joints[i]);
    shapes[JOCKEY_BONE.leg(side)[0]] = { segments: [[h, k]], radius: 0.08 };
    shapes[JOCKEY_BONE.leg(side)[1]] = { segments: [[k, a]], radius: 0.055 };
    shapes[JOCKEY_BONE.leg(side)[2]] = { segments: [[a, toe(side)]], radius: 0.045 };
  }
  return shapes;
};

// ---------------------------------------------------------------------------------------------
// Texture atlas: one canvas per jockey (painted in jockeyKit.ts), in panels. Each panel is
// mapped along a limb or the spine, so the borders between silks, skin, gloves, breeches and
// boots are painted across it as straight bands instead of following the mesh's triangles.

export const ATLAS = { width: 512, height: 256 };
type Rect = { x: number; y: number; w: number; h: number };
type Panel = "jacket" | "sleeve" | "leg" | "cap" | "skin";
export const PANELS: Record<Panel, Rect> = {
  /** Back and chest, planar from behind: seat at the bottom, neck at the top. */
  jacket: { x: 0, y: 0, w: 256, h: 256 },
  /** Down the arm: shoulder at the top, glove at the bottom. */
  sleeve: { x: 256, y: 0, w: 128, h: 256 },
  /** Down the leg: hip at the top, boot at the bottom. */
  leg: { x: 384, y: 0, w: 64, h: 256 },
  cap: { x: 448, y: 0, w: 64, h: 128 },
  skin: { x: 448, y: 128, w: 64, h: 128 },
};

/** Spine fraction (pelvis 0, base of the neck 1) the jacket panel spans, and its bands. */
const JACKET_SPAN: [number, number] = [-0.3, 1.3];
const HEM = 0.2;
const COLLAR = 1.0;
/** Arm length fraction (shoulder 0, elbow 1, fist 2) the sleeve panel spans. */
const SLEEVE_SPAN: [number, number] = [0, 2.2];
const CUFF = 2 - 0.07 / FOREARM;
/** Leg fraction (hip 0, knee 1, ankle 2), boot top and boot. */
const LEG_SPAN: [number, number] = [0, 2.3];
const BOOT_TOP = 1.1;
const BOOT = BOOT_TOP + 0.07 / SHIN;

/** v for a fraction along a panel's span (top of the panel at the span's start). */
const spanV = ([from, to]: [number, number], t: number, flip = false) => {
  const f = THREE.MathUtils.clamp((t - from) / (to - from), 0, 1);
  return 0.02 + 0.96 * (flip ? f : 1 - f);
};
/** Canvas row (from the top) of a v. */
const row = (v: number) => Math.round(ATLAS.height * (1 - v));

/** Painted bands as canvas rows, for jockeyKit.ts. */
export const BANDS = {
  /** Jacket: silks from `collar` to `hem`, breeches below. */
  collar: row(spanV(JACKET_SPAN, COLLAR, true)),
  hem: row(spanV(JACKET_SPAN, HEM, true)),
  /** Sleeve: silks above `cuff`, glove below. */
  cuff: row(spanV(SLEEVE_SPAN, CUFF)),
  /** Leg: breeches above `bootTop`, tan to `boot`, black below. */
  bootTop: row(spanV(LEG_SPAN, BOOT_TOP)),
  boot: row(spanV(LEG_SPAN, BOOT)),
};

/** Roughness by part: satin silks, glossy boots and cap. */
export const ROUGHNESS = {
  silks: 0.4,
  breeches: 0.72,
  boot: 0.28,
  bootTop: 0.5,
  skin: 0.6,
  glove: 0.65,
  cap: 0.3,
};

const BOUNDS = { min: [-0.45, 1.1, -0.15] as Vec, max: [0.45, 2.3, 1.02] as Vec };
const CELL = 0.013;
/**
 * How coarse the mesh is built, as a multiple of CELL: 1 is the product's full detail. Set once,
 * before the first figure is made (the body is built once and shared).
 */
let coarseness = 1;
export const setJockeyCoarseness = (value: number) => {
  coarseness = Math.max(1, value);
};

export type JockeyBody = {
  attributes: {
    position: THREE.BufferAttribute;
    normal: THREE.BufferAttribute;
    uv: THREE.BufferAttribute;
    /** Ambient occlusion as a grey vertex colour. */
    color: THREE.BufferAttribute;
    skinIndex: THREE.BufferAttribute;
    skinWeight: THREE.BufferAttribute;
  };
  index: THREE.BufferAttribute;
};

let cached: JockeyBody | null = null;

const PANEL_OF: Record<JockeyRegion, Panel> = {
  silks: "jacket",
  neck: "skin",
  sleeve: "sleeve",
  glove: "sleeve",
  breeches: "leg",
  boot: "leg",
  skin: "skin",
  cap: "cap",
};
const PANEL_LIST = Object.keys(PANELS) as Panel[];

/** Builds the body once and shares it between every jockey. */
export const jockeyBody = (): JockeyBody => {
  if (cached) return cached;
  const field = new SdfField(anatomy());
  const { positions, indices } = polygonise(field, BOUNDS, CELL * coarseness);
  const pelvis = v3(PELVIS);
  const spine = v3(NECK_BASE).sub(pelvis);
  const spineLength = spine.length();
  spine.normalize();
  const offset = new THREE.Vector3();
  const across = new THREE.Vector3();
  const up = new THREE.Vector3();
  const axis = new THREE.Vector3();

  // The seat is in breeches but shares the jacket's panel, so the hem runs straight across.
  const seat = field.primitives[0];
  const neckBase = v3(NECK_BASE);
  const neckAxis = v3(NECK_TOP).sub(neckBase).normalize();
  const panelAt = (point: THREE.Vector3): Panel => {
    const owner = field.owner(point.x, point.y, point.z);
    if (owner === seat) return "jacket";
    // The collar: a plane across the neck, not wherever the neck's shape meets the jacket's.
    if ((owner.region === "neck" || owner.region === "silks") && point.distanceTo(neckBase) < 0.2)
      return offset.subVectors(point, neckBase).dot(neckAxis) > 0.025 ? "skin" : "jacket";
    return PANEL_OF[owner.region];
  };

  /** Fraction along a two-bone limb (root 0, middle joint 1, end 2). */
  const alongLimb = (point: THREE.Vector3, root: Vec, middle: Vec, end: Vec) => {
    const a = v3(root);
    const b = v3(middle);
    axis.subVectors(b, a);
    const first = offset.subVectors(point, a).dot(axis) / axis.lengthSq();
    if (first <= 1) return { along: Math.max(0, first), from: a, axis: axis.normalize() };
    axis.subVectors(v3(end), b);
    const second = offset.subVectors(point, b).dot(axis) / axis.lengthSq();
    return { along: 1 + second, from: b, axis: axis.normalize() };
  };

  const uvAt = (point: THREE.Vector3, panel: Panel): [number, number] => {
    const rect = PANELS[panel];
    const u = (x: number) => (rect.x + THREE.MathUtils.clamp(x, 0, 1) * rect.w) / ATLAS.width;
    if (panel === "jacket") {
      // Planar from behind: across the shoulders, collar toward the top.
      // Silks stop at the collar; the neck above it is skin (its own panel).
      const t = Math.min(COLLAR - 0.02, offset.subVectors(point, pelvis).dot(spine) / spineLength);
      return [u(0.5 + point.x / 0.44), spanV(JACKET_SPAN, t, true)];
    }
    const side = point.x < 0 ? -1 : 1;
    if (panel === "sleeve") {
      // Round the arm, mirrored either side of the top of the arm, so there is no seam.
      const { along, from } = alongLimb(point, shoulder(side), elbow(side), hand(side));
      offset.subVectors(point, from);
      const around = offset.clone().addScaledVector(axis, -offset.dot(axis));
      across.set(0, 1, 0).addScaledVector(axis, -axis.y).normalize();
      up.crossVectors(axis, across);
      const angle = Math.abs(Math.atan2(around.dot(up), around.dot(across))) / Math.PI;
      return [u(0.02 + 0.96 * angle), spanV(SLEEVE_SPAN, along)];
    }
    if (panel === "leg") {
      const { along } = alongLimb(point, hip(side), knee(side), ankle(side));
      return [u(0.5), spanV(LEG_SPAN, along)];
    }
    return [u(0.5), 1 - (rect.y + rect.h / 2) / ATLAS.height];
  };

  // Every triangle takes the panel at its centre, so a texture never stretches across two
  // panels; vertices on a border are split, one copy per panel.
  const sourceCount = positions.length / 3;
  const points: THREE.Vector3[] = [];
  const sourceNormals: THREE.Vector3[] = [];
  const shades: number[] = [];
  for (let v = 0; v < sourceCount; v += 1) {
    const point = new THREE.Vector3(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    const normal = field.gradient(point.x, point.y, point.z);
    points.push(point);
    sourceNormals.push(normal);
    shades.push(0.35 + 0.65 * field.occlusion(point, normal, 0.08));
  }
  const copies = new Map<number, number>();
  const source: number[] = [];
  const uvs: number[] = [];
  const index: number[] = [];
  const centre = new THREE.Vector3();
  for (let t = 0; t < indices.length; t += 3) {
    const corners = [indices[t], indices[t + 1], indices[t + 2]];
    centre
      .copy(points[corners[0]])
      .add(points[corners[1]])
      .add(points[corners[2]])
      .multiplyScalar(1 / 3);
    const panel = panelAt(centre);
    for (const corner of corners) {
      const key = corner * PANEL_LIST.length + PANEL_LIST.indexOf(panel);
      let vertex = copies.get(key);
      if (vertex === undefined) {
        vertex = source.length;
        copies.set(key, vertex);
        source.push(corner);
        uvs.push(...uvAt(points[corner], panel));
      }
      index.push(vertex);
    }
  }
  const outPositions = new Float32Array(source.length * 3);
  const outNormals = new Float32Array(source.length * 3);
  const colors = new Float32Array(source.length * 3);
  source.forEach((v, i) => {
    points[v].toArray(outPositions, i * 3);
    sourceNormals[v].toArray(outNormals, i * 3);
    colors.set([shades[v], shades[v], shades[v]], i * 3);
  });
  const weights = skinWeights(
    source.map((v) => points[v]),
    boneShapes(),
  );
  cached = {
    attributes: {
      position: new THREE.BufferAttribute(outPositions, 3),
      normal: new THREE.BufferAttribute(outNormals, 3),
      uv: new THREE.Float32BufferAttribute(uvs, 2),
      color: new THREE.BufferAttribute(colors, 3),
      skinIndex: new THREE.Uint16BufferAttribute(weights.index, 4),
      skinWeight: new THREE.Float32BufferAttribute(weights.weight, 4),
    },
    index: new THREE.Uint32BufferAttribute(index, 1),
  };
  return cached;
};

// ---------------------------------------------------------------------------------------------
// Posing.

const scratch = {
  target: new THREE.Vector3(),
  mid: new THREE.Vector3(),
  dir: new THREE.Vector3(),
  rest: new THREE.Vector3(),
  inverse: new THREE.Quaternion(),
};

/**
 * Two-bone IK: turns `upper` and `lower` (bind rotations identity) so `end` reaches `target`,
 * bending toward `pole`. Target and pole are in the space of `upper`'s parent.
 */
export const jockeyIk = (
  upper: THREE.Bone,
  lower: THREE.Bone,
  end: THREE.Bone,
  target: THREE.Vector3,
  pole: THREE.Vector3,
) => {
  const a = lower.position.length();
  const b = end.position.length();
  const root = upper.position;
  const mid = middleJoint(root, target, a, b, pole, scratch.mid);
  upper.quaternion.setFromUnitVectors(
    scratch.rest.copy(lower.position).normalize(),
    scratch.dir.subVectors(mid, root).normalize(),
  );
  // The end's direction from the middle joint, into the upper bone's frame. When the target
  // is out of reach the limb points straight at it.
  scratch.target.subVectors(target, mid).normalize();
  scratch.inverse.copy(upper.quaternion).invert();
  scratch.target.applyQuaternion(scratch.inverse);
  lower.quaternion.setFromUnitVectors(scratch.rest.copy(end.position).normalize(), scratch.target);
};
