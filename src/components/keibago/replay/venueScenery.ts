import * as THREE from "three";
import { mergeStaticMeshes } from "./mergeStatic";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type {
  ScenePoint,
  SceneryArea,
  SceneryBuilding,
  SceneryLine,
  VenueScenery,
} from "./lib/courses/venueScenery";
import { variegate } from "./groundShading";
import type { CourseTrack } from "./track";
import { plantTrees } from "./trees";

/**
 * The venue as it really is, from OpenStreetMap (lib/courses/venueScenery): its stands with
 * tiers and roofs facing the course, every building around it at its footprint and height,
 * the venue's own track areas (pockets, chutes, training tracks, the paddock), ponds, parks,
 * playgrounds with their equipment, woods and single trees, car parks, railways and roads.
 *
 * Map metres (x east, y north) become scene x and -z, as for the rails (track.ts). Everything
 * sits on the terrain the course defines: the track's height, falling over its banks to the
 * plain.
 */

const toScene = ([x, y]: ScenePoint) => new THREE.Vector2(x, -y);

const rand = (seed: number) => {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

const canvasTexture = (size: number, draw: (ctx: CanvasRenderingContext2D, s: number) => void) => {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  draw(canvas.getContext("2d")!, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 8;
  return texture;
};

/**
 * One façade bay (4 m) by one storey (3.3 m): wall round a glazed window. The bottom-left
 * corner is plain wall, for surfaces that should not show windows (roofs, houses, sheds): their
 * UVs all point there. Walls are white and take their colour from the vertex colours.
 */
const FACADE_BAY = 4;
const FACADE_STOREY = 3.3;
const PLAIN_UV = 0.04;
/** The window in the bay, as fractions of the texture: left, top, width, height. */
const WINDOW = [0.2, 0.26, 0.6, 0.44] as const;
const FACADE_SIZE = 256;

const facadeTexture = (glassColour = "#7f97aa") =>
  canvasTexture(FACADE_SIZE, (ctx, s) => {
    const tone = new THREE.Color(glassColour);
    const shade = (k: number) => `#${tone.clone().multiplyScalar(k).getHexString()}`;
    const [x, y, w, h] = WINDOW.map((value) => value * s);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, s, s);
    // The floor slab's line above the window, and weathering under the sill.
    ctx.fillStyle = "rgba(0,0,0,0.07)";
    ctx.fillRect(0, 0, s, s * 0.035);
    const streak = ctx.createLinearGradient(0, y + h, 0, y + h + s * 0.14);
    streak.addColorStop(0, "rgba(0,0,0,0.13)");
    streak.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = streak;
    ctx.fillRect(x, y + h, w, s * 0.14);
    // The reveal: the wall's shadow round the opening.
    ctx.fillStyle = "#a4a9ad";
    ctx.fillRect(x - 3, y - 3, w + 6, h + 6);
    // Glass, the sky's light fading down it.
    const glass = ctx.createLinearGradient(0, y, 0, y + h);
    glass.addColorStop(0, shade(1.3));
    glass.addColorStop(0.5, shade(1));
    glass.addColorStop(1, shade(0.75));
    ctx.fillStyle = glass;
    ctx.fillRect(x, y, w, h);
    // A blind half down in some light, frame and mullions.
    ctx.fillStyle = "rgba(232,228,214,0.3)";
    ctx.fillRect(x, y, w / 2, h * 0.34);
    // A pier of wall between the two sashes, and a transom across each.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(x + w / 2 - 9, y - 3, 18, h + 6);
    ctx.fillStyle = "#d5d8da";
    ctx.fillRect(x, y + h * 0.36, w, 3);
    ctx.fillStyle = "#c3c7ca";
    ctx.fillRect(x - 4, y + h + 3, w + 8, 5);
  });

/** Roughness (green) and metalness (blue) to match: matt wall, glass that mirrors the sky. */
const facadeGloss = () => {
  const texture = canvasTexture(FACADE_SIZE, (ctx, s) => {
    const [x, y, w, h] = WINDOW.map((value) => value * s);
    ctx.fillStyle = "rgb(0,220,0)";
    ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "rgb(0,34,110)";
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = "rgb(0,220,0)";
    ctx.fillRect(x + w / 2 - 9, y - 3, 18, h + 6);
  });
  texture.colorSpace = THREE.NoColorSpace;
  return texture;
};

/** Bays and storeys in one repeat of the night-window texture. */
const GLOW_BAYS = 8;

/**
 * The windows alone, lit at night, over a block of bays and storeys: some rooms bright, some
 * dim behind a curtain, many dark, so no two floors of a building read the same.
 */
const windowGlowTexture = () => {
  const texture = canvasTexture(512, (ctx, s) => {
    const cell = s / GLOW_BAYS;
    const next = rand(41);
    ctx.fillStyle = "#000000";
    ctx.fillRect(0, 0, s, s);
    const [x, y, w, h] = WINDOW.map((value) => value * cell);
    for (let row = 0; row < GLOW_BAYS; row += 1) {
      for (let column = 0; column < GLOW_BAYS; column += 1) {
        for (const sash of [0, 1]) {
          const roll = next();
          if (roll < 0.45) continue;
          ctx.fillStyle = roll < 0.62 ? "#5a4a30" : roll < 0.9 ? "#ffdca0" : "#e8f0ff";
          const pier = (9 / FACADE_SIZE) * cell;
          ctx.fillRect(column * cell + x + sash * (w / 2 + pier), row * cell + y, w / 2 - pier, h);
        }
      }
    }
  });
  texture.repeat.set(1 / GLOW_BAYS, 1 / GLOW_BAYS);
  return texture;
};

/**
 * Spectators on the tiers: rows of seats, most of them taken. Each person is a head over
 * shoulders in the colours of a race-day crowd, so the stand reads as people, not confetti.
 */
const crowdTexture = (seats = "#b3afa6") =>
  canvasTexture(512, (ctx, s) => {
    const rows = 16;
    const band = s / rows;
    const next = rand(17);
    const clothes = [
      "#2b2d33",
      "#f0efe9",
      "#3c5a8a",
      "#8a3c3c",
      "#d9c38f",
      "#556b4a",
      "#74777c",
      "#c9ccd2",
      "#1f3350",
      "#b5503c",
    ];
    const skin = ["#e8c9a8", "#dcb893", "#f0d5b8"];
    for (let row = 0; row < rows; row += 1) {
      const top = row * band;
      // The step's tread, then its riser in shadow.
      // The empty seats show the stand's own seat colour.
      ctx.fillStyle = seats;
      ctx.fillRect(0, top, s, band);
      ctx.fillStyle = "#8d8a83";
      ctx.fillRect(0, top + band * 0.78, s, band * 0.22);
      for (let x = 3 + next() * 4; x < s - 4; x += 7 + next() * 2.5) {
        if (next() < 0.14) continue;
        const colour = clothes[Math.floor(next() * clothes.length)];
        ctx.fillStyle = colour;
        ctx.fillRect(x - 3, top + band * 0.34, 6.4, band * 0.5);
        const hat = next() < 0.3;
        ctx.fillStyle = hat ? clothes[Math.floor(next() * clothes.length)] : "#2a221c";
        ctx.beginPath();
        ctx.arc(x + 0.2, top + band * 0.24, 2.7, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = skin[Math.floor(next() * skin.length)];
        ctx.fillRect(x - 1.8, top + band * 0.25, 4, 2.4);
      }
    }
  });

/** Asphalt with white bay lines every 2.5 m. */
const parkingTexture = () =>
  canvasTexture(128, (ctx, s) => {
    ctx.fillStyle = "#6d6e6c";
    ctx.fillRect(0, 0, s, s);
    const next = rand(5);
    for (let i = 0; i < 900; i += 1) {
      ctx.fillStyle = `rgba(0,0,0,${next() * 0.12})`;
      ctx.fillRect(next() * s, next() * s, 2, 2);
    }
    ctx.fillStyle = "rgba(240,240,235,0.85)";
    for (let x = 0; x < s; x += s / 4) ctx.fillRect(x, 0, 2, s * 0.42);
  });

const noiseTexture = (base: string, alpha: number, seed: number) =>
  canvasTexture(128, (ctx, s) => {
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, s, s);
    const next = rand(seed);
    for (let i = 0; i < 2600; i += 1) {
      const shade = next() > 0.5 ? 255 : 0;
      ctx.fillStyle = `rgba(${shade},${shade},${shade},${alpha * next()})`;
      ctx.fillRect(next() * s, next() * s, 1 + next() * 2, 1 + next() * 2);
    }
  });

// ---------------------------------------------------------------------------------------------
// Terrain: the course's height, falling over the banks to the plain.

export type Terrain = CourseTrack["groundNear"];

// ---------------------------------------------------------------------------------------------
// Colours

const parse = (value: string | undefined) => {
  if (!value) return null;
  try {
    return new THREE.Color(value.trim().toLowerCase());
  } catch {
    return null;
  }
};

const WALLS: Record<string, string[]> = {
  house: ["#ece6da", "#e2d9c8", "#d9d4cb", "#f1eee7", "#cfc4b0", "#bfb6a6"],
  apartments: ["#e7e3dc", "#d8d3cb", "#ede6d6", "#cfcac2", "#e0d6c4"],
  industrial: ["#c7cbc9", "#b8c0c4", "#d3d1c8", "#a9b4b8"],
  commercial: ["#dedad2", "#cfd5d8", "#e6e1d6"],
  public: ["#e2ddd2", "#d6d2c8", "#cfc8b8"],
  stable: ["#d9cbb0", "#cdbd9e", "#e2d6bf"],
  shrine: ["#b5452f", "#a43b2a"],
  generic: ["#dad6ce", "#cfcac0", "#e4dfd5", "#c4c0b8"],
  roof: ["#9a9d9e"],
  stand: ["#e4e2dc"],
};
const ROOFS: Record<string, string[]> = {
  // Japanese tiles and sheet roofs: slate grey, blue-grey, brown, the odd terracotta.
  house: ["#4a4f55", "#5a5f66", "#3d4a5c", "#6a5446", "#7b4a3a", "#55595e"],
  stable: ["#3f6e8c", "#4d5f6e", "#7a3b30", "#5b6b5a"],
  shrine: ["#3b4a3e"],
  default: ["#8e918f", "#7d8285", "#9a9a95", "#6f7477"],
};

const standardGrey = new THREE.MeshStandardMaterial({
  color: "#d8d8d8",
  roughness: 0.4,
  metalness: 0.5,
});

const pick = (list: string[], seed: number) => new THREE.Color(list[Math.abs(seed) % list.length]);

// ---------------------------------------------------------------------------------------------
// Buildings

type Builder = { positions: number[]; uvs: number[]; colors: number[]; indices: number[] };
const newBuilder = (): Builder => ({ positions: [], uvs: [], colors: [], indices: [] });

const pushQuad = (
  b: Builder,
  a: THREE.Vector3,
  c: THREE.Vector3,
  uv: [number, number, number, number],
  color: THREE.Color,
  windows: boolean,
) => {
  // A vertical wall from a (bottom, start) to c (top, end).
  const k = b.positions.length / 3;
  b.positions.push(a.x, a.y, a.z, c.x, a.y, c.z, c.x, c.y, c.z, a.x, c.y, a.z);
  const [u0, v0, u1, v1] = windows ? uv : [PLAIN_UV, PLAIN_UV, PLAIN_UV, PLAIN_UV];
  b.uvs.push(u0, v0, u1, v0, u1, v1, u0, v1);
  // Walls are a little darker at the foot, where less of the sky reaches them.
  const foot = Math.max(0.78, 1 - 0.035 * (c.y - a.y));
  for (let i = 0; i < 4; i += 1) {
    const shade = i < 2 ? foot : 1;
    b.colors.push(color.r * shade, color.g * shade, color.b * shade);
  }
  b.indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
};

const pushPolygon = (
  b: Builder,
  outer: THREE.Vector2[],
  holes: THREE.Vector2[][],
  y: number,
  color: THREE.Color,
) => {
  const triangles = THREE.ShapeUtils.triangulateShape(outer, holes);
  const all = [...outer, ...holes.flat()];
  const k = b.positions.length / 3;
  for (const p of all) {
    b.positions.push(p.x, y, p.y);
    b.uvs.push(PLAIN_UV, PLAIN_UV);
    b.colors.push(color.r, color.g, color.b);
  }
  // Scene z is map -y, which flips the winding: emit faces so they point up.
  for (const [i, j, l] of triangles) b.indices.push(k + i, k + l, k + j);
};

const signedArea = (ring: THREE.Vector2[]) =>
  ring.reduce((sum, p, i) => {
    const q = ring[(i + 1) % ring.length];
    return sum + p.x * q.y - q.x * p.y;
  }, 0) / 2;

/** Walls of one ring, outward-facing, windows every bay and storey. */
const pushWalls = (
  b: Builder,
  ring: THREE.Vector2[],
  bottom: number,
  top: number,
  base: number,
  color: THREE.Color,
  windows: boolean,
  hole = false,
) => {
  // Face outwards: walk the ring so the outside is on the right (in scene x/z).
  const ccw = signedArea(ring) > 0;
  const points = ccw === hole ? ring : [...ring].reverse();
  // Whole storeys from the ground to the top: a row of half windows under the roofline shows
  // the wall up as a painted sheet.
  const storeys = Math.max(1, Math.round((top - base) / FACADE_STOREY));
  const storey = (top - base) / storeys;
  let along = 0;
  for (let i = 0; i < points.length; i += 1) {
    const p = points[i];
    const q = points[(i + 1) % points.length];
    const length = p.distanceTo(q);
    if (length < 0.05) continue;
    pushQuad(
      b,
      new THREE.Vector3(p.x, bottom, p.y),
      new THREE.Vector3(q.x, top, q.y),
      [
        along / FACADE_BAY,
        (bottom - base) / storey,
        (along + length) / FACADE_BAY,
        (top - base) / storey,
      ],
      color,
      windows,
    );
    along += length;
  }
};

/**
 * A hipped roof over a four-cornered house, the usual Japanese 寄棟: a ridge along the long
 * side, sloping faces down to the eaves on all sides.
 */
const pushHipRoof = (b: Builder, ring: THREE.Vector2[], eaves: number, color: THREE.Color) => {
  const [p0, p1, p2, p3] = ring;
  const long01 = p0.distanceTo(p1) >= p1.distanceTo(p2);
  // Corners a-b-c-d with a-b a long side.
  const [a, bb, c, d] = long01 ? [p0, p1, p2, p3] : [p1, p2, p3, p0];
  const short = bb.distanceTo(c);
  const rise = Math.min(2.4, short * 0.32);
  const midAD = a.clone().add(d).multiplyScalar(0.5);
  const midBC = bb.clone().add(c).multiplyScalar(0.5);
  const axis = midBC.clone().sub(midAD);
  const inset = Math.min(short / 2, axis.length() * 0.45) / Math.max(axis.length(), 0.01);
  const r1 = midAD.clone().addScaledVector(axis, inset);
  const r2 = midBC.clone().addScaledVector(axis, -inset);
  const v = (p: THREE.Vector2, y: number) => new THREE.Vector3(p.x, y, p.y);
  const top = eaves + rise;
  const faces: THREE.Vector3[][] = [
    [v(a, eaves), v(bb, eaves), v(r2, top), v(r1, top)],
    [v(bb, eaves), v(c, eaves), v(r2, top)],
    [v(c, eaves), v(d, eaves), v(r1, top), v(r2, top)],
    [v(d, eaves), v(a, eaves), v(r1, top)],
  ];
  for (const face of faces) {
    const k = b.positions.length / 3;
    for (const p of face) {
      b.positions.push(p.x, p.y, p.z);
      b.uvs.push(PLAIN_UV, PLAIN_UV);
      b.colors.push(color.r, color.g, color.b);
    }
    // Whichever way the ring ran, make the face point up.
    const normal = new THREE.Vector3()
      .subVectors(face[1], face[0])
      .cross(new THREE.Vector3().subVectors(face[2], face[0]));
    const up = normal.y >= 0;
    for (let i = 1; i < face.length - 1; i += 1) {
      if (up) b.indices.push(k, k + i, k + i + 1);
      else b.indices.push(k, k + i + 1, k + i);
    }
  }
};

const toGeometry = (b: Builder) => {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(b.positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(b.uvs, 2));
  geometry.setAttribute("color", new THREE.Float32BufferAttribute(b.colors, 3));
  geometry.setIndex(b.indices);
  geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  return geometry;
};

/** Buildings are merged per square of this size, so the camera can see through one square. */
const CHUNK = 110;

// ---------------------------------------------------------------------------------------------
// Stands: tiers and a cantilevered roof on the side facing the course.

/**
 * A stand from its footprint: the oriented box of the footprint, its long side towards the
 * course; tiers of spectators rising from that side to the glazed block behind, a roof
 * cantilevered out over the tiers.
 */
/** Deepest a stand is drawn; a deeper footprint is the stand plus the halls behind it. */
const STAND_DEPTH = 60;

const buildStand = (
  building: SceneryBuilding,
  terrain: Terrain,
  facadeMaterial: THREE.Material,
  crowd: THREE.Material,
  roofMaterial: THREE.Material,
) => {
  const ring = building.p.map(toScene);
  // Oriented box: the edge direction that gives the smallest box.
  let best = { area: Infinity, angle: 0, min: [0, 0], max: [0, 0] };
  for (let i = 0; i < ring.length; i += 1) {
    const p = ring[i];
    const q = ring[(i + 1) % ring.length];
    const angle = Math.atan2(q.y - p.y, q.x - p.x);
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    const xs = ring.map((r) => r.x * c + r.y * s);
    const ys = ring.map((r) => -r.x * s + r.y * c);
    const min = [Math.min(...xs), Math.min(...ys)];
    const max = [Math.max(...xs), Math.max(...ys)];
    const area = (max[0] - min[0]) * (max[1] - min[1]);
    if (area < best.area) best = { area, angle, min, max };
  }
  let { angle } = best;
  let [length, depth] = [best.max[0] - best.min[0], best.max[1] - best.min[1]];
  if (depth > length) {
    angle += Math.PI / 2;
    [length, depth] = [depth, length];
  }
  const along = new THREE.Vector2(Math.cos(angle), Math.sin(angle));
  let across = new THREE.Vector2(-along.y, along.x);
  // The oriented box's own centre, not the vertex average, which leans to the detailed side.
  const [c, s] = [Math.cos(best.angle), Math.sin(best.angle)];
  const mid = [(best.min[0] + best.max[0]) / 2, (best.min[1] + best.max[1]) / 2];
  const centre = new THREE.Vector2(mid[0] * c - mid[1] * s, mid[0] * s + mid[1] * c);
  // Face the course: the tiers go on the side nearer the rail.
  const front = terrain(centre.x + across.x * depth, centre.y + across.y * depth);
  const back = terrain(centre.x - across.x * depth, centre.y - across.y * depth);
  if (Math.abs(back.offset) < Math.abs(front.offset)) across = across.negate();
  // A stand mapped together with the halls behind it: the stand is the course side, the rest
  // of the footprint a lower building behind it.
  const behind = Math.max(0, depth - STAND_DEPTH);
  const origin = centre.clone();
  const fullDepth = depth;
  if (behind > 0) {
    depth = STAND_DEPTH;
    centre.addScaledVector(across, behind / 2);
  }
  const base = Math.min(terrain(centre.x, centre.y).y, front.y);
  const height = Math.max(10, building.h);

  const stand = new THREE.Group();
  // Local frame: x along the stand, z towards the course, y up.
  const tierDepth = Math.min(depth * 0.5, 34);
  const blockDepth = Math.max(6, depth - tierDepth);
  const tierTop = Math.min(height * 0.55, tierDepth * 0.55);
  const steps = Math.max(3, Math.round(tierDepth / 3));
  for (let i = 0; i < steps; i += 1) {
    const rise = tierTop / steps;
    const stepDepth = tierDepth / steps;
    const stepGeometry = new THREE.BoxGeometry(length, rise * (i + 1), stepDepth);
    // The crowd at its real size: a seat every half metre along the stand, one row to a step
    // (the texture holds 16 rows of about 30 m).
    const stepUv = stepGeometry.getAttribute("uv") as THREE.BufferAttribute;
    const stepPosition = stepGeometry.getAttribute("position") as THREE.BufferAttribute;
    const stepNormal = stepGeometry.getAttribute("normal") as THREE.BufferAttribute;
    for (let k = 0; k < stepUv.count; k += 1) {
      const u = (stepPosition.getX(k) + length / 2) / 30;
      if (stepNormal.getZ(k) > 0.5) {
        stepUv.setXY(k, u, (stepPosition.getY(k) + (rise * (i + 1)) / 2) / rise / 16);
      } else if (stepNormal.getY(k) > 0.5) {
        stepUv.setXY(k, u, ((i % 16) + (stepPosition.getZ(k) > 0 ? 0 : 1)) / 16);
      }
    }
    const step = new THREE.Mesh(stepGeometry, [
      facadeMaterial,
      facadeMaterial,
      crowd,
      facadeMaterial,
      crowd,
      facadeMaterial,
    ]);
    step.position.set(0, (rise * (i + 1)) / 2, depth / 2 - stepDepth * (i + 0.5));
    stand.add(step);
  }
  const blockGeometry = new THREE.BoxGeometry(length, height, blockDepth);
  // World-scaled UVs, so the glazing is storeys and bays, not one stretched window.
  const uv = blockGeometry.getAttribute("uv") as THREE.BufferAttribute;
  const pos = blockGeometry.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i += 1) {
    const x = pos.getX(i) + length / 2;
    const z = pos.getZ(i) + blockDepth / 2;
    const y = pos.getY(i) + height / 2;
    const horizontal = Math.abs(pos.getZ(i)) > blockDepth / 2 - 0.01 ? x : z;
    uv.setXY(i, horizontal / FACADE_BAY, y / FACADE_STOREY);
  }
  const block = new THREE.Mesh(blockGeometry, facadeMaterial);
  block.position.set(0, height / 2, -depth / 2 + blockDepth / 2);
  stand.add(block);
  // The roof: from the top of the block out over the tiers and a little past them.
  const roofDepth = blockDepth + tierDepth + 4;
  // The underside is what the course sees: its own colour (timber at 京都 and 函館, dark at 高知).
  const soffit = new THREE.MeshStandardMaterial({ color: standStyle.soffit, roughness: 0.7 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(length + 4, 0.8, roofDepth), [
    roofMaterial,
    roofMaterial,
    roofMaterial,
    soffit,
    roofMaterial,
    roofMaterial,
  ]);
  // Pivoting about the back of the stand, so a pitched roof lifts over the tiers.
  roof.position.set(
    0,
    height + 0.6 + Math.sin(standStyle.pitch) * (roofDepth / 2),
    -depth / 2 + roofDepth / 2,
  );
  roof.rotation.x = -standStyle.pitch;
  stand.add(roof);
  // Columns at the back of the tiers hold the roof.
  const columnMaterial = roofMaterial;
  for (let x = -length / 2 + 6; x <= length / 2 - 6; x += 24) {
    const column = new THREE.Mesh(
      new THREE.BoxGeometry(0.8, height - tierTop, 0.8),
      columnMaterial,
    );
    column.position.set(x, tierTop + (height - tierTop) / 2, depth / 2 - tierDepth * 0.25);
    stand.add(column);
  }

  stand.position.set(centre.x, base, centre.y);
  // Local +z is `across` in the map plane (scene x/z).
  stand.rotation.y = Math.atan2(across.x, across.y);
  const group = new THREE.Group();
  group.add(stand);
  if (behind > 4) {
    // The footprint cut along the back of the stand (Sutherland–Hodgman against one line).
    const limit = fullDepth / 2 - STAND_DEPTH;
    const side = (p: THREE.Vector2) => p.clone().sub(origin).dot(across) - limit;
    const kept: THREE.Vector2[] = [];
    ring.forEach((point, i) => {
      const p = new THREE.Vector2(point.x, point.y);
      const next = ring[(i + 1) % ring.length];
      const q = new THREE.Vector2(next.x, next.y);
      const [a, b] = [side(p), side(q)];
      if (a <= 0) kept.push(p);
      if (a * b < 0) kept.push(p.clone().lerp(q, a / (a - b)));
    });
    if (kept.length >= 3) {
      const hallHeight = Math.max(8, height * 0.6);
      const shape = new THREE.Shape(kept.map((p) => new THREE.Vector2(p.x, -p.y)));
      const geometry = new THREE.ExtrudeGeometry(shape, { depth: hallHeight, bevelEnabled: false });
      geometry.rotateX(-Math.PI / 2);
      const hall = new THREE.Mesh(geometry, roofMaterial);
      hall.position.y = base;
      group.add(hall);
    }
  }
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  return group;
};

/** What a stand is made of: glazed walls, the crowd on its tiers, a pale roof. */
/**
 * How a venue's stand looks, from photographs of it (venueLandmarks.ts lists them): the colour
 * of its walls, glass, roof and the roof's underside, its seats, and how steeply the roof rises
 * towards the course (a flat cantilever, or a single pitch).
 */
export type StandStyle = {
  body: string;
  glass: string;
  roof: string;
  soffit: string;
  seats: string;
  /** Radians the roof rises towards the course: ~0.05 flat, ~0.16 a single-pitch roof. */
  pitch: number;
};

export const PLAIN_STAND: StandStyle = {
  body: "#dfe1e0",
  glass: "#7f97aa",
  roof: "#eceae4",
  soffit: "#d9d6cf",
  seats: "#b3afa6",
  pitch: 0.05,
};

/** The stand style of the venue being built (set by venueScene before the scenery is). */
let standStyle = PLAIN_STAND;
export const setStandStyle = (style: StandStyle) => {
  standStyle = style;
};

const standMaterials = (night: boolean, gloss = facadeGloss()) => {
  const crowdMap = crowdTexture(standStyle.seats);
  // One texture is 16 rows of some 60 seats: about 30 m of stand.
  crowdMap.repeat.set(1, 1);
  return {
    facade: new THREE.MeshStandardMaterial({
      map: facadeTexture(standStyle.glass),
      color: standStyle.body,
      roughness: 0.9,
      metalness: 1,
      roughnessMap: gloss,
      metalnessMap: gloss,
      ...(night
        ? {
            emissiveMap: windowGlowTexture(),
            emissive: new THREE.Color("#ffe0aa"),
            emissiveIntensity: 1,
          }
        : {}),
    }),
    crowd: new THREE.MeshStandardMaterial({ map: crowdMap, roughness: 0.95 }),
    roof: new THREE.MeshStandardMaterial({
      color: standStyle.roof,
      roughness: 0.5,
      metalness: 0.2,
    }),
  };
};

/**
 * A stand on a plain footprint, for a venue whose real one is not mapped: the same tiers,
 * glazing and roof as the mapped stands.
 */
export const plainStand = (
  footprint: ScenePoint[],
  height: number,
  terrain: Terrain,
  night: boolean,
) => {
  const { facade, crowd, roof } = standMaterials(night);
  return buildStand(
    { k: "stand", p: footprint, h: height } as SceneryBuilding,
    terrain,
    facade,
    crowd,
    roof,
  );
};

// ---------------------------------------------------------------------------------------------
// Areas and lines on the ground

/** Draw order and colour of each kind of ground, lowest first. */
const AREA_STYLE: Record<string, { layer: number; color: string; roughness?: number }> = {
  farmland: { layer: 0, color: "#8f9a5a" },
  // The same green as the infield lawn and the plain, so a mapped lawn does not show its edges.
  grass: { layer: 1, color: "#7a9c4c" },
  park: { layer: 1, color: "#769a4a" },
  wood: { layer: 2, color: "#4e7a3c" },
  plaza: { layer: 3, color: "#c9c3b6" },
  parking: { layer: 3, color: "#ffffff" },
  pitch: { layer: 4, color: "#6fa552" },
  playground: { layer: 5, color: "#d9c6a0" },
  "track-turf": { layer: 6, color: "#5a9a3e" },
  "track-dirt": { layer: 6, color: "#a37b52" },
  paddock: { layer: 7, color: "#b18a5e" },
  pool: { layer: 8, color: "#6cc1d6", roughness: 0.15 },
  water: { layer: 8, color: "#557e86", roughness: 0.12 },
};

/** A flat shape draped on the terrain. */
const drapedShape = (
  outer: ScenePoint[],
  holes: ScenePoint[][],
  terrain: Terrain,
  raise: number | ((offset: number) => number),
  uvMetres: number,
  maxEdge = Infinity,
) => {
  const shape = outer.map(toScene);
  const holeRings = holes.map((hole) => hole.map(toScene));
  const all = [...shape, ...holeRings.flat()];
  // Split every triangle down to `maxEdge` on its longest side (midpoints shared, so no
  // cracks): a draped area must follow the ground between its corners, or over a dip in the
  // course a long flat triangle rides above the racing surface and buries the horses' legs.
  const triangles: number[][] = [];
  const midpoints = new Map<string, number>();
  const midpoint = (a: number, b: number) => {
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    let index = midpoints.get(key);
    if (index === undefined) {
      index = all.length;
      all.push(all[a].clone().add(all[b]).multiplyScalar(0.5));
      midpoints.set(key, index);
    }
    return index;
  };
  const split = (a: number, b: number, c: number, depth: number) => {
    const ab = all[a].distanceTo(all[b]);
    const bc = all[b].distanceTo(all[c]);
    const ca = all[c].distanceTo(all[a]);
    const longest = Math.max(ab, bc, ca);
    if (longest <= maxEdge || depth > 14) {
      triangles.push([a, b, c]);
      return;
    }
    if (longest === ab) {
      const m = midpoint(a, b);
      split(a, m, c, depth + 1);
      split(m, b, c, depth + 1);
    } else if (longest === bc) {
      const m = midpoint(b, c);
      split(a, b, m, depth + 1);
      split(a, m, c, depth + 1);
    } else {
      const m = midpoint(c, a);
      split(a, b, m, depth + 1);
      split(m, b, c, depth + 1);
    }
  };
  for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(shape, holeRings)) split(a, b, c, 0);
  const positions: number[] = [];
  const uvs: number[] = [];
  for (const p of all) {
    const ground = terrain(p.x, p.y);
    positions.push(p.x, ground.y + (typeof raise === "number" ? raise : raise(ground.offset)), p.y);
    uvs.push(p.x / uvMetres, p.y / uvMetres);
  }
  const indices: number[] = [];
  for (const [i, j, k] of triangles) indices.push(i, k, j);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};

/** A strip of `width` along a polyline, on the terrain. */
const strip = (line: ScenePoint[], width: number, terrain: Terrain, raise: number) => {
  const points = line.map(toScene);
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  let along = 0;
  for (let i = 0; i < points.length; i += 1) {
    const prev = points[Math.max(0, i - 1)];
    const next = points[Math.min(points.length - 1, i + 1)];
    const dir = next.clone().sub(prev).normalize();
    const side = new THREE.Vector2(-dir.y, dir.x).multiplyScalar(width / 2);
    if (i > 0) along += points[i].distanceTo(points[i - 1]);
    for (const sign of [-1, 1]) {
      const x = points[i].x + side.x * sign;
      const z = points[i].y + side.y * sign;
      positions.push(x, terrain(x, z).y + raise, z);
      uvs.push(along / 10, sign > 0 ? 1 : 0);
    }
    if (i < points.length - 1) {
      const k = i * 2;
      indices.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
};

/** Points spread through a polygon, about one per `spacing`² metres, up to `max`. */
const scatter = (ring: ScenePoint[], spacing: number, max: number, seed: number) => {
  const xs = ring.map(([x]) => x);
  const ys = ring.map(([, y]) => y);
  const [minX, maxX, minY, maxY] = [
    Math.min(...xs),
    Math.max(...xs),
    Math.min(...ys),
    Math.max(...ys),
  ];
  const next = rand(seed);
  const out: ScenePoint[] = [];
  const tries = Math.min(max * 4, ((maxX - minX) * (maxY - minY)) / (spacing * spacing));
  for (let i = 0; i < tries && out.length < max; i += 1) {
    const p: ScenePoint = [minX + next() * (maxX - minX), minY + next() * (maxY - minY)];
    if (inside(p, ring)) out.push(p);
  }
  return out;
};

const inside = ([x, y]: ScenePoint, ring: ScenePoint[]) => {
  let result = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) result = !result;
  }
  return result;
};

// ---------------------------------------------------------------------------------------------
// Props: trees, play equipment, cars, poles

type Instances = { matrices: THREE.Matrix4[]; colors?: THREE.Color[] };

const instanced = (
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  { matrices, colors }: Instances,
  castShadow = false,
) => {
  const mesh = new THREE.InstancedMesh(geometry, material, Math.max(1, matrices.length));
  matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
  if (colors) colors.forEach((color, i) => mesh.setColorAt(i, color));
  mesh.count = matrices.length;
  mesh.castShadow = castShadow;
  mesh.receiveShadow = true;
  return mesh;
};

const at = (x: number, y: number, z: number, rotation = 0, scale = 1) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rotation),
    new THREE.Vector3(scale, scale, scale),
  );

/** Play equipment: a slide, swings, a climbing frame, a sandpit, as small groups of boxes. */
const playEquipment = (kind: string, seed: number) => {
  const next = rand(seed);
  const paint = ["#d8432f", "#f2b632", "#2f7fc1", "#3f9a52"][Math.floor(next() * 4)];
  const metal = new THREE.MeshStandardMaterial({ color: paint, roughness: 0.6 });
  const steel = new THREE.MeshStandardMaterial({
    color: "#c9ccce",
    roughness: 0.4,
    metalness: 0.5,
  });
  const group = new THREE.Group();
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, m = metal) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  };
  const type = kind.replace("play:", "");
  if (/swing/.test(type)) {
    for (const x of [-1.8, 1.8]) {
      for (const z of [-0.8, 0.8]) {
        const leg = box(0.12, 2.6, 0.12, x, 1.25, z, steel);
        leg.rotation.z = x > 0 ? -0.18 * Math.sign(z) * 0 : 0;
      }
    }
    box(3.8, 0.12, 0.12, 0, 2.5, 0, steel);
    for (const x of [-0.8, 0.8]) {
      box(0.03, 2, 0.03, x - 0.2, 1.5, 0, steel);
      box(0.03, 2, 0.03, x + 0.2, 1.5, 0, steel);
      box(0.55, 0.06, 0.25, x, 0.5, 0);
    }
  } else if (/slide/.test(type)) {
    box(1.2, 0.1, 1.2, 0, 1.8, 0);
    for (const x of [-0.55, 0.55])
      for (const z of [-0.55, 0.55]) box(0.1, 1.8, 0.1, x, 0.9, z, steel);
    const chute = box(0.7, 0.08, 3.2, 0, 1.0, 2.0, steel);
    chute.rotation.x = 0.55;
    const ladder = box(0.6, 0.08, 2, 0, 0.95, -1.2);
    ladder.rotation.x = -1.05;
  } else if (/sandpit/.test(type)) {
    box(3, 0.25, 3, 0, 0.12, 0, new THREE.MeshStandardMaterial({ color: "#e3d2a8", roughness: 1 }));
  } else {
    // A climbing frame (ジャングルジム) for anything else.
    for (let x = -1; x <= 1; x += 1) {
      for (let z = -1; z <= 1; z += 1) box(0.06, 2.4, 0.06, x, 1.2, z, metal);
      for (let y = 0.6; y <= 2.4; y += 0.6) {
        box(2, 0.06, 0.06, 0, y, x, metal);
        box(0.06, 0.06, 2, x, y, 0, metal);
      }
    }
  }
  group.traverse((child) => {
    if (child instanceof THREE.Mesh) child.castShadow = true;
  });
  return group;
};

// ---------------------------------------------------------------------------------------------

export type SceneryHandle = {
  /** Hides the blocks of buildings between the camera and what it looks at. */
  updateOcclusion: (camera: THREE.Vector3, target: THREE.Vector3) => void;
  /** Whether the venue has its real stands; the generic stand is then left out. */
  hasStands: boolean;
  /** Whether the course's own light towers are mapped; the generic ones are then left out. */
  hasFloodlights: boolean;
  /** Whether a scene point (x, z) is paving, water or a building: no grass grows there. */
  bare: (x: number, z: number) => boolean;
};

export const buildScenery = (
  scene: THREE.Scene,
  track: CourseTrack,
  data: VenueScenery,
  {
    night = false,
    photo = false,
    clear = [],
  }: {
    /** Map points (x east, y north) whose building is drawn by someone else (the big screen). */
    clear?: ScenePoint[];
    night?: boolean;
    /**
     * The ground is the venue's aerial photograph: it shows every lawn, path, car park, field,
     * road and training track as it is, so the mapped ones are not drawn over it.
     */
    photo?: boolean;
  } = {},
): SceneryHandle => {
  const terrain: Terrain = (x, z) => track.groundNear(x, z);
  const root = new THREE.Group();
  root.name = "venue-scenery";
  scene.add(root);

  /** On the race course itself, between the rails (with a little room). */
  const onCourse = (x: number, z: number) => {
    const { offset } = terrain(x, z);
    return offset > -3 && offset < track.width + 3;
  };

  // --- Ground: areas lowest first, each layer a little above the last.
  const areaMaterials = new Map<string, THREE.MeshStandardMaterial>();
  const materialFor = (kind: string) => {
    if (!areaMaterials.has(kind)) {
      const style = AREA_STYLE[kind];
      const map =
        kind === "parking"
          ? parkingTexture()
          : kind === "track-dirt" || kind === "paddock"
            ? noiseTexture(style.color, 0.18, 3)
            : noiseTexture(style.color, 0.1, 11);
      map.repeat.set(1, 1);
      // Track areas go behind the race's courses (and the horses' hooves on them). The rest
      // stack by a fixed few depth units: a slope-scaled factor would pull a lawn in front of
      // the horses when the camera looks along the ground.
      const isTrack = kind.startsWith("track");
      const material = new THREE.MeshStandardMaterial({
        map,
        roughness: style.roughness ?? 0.95,
        metalness: kind === "water" || kind === "pool" ? 0.35 : 0,
        // Over the photograph water is only its sheen: the pond's own colour shows through.
        ...(photo && (kind === "water" || kind === "pool")
          ? { transparent: true, opacity: 0.3, depthWrite: false }
          : {}),
        polygonOffset: true,
        polygonOffsetFactor: isTrack ? 2 : 0,
        polygonOffsetUnits: isTrack ? 8 : -2 - style.layer * 2,
      });
      // Grass and bare ground are patchy; paving and water are not.
      const living = [
        "farmland",
        "grass",
        "park",
        "wood",
        "pitch",
        "track-turf",
        "track-dirt",
        "paddock",
      ];
      areaMaterials.set(kind, living.includes(kind) ? variegate(material) : material);
    }
    return areaMaterials.get(kind)!;
  };

  const woods: SceneryArea[] = [];
  const parks: SceneryArea[] = [];
  const lots: SceneryArea[] = [];
  const playgrounds: SceneryArea[] = [];
  const byKind = new Map<string, THREE.BufferGeometry[]>();
  for (const area of data.areas) {
    const style = AREA_STYLE[area.k];
    if (!style) continue;
    const drawn = !photo || area.k === "water" || area.k === "pool";
    // Track areas sit just under the race's own courses, which draw over them; the rest of
    // each area (pockets, chutes, the paddock ring) shows where the courses do not reach.
    // A mapped track area takes in the race's own course: there it sinks under the course,
    // which draws the surface; off it (pockets, chutes, other tracks) it lies on the ground.
    const raise = area.k.startsWith("track")
      ? (offset: number) => (offset > -2 && offset < track.width + 2 ? -0.3 : 0.03)
      : 0.02 + style.layer * 0.015;
    const uvMetres = area.k === "parking" ? 10 : area.k.startsWith("track") ? 20 : 25;
    // A big playground is a lawn with sand under the equipment (中京's 馬場内遊園地), not a
    // field of sand.
    const kind =
      area.k === "playground" && Math.abs(signedArea(area.p.map(toScene))) > 3000 ? "park" : area.k;
    if (drawn)
      try {
        // Fine where an area can meet a course, coarse for the rest of the town.
        const nearCourse = area.p.some(([x, y]) => {
          const { offset } = terrain(x, -y);
          return offset > -80 && offset < track.width + 80;
        });
        const geometry = drapedShape(
          area.p,
          area.holes ?? [],
          terrain,
          raise,
          uvMetres,
          area.k.startsWith("track") ? 5 : nearCourse ? 12 : 60,
        );
        if (!byKind.has(kind)) byKind.set(kind, []);
        byKind.get(kind)!.push(geometry);
      } catch {
        continue;
      }
    // Under the photograph the lawns and sand are already there: trees and equipment stand on it.
    if (area.k === "wood") woods.push(area);
    if (area.k === "park") parks.push(area);
    if (area.k === "parking") lots.push(area);
    if (area.k === "playground") playgrounds.push(area);
  }
  for (const [kind, geometries] of byKind) {
    const merged = mergeGeometries(geometries, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, materialFor(kind));
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // --- Lines: railways (ballast and rails), roads, rivers.
  const lineGeometries = new Map<string, THREE.BufferGeometry[]>();
  const addLine = (kind: string, geometry: THREE.BufferGeometry) => {
    if (!lineGeometries.has(kind)) lineGeometries.set(kind, []);
    lineGeometries.get(kind)!.push(geometry);
  };
  const treePoints: Array<{ x: number; y: number; scale: number }> = [];
  const polePoints: THREE.Matrix4[] = [];
  for (const line of data.lines as SceneryLine[]) {
    if (line.p.length < 2) continue;
    if (line.k === "rail") {
      addLine("ballast", strip(line.p, 3.6, terrain, 0.06));
      addLine("rails", strip(line.p, 1.6, terrain, 0.14));
      // Catenary masts every 50 m.
      const points = line.p.map(toScene);
      let carry = 0;
      for (let i = 1; i < points.length; i += 1) {
        const a = points[i - 1];
        const b = points[i];
        const length = a.distanceTo(b);
        for (let d = 50 - carry; d < length; d += 50) {
          const p = a.clone().lerp(b, d / length);
          const dir = Math.atan2(b.x - a.x, b.y - a.y);
          polePoints.push(at(p.x, terrain(p.x, p.y).y, p.y, dir));
        }
        carry = (carry + length) % 50;
      }
    } else if (photo && (line.k === "road" || line.k === "river" || line.k === "stream")) {
      // On the photograph already.
    } else if (line.k === "road") {
      addLine("road", strip(line.p, line.w ?? 7, terrain, 0.05));
    } else if (line.k === "river") {
      addLine("river", strip(line.p, 24, terrain, 0.03));
    } else if (line.k === "stream") {
      addLine("river", strip(line.p, 3, terrain, 0.03));
    } else if (line.k === "tree_row") {
      const points = line.p.map(toScene);
      for (let i = 1; i < points.length; i += 1) {
        const a = points[i - 1];
        const b = points[i];
        const length = a.distanceTo(b);
        for (let d = 0; d < length; d += 7) {
          const p = a.clone().lerp(b, d / length);
          treePoints.push({ x: p.x, y: p.y, scale: 0.8 + ((i * 7 + d) % 5) * 0.08 });
        }
      }
    }
  }
  const lineMaterials: Record<string, THREE.Material> = {
    ballast: new THREE.MeshStandardMaterial({
      map: noiseTexture("#8d8a84", 0.3, 21),
      roughness: 1,
      polygonOffset: true,
      polygonOffsetUnits: -12,
    }),
    rails: new THREE.MeshStandardMaterial({
      map: canvasTexture(64, (ctx, s) => {
        ctx.fillStyle = "#6a5a4a";
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = "#4b3b2e";
        for (let x = 0; x < s; x += 8) ctx.fillRect(x, 0, 4, s);
        ctx.fillStyle = "#b8bcbf";
        ctx.fillRect(0, s * 0.1, s, 3);
        ctx.fillRect(0, s * 0.86, s, 3);
      }),
      roughness: 0.8,
      polygonOffset: true,
      polygonOffsetUnits: -14,
    }),
    road: new THREE.MeshStandardMaterial({
      map: canvasTexture(64, (ctx, s) => {
        ctx.fillStyle = "#5d5f60";
        ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = "rgba(245,245,240,0.8)";
        ctx.fillRect(0, s * 0.04, s, 2);
        ctx.fillRect(0, s * 0.94, s, 2);
        ctx.fillRect(0, s * 0.49, s * 0.5, 2);
      }),
      roughness: 0.95,
      polygonOffset: true,
      polygonOffsetUnits: -10,
    }),
    river: new THREE.MeshStandardMaterial({
      color: "#4f7480",
      roughness: 0.12,
      metalness: 0.15,
      polygonOffset: true,
      polygonOffsetUnits: -8,
    }),
  };
  for (const [kind, geometries] of lineGeometries) {
    const merged = mergeGeometries(geometries, false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, lineMaterials[kind]);
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  if (polePoints.length) {
    const mast = new THREE.BoxGeometry(0.3, 7, 0.3).translate(2.4, 3.5, 0);
    const arm = new THREE.BoxGeometry(3.2, 0.15, 0.15).translate(1, 6.6, 0);
    const geometry = mergeGeometries([mast, arm], false)!;
    root.add(
      instanced(
        geometry,
        new THREE.MeshStandardMaterial({ color: "#9a9c9a", roughness: 0.6, metalness: 0.4 }),
        { matrices: polePoints },
      ),
    );
  }

  // --- Buildings, merged per chunk.
  const facadeMap = facadeTexture();
  facadeMap.repeat.set(1, 1);
  const gloss = facadeGloss();
  const facadeMaterial = new THREE.MeshStandardMaterial({
    map: facadeMap,
    vertexColors: true,
    roughness: 1,
    metalness: 1,
    roughnessMap: gloss,
    metalnessMap: gloss,
    ...(night
      ? {
          emissiveMap: windowGlowTexture(),
          emissive: new THREE.Color("#ffd79a"),
          emissiveIntensity: 0.9,
        }
      : {}),
  });
  const chunks = new Map<string, Builder>();
  const standGroups: THREE.Object3D[] = [];
  const { facade: standFacade, crowd, roof: standRoof } = standMaterials(night, gloss);

  // A stand tagged near the course is the racecourse's; one further off belongs to a stadium
  // next door and is drawn as a plain building. Where none is tagged, the main stand is the
  // biggest building along the outside of the home straight: every racecourse has it there.
  const courseStands = new Set(
    data.buildings.filter((building) => {
      if (building.k !== "stand") return false;
      const ring = building.p.map(toScene);
      return ring.some((p) => terrain(p.x, p.y).offset < track.width + 150);
    }),
  );
  const tagged = courseStands.size > 0;
  const lap = track.lapLength;
  const finish = track.finishU();
  const mainStand = tagged
    ? null
    : (data.buildings
        .map((building) => {
          const ring = building.p.map(toScene);
          const cx = ring.reduce((sum, p) => sum + p.x, 0) / ring.length;
          const cz = ring.reduce((sum, p) => sum + p.y, 0) / ring.length;
          const { u, offset } = terrain(cx, cz);
          const beforeFinish = (((finish - u) % lap) + lap) % lap;
          const alongStraight = beforeFinish < 420 || beforeFinish > lap - 120;
          const size = Math.abs(signedArea(ring));
          return {
            building,
            ok:
              alongStraight &&
              offset > track.width &&
              offset < track.width + 220 &&
              size > 1500 &&
              building.h >= 8,
            size,
            offset,
          };
        })
        .filter((item) => item.ok)
        // Of the big ones (a stand complex is often mapped in parts), the nearest the course.
        .filter((item, _, all) => item.size >= 0.35 * Math.max(...all.map((other) => other.size)))
        .sort((a, b) => a.offset - b.offset)[0]?.building ?? null);

  data.buildings.forEach((building, index) => {
    const ring = building.p.map(toScene);
    if (ring.length < 3) return;
    const cx = ring.reduce((sum, p) => sum + p.x, 0) / ring.length;
    const cz = ring.reduce((sum, p) => sum + p.y, 0) / ring.length;
    // Mapping slips of a metre or two must not stand a shed on the racing surface.
    if (ring.some((p) => onCourse(p.x, p.y))) return;
    if (clear.some(([x, y]) => Math.hypot(cx - x, cz + y) < 20) && Math.abs(signedArea(ring)) < 600)
      return;
    const isStand = courseStands.has(building) || building === mainStand;
    if (isStand && Math.abs(signedArea(ring)) > 400) {
      const stand = buildStand(building, terrain, standFacade, crowd, standRoof);
      root.add(stand);
      standGroups.push(stand);
      return;
    }
    const key = `${Math.floor(cx / CHUNK)},${Math.floor(cz / CHUNK)}`;
    if (!chunks.has(key)) chunks.set(key, newBuilder());
    const builder = chunks.get(key)!;
    // Stand on the lowest corner's ground, the walls going a little below it on a slope.
    const ground = Math.min(...ring.map((p) => terrain(p.x, p.y).y));
    const base = ground - 0.5;
    const bottom = ground + (building.b ?? 0);
    // Inside the course nothing stands tall: the stand looks across the infield to the back
    // straight. A height that was only guessed from the footprint (a round number) is one storey.
    const infield = track.closed && terrain(cx, cz).offset < -1;
    const guessed = Number.isInteger(building.h);
    const top = ground + (infield && guessed ? Math.min(building.h, 4) : building.h);
    const wall = (
      parse(building.c) ?? pick(WALLS[building.k] ?? WALLS.generic, index * 31 + ring.length)
    ).multiplyScalar(0.86);
    // The roof as tagged, else as it shows in the aerial photograph, else a likely one.
    const seen = parse(building.q);
    // A photograph's colours are stronger than a roof looks from the stand: taken back a little.
    if (seen) {
      const grey = (seen.r + seen.g + seen.b) / 3;
      seen.lerp(new THREE.Color(grey, grey, grey), 0.3);
    }
    const roofColor =
      parse(building.r) ?? seen ?? pick(ROOFS[building.k] ?? ROOFS.default, index * 17 + 3);
    const windows = !["house", "stable", "roof", "shrine"].includes(building.k) && building.h >= 5;
    const holes = (building.holes ?? []).map((hole) => hole.map(toScene));
    if (building.k === "roof") {
      // A canopy: a thin roof on posts.
      pushWalls(builder, ring, top - 0.5, top, base, wall, false);
      try {
        pushPolygon(builder, ring, [], top, roofColor);
      } catch {
        /* a self-crossing footprint: leave the canopy open */
      }
      return;
    }
    pushWalls(builder, ring, building.b ? bottom : base, top, ground, wall, windows);
    for (const hole of holes) pushWalls(builder, hole, base, top, ground, wall, windows, true);
    const pitched =
      (building.k === "house" ||
        building.k === "shrine" ||
        building.k === "stable" ||
        building.s) &&
      ring.length === 4 &&
      building.s !== "flat";
    try {
      if (pitched) pushHipRoof(builder, ring, top, roofColor);
      else {
        // A flat roof sits behind a parapet: a plain band of wall above the top windows, which
        // gives the block a solid edge against the sky.
        const parapet = Math.min(1.1, 0.5 + building.h * 0.02);
        const cap = wall.clone().multiplyScalar(0.9);
        pushWalls(builder, ring, top, top + parapet, top, cap, false);
        for (const hole of holes)
          pushWalls(builder, hole, top, top + parapet, top, cap, false, true);
        pushPolygon(builder, ring, holes, top + parapet - 0.25, roofColor);
      }
    } catch {
      /* a self-crossing footprint: no roof rather than a broken one */
    }
  });
  const buildingChunks: Array<{ mesh: THREE.Mesh; box: THREE.Box3 }> = [];
  for (const builder of chunks.values()) {
    if (!builder.indices.length) continue;
    const geometry = toGeometry(builder);
    const mesh = new THREE.Mesh(geometry, facadeMaterial);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
    buildingChunks.push({ mesh, box: geometry.boundingBox!.clone() });
  }
  for (const stand of standGroups) {
    buildingChunks.push({
      mesh: stand as unknown as THREE.Mesh,
      box: new THREE.Box3().setFromObject(stand),
    });
  }

  // --- Trees: mapped single trees and rows, and woods and parks filled in.
  for (const point of data.points) {
    if (point.k === "tree")
      treePoints.push({
        x: point.x,
        y: -point.y,
        scale: 0.9 + (Math.abs(point.x * 13) % 5) * 0.08,
      });
  }
  woods.forEach((area, i) => {
    for (const [x, y] of scatter(area.p, 7, 900, i + 1))
      treePoints.push({ x, y: -y, scale: 0.9 + ((x * 3) % 1) * 0.6 });
  });
  parks.forEach((area, i) => {
    for (const [x, y] of scatter(area.p, 16, 120, i + 101))
      treePoints.push({ x, y: -y, scale: 0.75 + ((y * 7) % 1) * 0.5 });
  });
  const trees = treePoints.filter((point) => !onCourse(point.x, point.y)).slice(0, 9000);
  root.add(
    plantTrees(
      trees.map((tree) => {
        const ground = terrain(tree.x, tree.y);
        return {
          x: tree.x,
          y: ground.y,
          z: tree.y,
          scale: tree.scale * 0.9,
          // The cameras work along the course: trees within a couple of hundred metres of it
          // are the ones seen closely.
          near: ground.offset > -220 && ground.offset < track.width + 220,
        };
      }),
    ),
  );

  // --- Cars in the car parks: about half the bays taken.
  const cars: THREE.Matrix4[] = [];
  const carColors: THREE.Color[] = [];
  const paints = ["#f2f2f2", "#1d1d1f", "#9ea3a8", "#6f7479", "#2f4b7a", "#8a1f22", "#e8e3d6"];
  lots.forEach((area, i) => {
    const next = rand(i + 501);
    for (const [x, y] of scatter(area.p, 4.5, 260, i + 301)) {
      if (next() < 0.45) continue;
      const z = -y;
      cars.push(at(x, terrain(x, z).y, z, Math.round(next()) * Math.PI));
      carColors.push(new THREE.Color(paints[Math.floor(next() * paints.length)]));
    }
  });
  if (cars.length) {
    const body = new THREE.BoxGeometry(1.75, 0.75, 4.3).translate(0, 0.55, 0);
    const cabin = new THREE.BoxGeometry(1.55, 0.6, 2.3).translate(0, 1.2, -0.2);
    const geometry = mergeGeometries([body, cabin], false)!;
    root.add(
      instanced(
        geometry,
        new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.35, metalness: 0.4 }),
        { matrices: cars.slice(0, 4000), colors: carColors.slice(0, 4000) },
      ),
    );
  }

  // --- Playgrounds: mapped equipment, or slides, swings and climbing frames when none is.
  const sand = new THREE.MeshStandardMaterial({
    color: AREA_STYLE.playground.color,
    roughness: 1,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetUnits: -14,
  });
  data.points.forEach((point, i) => {
    if (!point.k.startsWith("play:")) return;
    const x = point.x;
    const z = -point.y;
    const piece = playEquipment(point.k, i + 7);
    piece.position.set(x, terrain(x, z).y, z);
    piece.rotation.y = (i * 1.3) % Math.PI;
    root.add(piece);
  });
  playgrounds.forEach((area, i) => {
    const hasMapped = data.points.some(
      (point) => point.k.startsWith("play:") && inside([point.x, point.y], area.p),
    );
    if (hasMapped) return;
    // A set of equipment on a sand pad for every ~800 m², up to ten.
    const size = Math.abs(signedArea(area.p.map(toScene)));
    const sets = scatter(area.p, 14, Math.min(10, Math.max(1, Math.round(size / 800))), i + 77);
    sets.forEach(([cx, cy], set) => {
      const ring: ScenePoint[] = Array.from({ length: 16 }, (_, k) => [
        cx + Math.cos((k / 16) * Math.PI * 2) * 9,
        cy + Math.sin((k / 16) * Math.PI * 2) * 9,
      ]);
      const pad = new THREE.Mesh(drapedShape(ring, [], terrain, 0.12, 25), sand);
      pad.receiveShadow = true;
      root.add(pad);
      ["play:slide", "play:swing", "play:climbingframe", "play:springy"].forEach((kind, k) => {
        const angle = k * (Math.PI / 2) + set;
        const x = cx + Math.cos(angle) * 4.5;
        const z = -cy + Math.sin(angle) * 4.5;
        const piece = playEquipment(kind, i * 31 + set * 5 + k);
        piece.position.set(x, terrain(x, z).y, z);
        piece.rotation.y = angle;
        root.add(piece);
      });
    });
  });

  // --- Lighting masts: a pole with a bank of lamps turned to the course, lit at night.
  const lights = data.points.filter((point) => point.k === "light");
  let lightsOnCourse = 0;
  if (lights.length) {
    const height = 28;
    const poles = new THREE.InstancedMesh(
      new THREE.CylinderGeometry(0.35, 0.6, height, 8).translate(0, height / 2, 0),
      standardGrey,
      lights.length,
    );
    const heads = new THREE.InstancedMesh(
      new THREE.BoxGeometry(5, 2.4, 0.6).translate(0, height + 1, 0),
      new THREE.MeshStandardMaterial({
        color: "#f4f6f8",
        emissive: "#fff6e0",
        emissiveIntensity: night ? 2.2 : 0.05,
        roughness: 0.3,
      }),
      lights.length,
    );
    lights.forEach((point, i) => {
      let x = point.x;
      let z = -point.y;
      let ground = terrain(x, z);
      // No tower stands on the racing surface. Where the course as drawn is a little wider than
      // the real one (川崎's outer rail), a tower mapped just inside its edge goes behind the
      // nearer rail, where the real ones stand.
      if (ground.offset > -2.5 && ground.offset < track.width + 3) {
        const behind = ground.offset > track.width / 2 ? track.width + 3.5 : -3;
        const moved = track.at(ground.u, behind).position;
        x = moved.x;
        z = moved.z;
        ground = { ...terrain(x, z), offset: behind };
      }
      if (ground.offset < track.width + 80) lightsOnCourse += 1;
      // Lamps face the nearest point of the course.
      const near = track.at(ground.u, track.width / 2).position;
      const matrix = new THREE.Matrix4().compose(
        new THREE.Vector3(x, ground.y, z),
        new THREE.Quaternion().setFromAxisAngle(
          new THREE.Vector3(0, 1, 0),
          Math.atan2(near.x - x, near.z - z),
        ),
        new THREE.Vector3(1, 1, 1),
      );
      poles.setMatrixAt(i, matrix);
      heads.setMatrixAt(i, matrix);
    });
    poles.castShadow = true;
    root.add(poles, heads);
  }

  // --- Towers, flagpoles, fountains, monuments.
  for (const point of data.points) {
    const x = point.x;
    const z = -point.y;
    const y = terrain(x, z).y;
    if (point.k === "tower") {
      const tower = new THREE.Mesh(
        new THREE.CylinderGeometry(0.4, 2.2, 45, 4, 1, true),
        new THREE.MeshStandardMaterial({ color: "#c8402f", roughness: 0.6, wireframe: true }),
      );
      tower.position.set(x, y + 22.5, z);
      root.add(tower);
    } else if (point.k === "flagpole") {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 12, 6), standardGrey);
      pole.position.set(x, y + 6, z);
      root.add(pole);
    } else if (point.k === "fountain") {
      const basin = new THREE.Mesh(
        new THREE.CylinderGeometry(4, 4.2, 0.6, 24),
        new THREE.MeshStandardMaterial({ color: "#cfd3d4", roughness: 0.6 }),
      );
      basin.position.set(x, y + 0.3, z);
      const water = new THREE.Mesh(
        new THREE.ConeGeometry(0.6, 3.5, 12),
        new THREE.MeshStandardMaterial({
          color: "#e6f4fa",
          transparent: true,
          opacity: 0.7,
          roughness: 0.1,
        }),
      );
      water.position.set(x, y + 2.2, z);
      root.add(basin, water);
    } else if (point.k === "monument") {
      const plinth = new THREE.Mesh(
        new THREE.BoxGeometry(1.6, 1.4, 1.6),
        new THREE.MeshStandardMaterial({ color: "#9b9690", roughness: 0.8 }),
      );
      plinth.position.set(x, y + 0.7, z);
      const figure = new THREE.Mesh(
        new THREE.BoxGeometry(0.9, 1.6, 2.2),
        new THREE.MeshStandardMaterial({ color: "#5c4a32", roughness: 0.4, metalness: 0.6 }),
      );
      figure.position.set(x, y + 2.2, z);
      root.add(plinth, figure);
    }
  }

  // Where nothing grows: paving, car parks, water, the paddock, and under buildings.
  const bareRings = [
    ...data.areas
      .filter((area) =>
        ["plaza", "parking", "pool", "water", "paddock", "playground"].includes(area.k),
      )
      .map((area) => area.p),
    ...data.buildings.map((building) => building.p),
  ].map((ring) => {
    const xs = ring.map(([x]) => x);
    const ys = ring.map(([, y]) => y);
    return { ring, box: [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)] };
  });
  const bare = (x: number, z: number) =>
    bareRings.some(
      ({ ring, box }) =>
        x >= box[0] && x <= box[1] && -z >= box[2] && -z <= box[3] && inside([x, -z], ring),
    );

  // One draw call per material instead of one per part (the building chunks stay apart: the
  // camera hides them one by one).
  const chunkMeshes = new Set(buildingChunks.map((chunk) => chunk.mesh));
  mergeStaticMeshes(root, (mesh) => chunkMeshes.has(mesh));

  const segment = new THREE.Ray();
  const hit = new THREE.Vector3();
  return {
    bare,
    hasStands: standGroups.length > 0,
    hasFloodlights: lightsOnCourse >= 8,
    updateOcclusion: (camera, target) => {
      const distance = camera.distanceTo(target);
      segment.origin.copy(camera);
      segment.direction.subVectors(target, camera).normalize();
      for (const { mesh, box } of buildingChunks) {
        const blocking =
          box.containsPoint(camera) ||
          (segment.intersectBox(box, hit) !== null && hit.distanceTo(camera) < distance - 8);
        mesh.visible = !blocking;
      }
    },
  };
};

/**
 * Whether a scene point (x, z) lies on one of the venue's mapped track areas: its courses,
 * pockets and chutes. Used to find where a race really starts (CourseTrack.planStart).
 */
export const trackCoverage = (data: VenueScenery) => {
  const tracks = data.areas.filter((area) => area.k === "track-turf" || area.k === "track-dirt");
  const boxes = tracks.map((area) => {
    const xs = area.p.map(([x]) => x);
    const ys = area.p.map(([, y]) => y);
    return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  });
  return (x: number, z: number) => {
    const point: ScenePoint = [x, -z];
    return tracks.some((area, i) => {
      const [minX, maxX, minY, maxY] = boxes[i];
      if (x < minX || x > maxX || -z < minY || -z > maxY) return false;
      return inside(point, area.p) && !(area.holes ?? []).some((hole) => inside(point, hole));
    });
  };
};
