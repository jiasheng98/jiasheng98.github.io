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
 * The horse's body as one seamless surface. The anatomy is a signed distance field: ~50
 * ellipsoids and tapered capsules (barrel, shoulders, quarters, thighs, neck, head, and each leg
 * from forearm or gaskin down to the hoof) blended with a smooth minimum, so muscles flow into
 * each other. It is polygonised once with surface nets, projected onto the field and lit with
 * the field's own normals, then skinned to the gallop rig by distance to each bone.
 *
 * Coordinates are the rig's bind pose: x to the horse's left/right, y up, z forward, legs
 * hanging straight down from their joints.
 */

/** Where a vertex sits, for painting the coat: points, socks, hooves, muzzle, face. */
export type Region =
  | "body"
  | "neck"
  | "head"
  | "muzzle"
  | "dock"
  | "upper"
  | "knee"
  | "cannon"
  | "fetlock"
  | "pastern"
  | "hoof";

// ---------------------------------------------------------------------------------------------
// The rig: joint positions shared with HorseFigure.

export const NECK_PIVOT: Vec = [0, 1.42, 0.62];
export const TAIL_ROOT: Vec = [0, 1.44, -0.88];
/** Tail chain: each bone's offset from its parent. */
export const TAIL_LINKS: Vec[] = [
  [0, -0.18, -0.3],
  [0, -0.3, -0.16],
];
export type LegRig = {
  x: number;
  fore: boolean;
  /** Top joint (elbow for the fore, stifle for the hind). */
  top: Vec;
  upperLength: number;
  cannonLength: number;
};
const FORE_TOP = 1.2;
const HIND_TOP = 1.28;
export const LEGS: LegRig[] = [
  { x: -0.17, fore: false, top: [-0.17, HIND_TOP, -0.6], upperLength: 0.56, cannonLength: 0.42 },
  { x: 0.17, fore: false, top: [0.17, HIND_TOP, -0.6], upperLength: 0.56, cannonLength: 0.42 },
  { x: -0.16, fore: true, top: [-0.16, FORE_TOP, 0.56], upperLength: 0.5, cannonLength: 0.36 },
  { x: 0.16, fore: true, top: [0.16, FORE_TOP, 0.56], upperLength: 0.5, cannonLength: 0.36 },
];
/** Hoof centre from the fetlock joint (lower bone), for ground contact. */
export const HOOF_OFFSET: Vec = [0, -0.15, 0.05];

/**
 * The head hangs from the poll about 50° below horizontal, ~0.58 m to the end of the muzzle.
 * `axis` runs poll → muzzle; `front` is the face's outward direction (forehead, nose).
 */
export const HEAD = {
  poll: [0, 1.97, 1.3] as Vec,
  axis: [0, -0.766, 0.643] as Vec,
  front: [0, 0.643, 0.766] as Vec,
  /** Ellipsoid tilt that lines a primitive's y up with `front` and z with `axis`. */
  tilt: 0.873,
};

/** A point `along` the head from the poll, `out` toward the face's front, `x` to the side. */
export const headPoint = (along: number, out: number, x = 0): Vec => [
  x,
  HEAD.poll[1] + HEAD.axis[1] * along + HEAD.front[1] * out,
  HEAD.poll[2] + HEAD.axis[2] * along + HEAD.front[2] * out,
];

// ---------------------------------------------------------------------------------------------
// Anatomy.

const legPrimitives = (rig: LegRig, leg: number): Primitive<Region>[] => {
  const [x, top, z] = rig.top;
  const joint = top - rig.upperLength;
  const fetlock = joint - rig.cannonLength;
  const hoof = fetlock + HOOF_OFFSET[1];
  const toe = z + HOOF_OFFSET[2];
  const k = 0.035;
  const items: Primitive<Region>[] = rig.fore
    ? [
        // Forearm: thick and muscled under the chest, tapering to the knee.
        cone([x * 0.92, top + 0.06, z - 0.02], [x, joint + 0.06, z], 0.095, 0.05, "upper", {
          k: 0.09,
          leg,
        }),
        ellipsoid([x, joint, z + 0.005], [0.052, 0.06, 0.058], "knee", { k, leg }),
      ]
    : [
        // Gaskin: the second thigh, deep front to back, down to the hock.
        cone([x * 0.95, top - 0.02, z - 0.03], [x, joint + 0.08, z - 0.03], 0.11, 0.055, "upper", {
          k: 0.09,
          leg,
        }),
        ellipsoid([x, joint, z - 0.01], [0.046, 0.07, 0.07], "knee", { k, leg }),
        // Point of hock.
        ellipsoid([x, joint + 0.04, z - 0.075], [0.03, 0.045, 0.035], "knee", { k: 0.03, leg }),
      ];
  items.push(
    // Cannon bone in front, tendons behind: flat-sided, deeper than wide.
    cone([x, joint, z + 0.008], [x, fetlock, z + 0.01], 0.038, 0.034, "cannon", { k, leg }),
    cone([x, joint - 0.04, z - 0.03], [x, fetlock + 0.02, z - 0.032], 0.024, 0.026, "cannon", {
      k: 0.03,
      leg,
    }),
    ellipsoid([x, fetlock, z - 0.004], [0.046, 0.05, 0.058], "fetlock", { k: 0.03, leg }),
    cone([x, fetlock - 0.01, z + 0.002], [x, hoof + 0.04, toe - 0.01], 0.036, 0.037, "pastern", {
      k: 0.025,
      leg,
    }),
    // Hoof: a short, flared cone whose sole sits 4 cm below the hoof centre.
    cone([x, hoof + 0.05, toe - 0.006], [x, hoof + 0.01, toe + 0.008], 0.04, 0.05, "hoof", {
      k: 0.012,
      leg,
    }),
  );
  return items;
};

const anatomy = (): Primitive<Region>[] => {
  const [, py, pz] = NECK_PIVOT;
  const body: Primitive<Region>[] = [
    // Barrel, ribcage deepest behind the elbow; the belly tucks up toward the flank.
    // Tilted so the underline rises from the girth to the flank: a fit horse is tucked up.
    ellipsoid([0, 1.27, -0.02], [0.27, 0.29, 0.6], "body", { tilt: 0.1, k: 0.1 }),
    ellipsoid([0, 1.2, 0.18], [0.27, 0.33, 0.38], "body", { k: 0.12 }),
    // Chest and breast between the forelegs.
    ellipsoid([0, 1.22, 0.5], [0.22, 0.27, 0.3], "body", { k: 0.12 }),
    ellipsoid([0, 1.14, 0.66], [0.15, 0.17, 0.12], "body", { k: 0.1 }),
    // Shoulders: long and sloping (top tipped back).
    ellipsoid([-0.15, 1.36, 0.47], [0.11, 0.27, 0.15], "body", { tilt: -0.5, k: 0.1 }),
    ellipsoid([0.15, 1.36, 0.47], [0.11, 0.27, 0.15], "body", { tilt: -0.5, k: 0.1 }),
    // Withers and back.
    ellipsoid([0, 1.56, 0.36], [0.1, 0.1, 0.24], "body", { k: 0.1 }),
    ellipsoid([0, 1.47, -0.1], [0.2, 0.1, 0.42], "body", { k: 0.12 }),
    // Hindquarters: the croup, and the big muscles over each hip, down the thigh to the stifle.
    ellipsoid([0, 1.36, -0.58], [0.27, 0.27, 0.34], "body", { k: 0.12 }),
    ellipsoid([0, 1.49, -0.56], [0.19, 0.12, 0.3], "body", { k: 0.1 }),
    ellipsoid([-0.15, 1.18, -0.66], [0.13, 0.28, 0.2], "body", { tilt: -0.25, k: 0.1 }),
    ellipsoid([0.15, 1.18, -0.66], [0.13, 0.28, 0.2], "body", { tilt: -0.25, k: 0.1 }),
    ellipsoid([0, 1.32, -0.84], [0.2, 0.22, 0.12], "body", { k: 0.1 }),
    // Dock of the tail.
    cone([0, 1.45, -0.86], [0, 1.33, -1.02], 0.05, 0.035, "dock", { k: 0.05 }),
  ];
  // Neck: deep at the base, narrow side to side, arched along the crest. Sections along the
  // path (y, z from the pivot), each an ellipsoid tilted with the neck.
  const neckPath: Array<[number, number, number, number]> = [
    // y, z, half width, half depth
    [-0.02, -0.04, 0.2, 0.26],
    [0.1, 0.16, 0.15, 0.2],
    [0.24, 0.38, 0.115, 0.16],
    // Toward the head the throat lifts clear of the jowls, so the jaw's round edge shows.
    [0.371, 0.574, 0.09, 0.108],
    [0.45, 0.715, 0.07, 0.085],
  ];
  const neck = neckPath.map(([y, z, width, depth], i) => {
    const next = neckPath[Math.min(neckPath.length - 1, i + 1)];
    const prev = neckPath[Math.max(0, i - 1)];
    const tilt = Math.atan2(next[2] - prev[2], next[1] - prev[1]);
    // The section's y axis runs along the neck; depth is crest to throat.
    return ellipsoid([0, py + y, pz + z], [width, 0.16, depth], "neck", {
      tilt,
      k: i < 3 ? 0.1 : 0.07,
    });
  });
  // Crest along the top of the neck.
  neck.push(
    cone([0, py + 0.2, pz + 0.04], [0, py + 0.52, pz + 0.66], 0.08, 0.05, "neck", { k: 0.1 }),
  );
  // Head, in its own frame (see HEAD: radii are [side, front to back, along]). Built like the
  // skull: a broad, flat forehead with the eyes on its corners; big round jowls behind and
  // below the eyes with a hollow between them; a long straight face, deep at the cheek teeth
  // and tapering to a soft muzzle; the nostrils on its front corners; upper lip, lower lip and
  // a small chin.
  const t = HEAD.tilt;
  const h = headPoint;
  const part = (
    along: number,
    out: number,
    x: number,
    r: Vec,
    region: Region,
    k: number,
    subtract = false,
  ) => ellipsoid(h(along, out, x), r, region, { tilt: t, k, subtract });
  const head: Primitive<Region>[] = [
    // Cranium and poll.
    part(0.06, -0.03, 0, [0.075, 0.075, 0.09], "head", 0.06),
    // Forehead: wide and flat between the eyes.
    part(0.17, 0.0, 0, [0.095, 0.04, 0.11], "head", 0.05),
    // Jowls: a round, flat disc of cheek either side, the hollow of the jaw between.
    part(0.21, -0.14, -0.056, [0.042, 0.125, 0.125], "head", 0.05),
    part(0.21, -0.14, 0.056, [0.042, 0.125, 0.125], "head", 0.05),
    // The face: straight along the nasal bone, deepest over the cheek teeth.
    part(0.33, -0.06, 0, [0.066, 0.1, 0.16], "head", 0.06),
    part(0.43, -0.045, 0, [0.058, 0.08, 0.1], "head", 0.05),
    // Facial crest: the ridge running down from under each eye.
    part(0.27, -0.055, -0.066, [0.014, 0.018, 0.08], "head", 0.03),
    part(0.27, -0.055, 0.066, [0.014, 0.018, 0.08], "head", 0.03),
    // Muzzle: the upper lip a little wider than the bridge of the nose, then the lower lip and
    // the chin under it.
    part(0.525, -0.035, 0, [0.06, 0.062, 0.06], "muzzle", 0.05),
    part(0.515, -0.105, 0, [0.045, 0.03, 0.05], "muzzle", 0.03),
    part(0.48, -0.125, 0, [0.034, 0.03, 0.045], "muzzle", 0.03),
    // The nostrils flare on the front corners of the muzzle; the openings face forward and
    // out. Carved after them, the line of the mouth between the lips.
    part(0.52, 0.0, -0.04, [0.026, 0.028, 0.04], "muzzle", 0.025),
    part(0.52, 0.0, 0.04, [0.026, 0.028, 0.04], "muzzle", 0.025),
    part(0.535, 0.006, -0.054, [0.012, 0.02, 0.03], "muzzle", 0.012, true),
    part(0.535, 0.006, 0.054, [0.012, 0.02, 0.03], "muzzle", 0.012, true),
    part(0.5, -0.085, 0, [0.062, 0.011, 0.07], "muzzle", 0.016, true),
  ];
  return [...body, ...neck, ...head, ...LEGS.flatMap((rig, leg) => legPrimitives(rig, leg))];
};

export type HorseField = SdfField<Region>;

const CELL = 0.017;
/**
 * How coarse the mesh is built, as a multiple of CELL: 1 is the product's full detail. Set once,
 * before the first figure is made (the body is built once and shared).
 */
let coarseness = 1;
export const setHorseCoarseness = (value: number) => {
  coarseness = Math.max(1, value);
};
const BOUNDS = { min: [-0.36, 0.06, -1.1] as Vec, max: [0.36, 2.12, 1.98] as Vec };

// ---------------------------------------------------------------------------------------------
// Skinning: bones as line segments, weights by distance relative to each bone's thickness.

/** Bone order shared with HorseFigure. */
export const BONE = {
  body: 0,
  neck: 1,
  tail: [2, 3, 4],
  /** upper, middle, lower per leg (LH, RH, LF, RF). */
  leg: (leg: number) => [5 + leg * 3, 6 + leg * 3, 7 + leg * 3],
  count: 17,
} as const;

const boneShapes = (): BoneShape[] => {
  const [, py, pz] = NECK_PIVOT;
  const [, ty, tz] = TAIL_ROOT;
  const shapes: BoneShape[] = [
    {
      segments: [
        [
          [0, 1.28, -0.78],
          [0, 1.3, 0.6],
        ],
      ],
      radius: 0.32,
    },
    {
      segments: [
        [[0, py + 0.06, pz + 0.08], HEAD.poll],
        [HEAD.poll, headPoint(0.55, 0)],
      ],
      radius: 0.12,
    },
    {
      segments: [
        [
          [0, ty, tz],
          [0, ty - 0.12, tz - 0.16],
        ],
      ],
      radius: 0.05,
    },
    // The tail's lower bones carry only hair.
    {
      segments: [
        [
          [0, 9, 9],
          [0, 9, 9],
        ],
      ],
      radius: 0.01,
    },
    {
      segments: [
        [
          [0, 9, 9],
          [0, 9, 9],
        ],
      ],
      radius: 0.01,
    },
  ];
  for (const rig of LEGS) {
    const [x, top, z] = rig.top;
    const joint = top - rig.upperLength;
    const fetlock = joint - rig.cannonLength;
    shapes.push(
      {
        segments: [
          [
            [x, top, z],
            [x, joint, z],
          ],
        ],
        radius: rig.fore ? 0.08 : 0.1,
      },
      {
        segments: [
          [
            [x, joint, z],
            [x, fetlock, z],
          ],
        ],
        radius: 0.045,
      },
      {
        segments: [
          [
            [x, fetlock, z],
            [x, fetlock + HOOF_OFFSET[1], z + HOOF_OFFSET[2]],
          ],
        ],
        radius: 0.045,
      },
    );
  }
  return shapes;
};

// ---------------------------------------------------------------------------------------------
// The shared body.

export type HorseBody = {
  field: HorseField;
  /** Positions, normals, skin indices and weights, shared by every horse. */
  attributes: {
    position: THREE.BufferAttribute;
    normal: THREE.BufferAttribute;
    skinIndex: THREE.BufferAttribute;
    skinWeight: THREE.BufferAttribute;
  };
  index: THREE.BufferAttribute;
  /** Per vertex: the owning region and leg, for painting. */
  regions: Region[];
  legs: Int8Array;
  points: THREE.Vector3[];
  normals: THREE.Vector3[];
  /** Per vertex: ambient occlusion from the field, 0 (crease) to 1 (open). */
  occlusion: Float32Array;
};

let cached: HorseBody | null = null;

/** Builds the body once (~0.5 s) and shares it between every horse and replay. */
export const horseBody = (): HorseBody => {
  if (cached) return cached;
  const field = new SdfField(anatomy());
  const { positions, indices } = polygonise(field, BOUNDS, CELL * coarseness);
  const points: THREE.Vector3[] = [];
  const normals: THREE.Vector3[] = [];
  const regions: Region[] = [];
  const legs = new Int8Array(positions.length / 3);
  const normalArray = new Float32Array(positions.length);
  const occlusion = new Float32Array(positions.length / 3);
  for (let v = 0; v < positions.length / 3; v += 1) {
    const point = new THREE.Vector3(positions[v * 3], positions[v * 3 + 1], positions[v * 3 + 2]);
    const normal = field.gradient(point.x, point.y, point.z);
    const owner = field.owner(point.x, point.y, point.z);
    points.push(point);
    normals.push(normal);
    regions.push(owner.region);
    legs[v] = owner.leg;
    occlusion[v] = field.occlusion(point, normal);
    normal.toArray(normalArray, v * 3);
  }
  const { index, weight } = skinWeights(points, boneShapes());
  cached = {
    field,
    attributes: {
      position: new THREE.Float32BufferAttribute(positions, 3),
      normal: new THREE.BufferAttribute(normalArray, 3),
      skinIndex: new THREE.Uint16BufferAttribute(index, 4),
      skinWeight: new THREE.Float32BufferAttribute(weight, 4),
    },
    index: new THREE.Uint32BufferAttribute(indices, 1),
    regions,
    legs,
    points,
    normals,
    occlusion,
  };
  return cached;
};
