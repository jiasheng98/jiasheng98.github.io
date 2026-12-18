import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Trees for the venue and the town round it: a trunk and a crown of several leafy masses, lit
 * from above and dark underneath, in a few shapes (a spreading keyaki, a rounder tree, a
 * narrow evergreen). Each shape is one geometry drawn many times.
 */

const seeded = (seed: number) => {
  let s = (Math.abs(Math.floor(seed)) % 2147483646) + 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
};

type Lobe = { at: [number, number, number]; size: [number, number, number] };

const crown = (lobes: Lobe[], seed: number, detail = 1) => {
  const rand = seeded(seed);
  const parts = lobes.map(({ at, size }) => {
    const lobe = mergeVertices(
      new THREE.IcosahedronGeometry(1, detail).deleteAttribute("uv"),
      1e-3,
    );
    const position = lobe.getAttribute("position") as THREE.BufferAttribute;
    const tone = 0.82 + rand() * 0.3;
    const colors = new Float32Array(position.count * 3);
    const phase = rand() * 10;
    for (let i = 0; i < position.count; i += 1) {
      const x = position.getX(i);
      const y = position.getY(i);
      const z = position.getZ(i);
      // Lumpy, like foliage: the surface pushed in and out.
      const bump =
        1 +
        0.16 * Math.sin(x * 5.1 + phase) * Math.sin(y * 4.3 + phase * 1.7) +
        0.1 * Math.sin(z * 7.3 + phase);
      position.setXYZ(
        i,
        at[0] + x * size[0] * bump,
        at[1] + y * size[1] * bump,
        at[2] + z * size[2] * bump,
      );
      // Sunlit on top, shaded underneath and inside the hollows.
      const shade = tone * (0.6 + 0.4 * (y * 0.5 + 0.5)) * (0.9 + 0.2 * (bump - 0.84));
      colors.set([shade, shade, shade], i * 3);
    }
    lobe.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    lobe.computeVertexNormals();
    return lobe;
  });
  const merged = mergeGeometries(parts, false)!;
  parts.forEach((part) => part.dispose());
  return merged;
};

export type TreeShape = {
  trunk: THREE.BufferGeometry;
  crown: THREE.BufferGeometry;
  /** The same tree in a few dozen triangles, for the hundreds that stand far from the course. */
  far: THREE.BufferGeometry;
};

let shapes: TreeShape[] | null = null;

/** The tree shapes, built once a session. About 9–11 m tall at scale 1. */
export const treeShapes = (): TreeShape[] => {
  if (shapes) return shapes;
  const trunk = (height: number, radius: number) =>
    new THREE.CylinderGeometry(radius * 0.6, radius, height, 6).translate(0, height / 2, 0);
  const built: Array<Omit<TreeShape, "far"> & { far: Lobe[] }> = [
    // Spreading: a wide, flat-topped crown on a tall trunk (keyaki, sakura).
    {
      trunk: trunk(4.6, 0.36),
      crown: crown(
        [
          { at: [0, 7.2, 0], size: [3.1, 2.3, 3.1] },
          { at: [2.3, 6.4, 0.6], size: [2.2, 1.7, 2.1] },
          { at: [-2.1, 6.5, -0.8], size: [2.3, 1.8, 2.2] },
          { at: [0.4, 6.3, 2.2], size: [2.1, 1.6, 2] },
          { at: [-0.5, 6.2, -2.3], size: [2, 1.6, 2.1] },
          { at: [0.3, 8.6, -0.2], size: [2, 1.5, 2] },
        ],
        11,
      ),
      far: [
        { at: [0, 7, 0], size: [4.2, 2.6, 4.2] },
        { at: [0.3, 8.5, -0.2], size: [2.2, 1.6, 2.2] },
      ],
    },
    // Rounded and dense.
    {
      trunk: trunk(3.4, 0.3),
      crown: crown(
        [
          { at: [0, 5.6, 0], size: [2.6, 2.9, 2.6] },
          { at: [1.5, 4.9, 0.9], size: [1.7, 1.8, 1.7] },
          { at: [-1.4, 5.1, -0.7], size: [1.8, 1.9, 1.7] },
          { at: [0.2, 7.3, 0.1], size: [1.7, 1.7, 1.7] },
        ],
        23,
      ),
      far: [{ at: [0, 5.8, 0], size: [3, 3.2, 3] }],
    },
    // Narrow evergreen.
    {
      trunk: trunk(2.6, 0.26),
      crown: crown(
        [
          { at: [0, 4.2, 0], size: [1.9, 2.4, 1.9] },
          { at: [0, 6.6, 0], size: [1.45, 2.3, 1.45] },
          { at: [0, 8.8, 0], size: [0.95, 2, 0.95] },
        ],
        37,
      ),
      far: [
        { at: [0, 4.4, 0], size: [1.9, 2.6, 1.9] },
        { at: [0, 7.6, 0], size: [1.3, 3, 1.3] },
      ],
    },
  ];
  shapes = built.map((shape, i) => ({ ...shape, far: crown(shape.far, 51 + i, 0) }));
  return shapes;
};

/** Leaf greens, from olive to deep evergreen; the crown's own shading multiplies them. */
export const LEAF_COLORS = ["#4d7a35", "#5f8c3d", "#44702f", "#6c9645", "#3b6230", "#57833a"];
export const EVERGREEN_COLORS = ["#2f5a33", "#37643a", "#2b5230"];

export type TreeSpot = {
  x: number;
  y: number;
  z: number;
  scale: number;
  /** Near enough the course to be seen closely: drawn in full, casting a shadow. */
  near?: boolean;
};

/** Trees are drawn in squares of this size, so only those in view (or in the sun's shadow box) cost anything. */
const PLOT = 420;

/** Draws trees at the given spots: instanced trunks and crowns per shape and plot of land. */
export const plantTrees = (spots: TreeSpot[]) => {
  const group = new THREE.Group();
  if (!spots.length) return group;
  const all = treeShapes();
  const trunkMaterial = new THREE.MeshStandardMaterial({ color: "#57412f", roughness: 0.95 });
  const crownMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 });
  const buckets = new Map<
    string,
    { shape: number; near: boolean; items: Array<{ spot: TreeSpot; index: number }> }
  >();
  spots.forEach((spot, index) => {
    // Mostly broadleaves, one in six an evergreen; the same spot always gets the same tree.
    const pick = Math.abs(Math.floor(spot.x * 7.3 + spot.z * 3.1)) % 6;
    const shape = pick === 0 ? 2 : pick % 2;
    const near = spot.near ?? true;
    const key = `${shape}|${near}|${Math.floor(spot.x / PLOT)}|${Math.floor(spot.z / PLOT)}`;
    if (!buckets.has(key)) buckets.set(key, { shape, near, items: [] });
    buckets.get(key)!.items.push({ spot, index });
  });
  const matrix = new THREE.Matrix4();
  const rotation = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const size = new THREE.Vector3();
  const colour = new THREE.Color();
  for (const { shape, near, items } of buckets.values()) {
    const trunks = new THREE.InstancedMesh(all[shape].trunk, trunkMaterial, items.length);
    const crowns = new THREE.InstancedMesh(
      near ? all[shape].crown : all[shape].far,
      crownMaterial,
      items.length,
    );
    items.forEach(({ spot, index }, i) => {
      const vary = (n: number) => Math.abs(Math.sin(index * 12.9898 + n * 78.233) * 43758.5453) % 1;
      rotation.setFromAxisAngle(up, vary(1) * Math.PI * 2);
      // Some taller, some broader.
      const girth = spot.scale * (0.85 + vary(2) * 0.35);
      size.set(girth, spot.scale * (0.85 + vary(3) * 0.4), girth);
      matrix.compose(new THREE.Vector3(spot.x, spot.y, spot.z), rotation, size);
      trunks.setMatrixAt(i, matrix);
      crowns.setMatrixAt(i, matrix);
      const palette = shape === 2 ? EVERGREEN_COLORS : LEAF_COLORS;
      colour
        .set(palette[Math.floor(vary(4) * palette.length)])
        .multiplyScalar(0.9 + vary(5) * 0.25);
      crowns.setColorAt(i, colour);
    });
    trunks.computeBoundingSphere();
    crowns.computeBoundingSphere();
    trunks.castShadow = near;
    crowns.castShadow = near;
    crowns.receiveShadow = true;
    group.add(trunks, crowns);
  }
  return group;
};
