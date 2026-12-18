import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Joins the still meshes under `root` that share a material into one mesh each.
 *
 * The venue is put together from thousands of small parts (a floodlight tower is 33 boxes, a
 * stand a few hundred), and every part is a draw call, twice with shadows. A phone's browser
 * cannot issue that many per frame. Joined, a venue of ~1,300 parts draws in about a hundred.
 *
 * Left as they are: instanced and skinned meshes, see-through materials (their draw order
 * matters), anything hidden (it is hidden because something shows it again later), meshes with
 * children, and whatever `keep` names (parts the scene goes on to move, hide or re-texture).
 */
export const mergeStaticMeshes = (
  root: THREE.Object3D,
  keep: (mesh: THREE.Mesh) => boolean = () => false,
) => {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const shown = (object: THREE.Object3D) => {
    for (let item: THREE.Object3D | null = object; item && item !== root; item = item.parent) {
      if (!item.visible) return false;
    }
    return true;
  };

  const buckets = new Map<string, THREE.Mesh[]>();
  const kept = new Set<THREE.BufferGeometry>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object === root) return;
    const mesh = object as THREE.Mesh;
    const geometry = mesh.geometry;
    const material = mesh.material;
    const attributes = Object.entries(geometry.attributes);
    const mergeable =
      !(mesh instanceof THREE.InstancedMesh) &&
      !(mesh instanceof THREE.SkinnedMesh) &&
      !Array.isArray(material) &&
      !material.transparent &&
      mesh.children.length === 0 &&
      Object.keys(geometry.morphAttributes).length === 0 &&
      attributes.every(([, attribute]) => attribute instanceof THREE.BufferAttribute) &&
      shown(mesh) &&
      mesh.matrixWorld.determinant() > 0 &&
      !keep(mesh);
    if (!mergeable) {
      kept.add(geometry);
      return;
    }
    const key = [
      (material as THREE.Material).uuid,
      mesh.castShadow,
      mesh.receiveShadow,
      mesh.renderOrder,
      mesh.layers.mask,
      Boolean(geometry.index),
      ...attributes
        .map(([name, attribute]) => `${name}${attribute.itemSize}${attribute.normalized}`)
        .sort(),
    ].join("|");
    const bucket = buckets.get(key);
    if (bucket) bucket.push(mesh);
    else buckets.set(key, [mesh]);
  });

  const spent = new Set<THREE.BufferGeometry>();
  const local = new THREE.Matrix4();
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const parts = meshes.map((mesh) => {
      const part = mesh.geometry.clone();
      part.applyMatrix4(local.multiplyMatrices(toRoot, mesh.matrixWorld));
      return part;
    });
    const geometry = mergeGeometries(parts, false);
    parts.forEach((part) => part.dispose());
    if (!geometry) continue;
    const [first] = meshes;
    const merged = new THREE.Mesh(geometry, first.material);
    merged.castShadow = first.castShadow;
    merged.receiveShadow = first.receiveShadow;
    merged.renderOrder = first.renderOrder;
    merged.layers.mask = first.layers.mask;
    for (const mesh of meshes) {
      spent.add(mesh.geometry);
      mesh.removeFromParent();
    }
    root.add(merged);
  }
  spent.forEach((geometry) => {
    if (!kept.has(geometry)) geometry.dispose();
  });
};
