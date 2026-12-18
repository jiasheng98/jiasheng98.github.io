import * as THREE from "three";

/**
 * Smooth bodies from signed distance fields, shared by the horse (horseBody.ts) and the jockey
 * (jockeyBody.ts): ellipsoids and tapered capsules blended with a smooth minimum, polygonised
 * with surface nets, shaded with ambient occlusion read off the field, and skinned to a rig by
 * distance to each bone.
 */

export type Vec = [number, number, number];

export type Primitive<R extends string = string> = {
  kind: "ellipsoid" | "cone";
  /** Ellipsoid centre, or the cone's first end. */
  a: Vec;
  /** Cone's second end. */
  b: Vec;
  /** Ellipsoid radii, or [r at a, r at b, -]. */
  r: Vec;
  /** Ellipsoid tilt about x (radians, + tips the top forward). */
  tilt: number;
  /** Blend radius into what came before. */
  k: number;
  region: R;
  /** Limb index, or -1. */
  leg: number;
  /** Carved out of what came before (nostrils) instead of added. */
  subtract: boolean;
  /** Bounding box, for skipping far primitives. */
  min: Vec;
  max: Vec;
};

export const ellipsoid = <R extends string>(
  a: Vec,
  r: Vec,
  region: R,
  { tilt = 0, k = 0.08, leg = -1, subtract = false } = {},
): Primitive<R> => {
  const reach = Math.max(...r);
  return {
    kind: "ellipsoid",
    a,
    b: a,
    r,
    tilt,
    k,
    region,
    leg,
    subtract,
    min: [a[0] - reach, a[1] - reach, a[2] - reach],
    max: [a[0] + reach, a[1] + reach, a[2] + reach],
  };
};

export const cone = <R extends string>(
  a: Vec,
  b: Vec,
  ra: number,
  rb: number,
  region: R,
  { k = 0.05, leg = -1 } = {},
): Primitive<R> => {
  const reach = Math.max(ra, rb);
  return {
    kind: "cone",
    a,
    b,
    r: [ra, rb, 0],
    tilt: 0,
    k,
    region,
    leg,
    subtract: false,
    min: [0, 1, 2].map((i) => Math.min(a[i], b[i]) - reach) as Vec,
    max: [0, 1, 2].map((i) => Math.max(a[i], b[i]) + reach) as Vec,
  };
};

/** Math.hypot is slow in V8; this runs millions of times while a body is built. */
const length3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);

const smin = (a: number, b: number, k: number) => {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
};

const primitiveDistance = (p: Primitive, x: number, y: number, z: number) => {
  if (p.kind === "ellipsoid") {
    let px = x - p.a[0];
    let py = y - p.a[1];
    let pz = z - p.a[2];
    if (p.tilt) {
      const c = Math.cos(p.tilt);
      const s = Math.sin(p.tilt);
      // Into the ellipsoid's frame, whose y axis leans `tilt` from vertical toward +z.
      const ry = py * c + pz * s;
      pz = -py * s + pz * c;
      py = ry;
    }
    const [rx, ry, rz] = p.r;
    const k0 = length3(px / rx, py / ry, pz / rz);
    const k1 = length3(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
    px = k0 * (k0 - 1);
    return k1 > 1e-9 ? px / k1 : -Math.min(rx, ry, rz);
  }
  // Round cone (Inigo Quilez): a capsule whose radius runs from r[0] at a to r[1] at b.
  const [ax, ay, az] = p.a;
  const bax = p.b[0] - ax;
  const bay = p.b[1] - ay;
  const baz = p.b[2] - az;
  const r1 = p.r[0];
  const r2 = p.r[1];
  const l2 = bax * bax + bay * bay + baz * baz;
  const rr = r1 - r2;
  const a2 = l2 - rr * rr;
  const il2 = 1 / l2;
  const pax = x - ax;
  const pay = y - ay;
  const paz = z - az;
  const py = pax * bax + pay * bay + paz * baz;
  const pz = py - l2;
  const qx = pax * l2 - bax * py;
  const qy = pay * l2 - bay * py;
  const qz = paz * l2 - baz * py;
  const x2 = qx * qx + qy * qy + qz * qz;
  const y2 = py * py * l2;
  const z2 = pz * pz * l2;
  const k = Math.sign(rr) * rr * rr * x2;
  if (Math.sign(pz) * a2 * z2 > k) return Math.sqrt(x2 + z2) * il2 - r2;
  if (Math.sign(py) * a2 * y2 < k) return Math.sqrt(x2 + y2) * il2 - r1;
  return (Math.sqrt(x2 * a2 * il2) + py * rr) * il2 - r1;
};

const boxDistance = (p: Primitive, x: number, y: number, z: number) => {
  const dx = Math.max(p.min[0] - x, 0, x - p.max[0]);
  const dy = Math.max(p.min[1] - y, 0, y - p.max[1]);
  const dz = Math.max(p.min[2] - z, 0, z - p.max[2]);
  return length3(dx, dy, dz);
};

export class SdfField<R extends string = string> {
  constructor(readonly primitives: Primitive<R>[]) {}

  distance(x: number, y: number, z: number): number {
    let d = Infinity;
    for (const p of this.primitives) {
      const box = boxDistance(p, x, y, z);
      if (p.subtract) {
        // A carve only reaches as far as its own shape plus the blend.
        if (box > p.k) continue;
        d = -smin(-d, primitiveDistance(p, x, y, z), p.k);
        continue;
      }
      // A primitive further away than the blend radius cannot change the result.
      if (box - p.k > d) continue;
      const di = primitiveDistance(p, x, y, z);
      d = d === Infinity ? di : smin(d, di, p.k);
    }
    return d;
  }

  /** The primitive that owns the surface at a point: the nearest one. */
  owner(x: number, y: number, z: number): Primitive<R> {
    let best = this.primitives[0];
    let bestD = Infinity;
    for (const p of this.primitives) {
      if (p.subtract) continue;
      const d = primitiveDistance(p, x, y, z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** Unit normal from four samples on a tetrahedron (cheaper than central differences). */
  gradient(x: number, y: number, z: number, out = new THREE.Vector3()) {
    const e = 0.0015;
    const a = this.distance(x + e, y - e, z - e);
    const b = this.distance(x - e, y - e, z + e);
    const c = this.distance(x - e, y + e, z - e);
    const d = this.distance(x + e, y + e, z + e);
    return out.set(a - b - c + d, -a - b + c + d, -a + b - c + d).normalize();
  }

  /**
   * Ambient occlusion, 0 (buried in a crease) to 1 (open): how much the field closes in along
   * the normal over `reach` metres, as in a raymarcher.
   */
  occlusion(p: THREE.Vector3, n: THREE.Vector3, reach = 0.12) {
    let shade = 0;
    let weight = 1;
    for (let i = 1; i <= 5; i += 1) {
      const h = (reach * i) / 5;
      const d = this.distance(p.x + n.x * h, p.y + n.y * h, p.z + n.z * h);
      shade += weight * Math.max(0, h - d);
      weight *= 0.6;
    }
    return Math.max(0, 1 - (2.6 * shade) / reach);
  }

  /** Sphere-trace from `from` along `direction` to the surface (plus `offset` outside it). */
  surface(from: THREE.Vector3, direction: THREE.Vector3, offset = 0, maxDistance = 2) {
    const point = from.clone();
    const dir = direction.clone().normalize();
    let travelled = 0;
    for (let i = 0; i < 128 && travelled < maxDistance; i += 1) {
      const d = this.distance(point.x, point.y, point.z) - offset;
      if (Math.abs(d) < 0.0008) return point;
      point.addScaledVector(dir, d * 0.9);
      travelled += Math.abs(d * 0.9);
    }
    return point;
  }
}

// ---------------------------------------------------------------------------------------------
// Surface nets.

export const polygonise = (field: SdfField, bounds: { min: Vec; max: Vec }, cell: number) => {
  const [x0, y0, z0] = bounds.min;
  const nx = Math.ceil((bounds.max[0] - x0) / cell);
  const ny = Math.ceil((bounds.max[1] - y0) / cell);
  const nz = Math.ceil((bounds.max[2] - z0) / cell);
  const sx = nx + 1;
  const sxy = sx * (ny + 1);
  const values = new Float32Array(sxy * (nz + 1));

  // A coarse pass first; only points near the surface are evaluated exactly.
  const COARSE = 3;
  const cx = Math.ceil(nx / COARSE) + 1;
  const cy = Math.ceil(ny / COARSE) + 1;
  const cz = Math.ceil(nz / COARSE) + 1;
  const coarse = new Float32Array(cx * cy * cz);
  for (let k = 0; k < cz; k += 1) {
    for (let j = 0; j < cy; j += 1) {
      for (let i = 0; i < cx; i += 1) {
        coarse[i + cx * (j + cy * k)] = field.distance(
          x0 + i * COARSE * cell,
          y0 + j * COARSE * cell,
          z0 + k * COARSE * cell,
        );
      }
    }
  }
  // Cells the surface crosses have corners within ~1.75 cells of it; the coarse value is off
  // by at most ~2.6 cells, so anything further than 4.5 cells is safely far.
  const band = 4.5 * cell;
  for (let k = 0; k <= nz; k += 1) {
    for (let j = 0; j <= ny; j += 1) {
      for (let i = 0; i <= nx; i += 1) {
        const near =
          coarse[
            Math.round(i / COARSE) + cx * (Math.round(j / COARSE) + cy * Math.round(k / COARSE))
          ];
        values[i + sx * j + sxy * k] =
          Math.abs(near) > band
            ? near
            : field.distance(x0 + i * cell, y0 + j * cell, z0 + k * cell);
      }
    }
  }

  // One vertex per cell the surface passes through, at the mean of its edge crossings.
  const cellVertex = new Int32Array(nx * ny * nz).fill(-1);
  const positions: number[] = [];
  const corners = [
    [0, 0, 0],
    [1, 0, 0],
    [0, 1, 0],
    [1, 1, 0],
    [0, 0, 1],
    [1, 0, 1],
    [0, 1, 1],
    [1, 1, 1],
  ];
  const edges = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  const corner = new Float32Array(8);
  const gradient = new THREE.Vector3();
  for (let k = 0; k < nz; k += 1) {
    for (let j = 0; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        let inside = 0;
        for (let c = 0; c < 8; c += 1) {
          const [di, dj, dk] = corners[c];
          corner[c] = values[i + di + sx * (j + dj) + sxy * (k + dk)];
          if (corner[c] < 0) inside += 1;
        }
        if (inside === 0 || inside === 8) continue;
        let px = 0;
        let py = 0;
        let pz = 0;
        let count = 0;
        for (const [a, b] of edges) {
          const va = corner[a];
          const vb = corner[b];
          if (va < 0 === vb < 0) continue;
          const t = va / (va - vb);
          px += corners[a][0] + (corners[b][0] - corners[a][0]) * t;
          py += corners[a][1] + (corners[b][1] - corners[a][1]) * t;
          pz += corners[a][2] + (corners[b][2] - corners[a][2]) * t;
          count += 1;
        }
        let x = x0 + (i + px / count) * cell;
        let y = y0 + (j + py / count) * cell;
        let z = z0 + (k + pz / count) * cell;
        // Pull the vertex onto the true surface.
        const d = field.distance(x, y, z);
        field.gradient(x, y, z, gradient);
        x -= gradient.x * d;
        y -= gradient.y * d;
        z -= gradient.z * d;
        cellVertex[i + nx * (j + ny * k)] = positions.length / 3;
        positions.push(x, y, z);
      }
    }
  }

  // A quad for every grid edge the surface crosses, joining the four cells around it.
  const indices: number[] = [];
  const cellAt = (i: number, j: number, k: number) => cellVertex[i + nx * (j + ny * k)];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) indices.push(a, b, c, a, c, d);
    else indices.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < nz; k += 1) {
    for (let j = 1; j < ny; j += 1) {
      for (let i = 0; i < nx; i += 1) {
        const va = values[i + sx * j + sxy * k];
        const vb = values[i + 1 + sx * j + sxy * k];
        if (va < 0 === vb < 0) continue;
        quad(
          cellAt(i, j - 1, k - 1),
          cellAt(i, j, k - 1),
          cellAt(i, j, k),
          cellAt(i, j - 1, k),
          va < 0,
        );
      }
    }
  }
  for (let k = 1; k < nz; k += 1) {
    for (let j = 0; j < ny; j += 1) {
      for (let i = 1; i < nx; i += 1) {
        const va = values[i + sx * j + sxy * k];
        const vb = values[i + sx * (j + 1) + sxy * k];
        if (va < 0 === vb < 0) continue;
        quad(
          cellAt(i - 1, j, k - 1),
          cellAt(i - 1, j, k),
          cellAt(i, j, k),
          cellAt(i, j, k - 1),
          va < 0,
        );
      }
    }
  }
  for (let k = 0; k < nz; k += 1) {
    for (let j = 1; j < ny; j += 1) {
      for (let i = 1; i < nx; i += 1) {
        const va = values[i + sx * j + sxy * k];
        const vb = values[i + sx * j + sxy * (k + 1)];
        if (va < 0 === vb < 0) continue;
        quad(
          cellAt(i - 1, j - 1, k),
          cellAt(i, j - 1, k),
          cellAt(i, j, k),
          cellAt(i - 1, j, k),
          va < 0,
        );
      }
    }
  }
  return { positions, indices };
};

// ---------------------------------------------------------------------------------------------
// Skinning: bones as line segments, weights by distance relative to each bone's thickness.

export type BoneShape = { segments: Array<[Vec, Vec]>; radius: number };

const segmentDistance = (p: THREE.Vector3, a: Vec, b: Vec) => {
  const abx = b[0] - a[0];
  const aby = b[1] - a[1];
  const abz = b[2] - a[2];
  const l2 = abx * abx + aby * aby + abz * abz;
  const t =
    l2 > 0
      ? Math.max(
          0,
          Math.min(1, ((p.x - a[0]) * abx + (p.y - a[1]) * aby + (p.z - a[2]) * abz) / l2),
        )
      : 0;
  return Math.hypot(p.x - a[0] - abx * t, p.y - a[1] - aby * t, p.z - a[2] - abz * t);
};

/** Up to four bones per vertex, weighted by (distance / bone radius)^-6. */
export const skinWeights = (points: THREE.Vector3[], shapes: BoneShape[], only?: number[]) => {
  const candidates = only ?? shapes.map((_, i) => i);
  const index = new Uint16Array(points.length * 4);
  const weight = new Float32Array(points.length * 4);
  const scores: Array<[number, number]> = [];
  points.forEach((p, v) => {
    scores.length = 0;
    for (const bone of candidates) {
      const shape = shapes[bone];
      const d = Math.min(...shape.segments.map(([a, b]) => segmentDistance(p, a, b)));
      const q = Math.max(0.05, d / shape.radius);
      scores.push([bone, 1 / q ** 6]);
    }
    scores.sort((a, b) => b[1] - a[1]);
    const top = scores.slice(0, 4);
    const total = top.reduce((sum, [, w]) => sum + w, 0);
    top.forEach(([bone, w], i) => {
      index[v * 4 + i] = bone;
      weight[v * 4 + i] = w / total;
    });
  });
  return { index, weight };
};
