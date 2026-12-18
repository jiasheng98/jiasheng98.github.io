import * as THREE from "three";

/**
 * Ground is never one colour. This breaks a flat surface up the way real grass and sand are:
 * broad patches tens of metres across, smaller ones inside them, a fine mottle, and drier,
 * yellower areas. It is worked out from where each point is in the world, so neighbouring
 * surfaces (the course, its banks, the infield, the grown turf over it) carry the same patches
 * across their joins.
 */
/**
 * `puddles` (the going's wetness, 0–1) adds standing water to a wet dirt track: in the low
 * patches the surface goes smooth and dark and mirrors the sky and the lights, more of them the
 * wetter the going. With `cut`, the surface is left out there instead, for the loose sand grown
 * over the course: the water shows through it.
 */
export const variegate = (
  material: THREE.MeshStandardMaterial,
  amount = 1,
  { puddles = 0, cut = false }: { puddles?: number; cut?: boolean } = {},
) => {
  const wet = puddles > 0.3;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec2 vVariegate;`)
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>\nvVariegate = (modelMatrix * vec4(transformed, 1.0)).xz;`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>
         varying vec2 vVariegate;
         float variegateHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
         float variegateNoise(vec2 p) {
           vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
           return mix(mix(variegateHash(i), variegateHash(i + vec2(1.0, 0.0)), f.x),
                      mix(variegateHash(i + vec2(0.0, 1.0)), variegateHash(i + vec2(1.0, 1.0)), f.x), f.y);
         }
         float puddleAt(vec2 p) {
           float low = variegateNoise(p / 6.5 + 50.0) * 0.6 + variegateNoise(p / 2.1 + 4.0) * 0.4;
           return smoothstep(${(0.72 - 0.26 * puddles).toFixed(3)}, ${(0.77 - 0.26 * puddles).toFixed(3)}, low);
         }`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         {
           float broad = variegateNoise(vVariegate / 64.0) * 0.65 + variegateNoise(vVariegate / 27.0 + 19.0) * 0.35;
           float medium = variegateNoise(vVariegate / 9.0 + 7.0);
           float mottle = variegateNoise(vVariegate / 1.7 + 3.0);
           float amount = ${amount.toFixed(3)};
           diffuseColor.rgb *= 1.0 + amount * ((broad - 0.5) * 0.36 + (medium - 0.5) * 0.16 + (mottle - 0.5) * 0.1);
           // Drier ground is yellower.
           diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(1.1, 1.02, 0.8),
             amount * 0.55 * smoothstep(0.52, 0.8, broad));
           ${wet && cut ? "if (puddleAt(vVariegate) > 0.35) discard;" : ""}
           ${wet && !cut ? "diffuseColor.rgb *= 1.0 - 0.45 * puddleAt(vVariegate);" : ""}
         }`,
      );
    if (wet && !cut) {
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <roughnessmap_fragment>",
          `#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor, 0.03, puddleAt(vVariegate));`,
        )
        .replace(
          "#include <normal_fragment_maps>",
          `#include <normal_fragment_maps>\nnormal = normalize(mix(normal, nonPerturbedNormal, puddleAt(vVariegate)));`,
        );
    }
  };
  material.customProgramCacheKey = () =>
    `${key.call(material)}|variegate-${amount}-${wet ? puddles.toFixed(2) : 0}-${cut}`;
  return material;
};

/**
 * The venue's ground as photographed from the air (国土地理院, baked by
 * scripts/build-venue-ground.ts): the infield as it is laid out, the paths, ponds, car parks and
 * fields round the course. Shared by every ground surface of a scene; it shows once loaded.
 */
export type GroundPhoto = {
  map: { value: THREE.Texture };
  on: { value: number };
  /** South-west corner (x, y north) and size, in local metres. */
  box: { value: THREE.Vector4 };
  /** The land's colour round the photograph's rim: the plain beyond it. */
  rim: { value: THREE.Color };
};

const photos = new Map<string, GroundPhoto>();

export const groundPhoto = (
  url: string,
  min: [number, number],
  max: [number, number],
  rim?: string,
  /**
   * The longest side to keep, in pixels. The photographs are about 4096 wide, 70 MB on the
   * graphics card; a phone takes it at half that, a quarter of the memory.
   */
  maxSide?: number,
): GroundPhoto => {
  const key = `${url}|${maxSide ?? ""}`;
  let photo = photos.get(key);
  if (!photo) {
    const texture = new THREE.Texture();
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 8;
    const loaded: GroundPhoto = {
      map: { value: texture },
      on: { value: 0 },
      box: { value: new THREE.Vector4(min[0], min[1], max[0] - min[0], max[1] - min[1]) },
      rim: { value: new THREE.Color(rim ?? "#6f8f45") },
    };
    new THREE.ImageLoader().load(
      url,
      (image) => {
        const longest = Math.max(image.naturalWidth, image.naturalHeight);
        if (maxSide && longest > maxSide) {
          const canvas = document.createElement("canvas");
          canvas.width = Math.round((image.naturalWidth * maxSide) / longest);
          canvas.height = Math.round((image.naturalHeight * maxSide) / longest);
          canvas.getContext("2d")?.drawImage(image, 0, 0, canvas.width, canvas.height);
          texture.image = canvas;
        } else {
          texture.image = image;
        }
        texture.needsUpdate = true;
        loaded.on.value = 1;
      },
      undefined,
      () => {
        /* no photograph: the drawn ground stays */
      },
    );
    photos.set(key, loaded);
    photo = loaded;
  }
  return photo;
};

/**
 * Shows the aerial photograph on a ground material wherever the surface lies inside it, fading
 * to the material's own grass at the photograph's edge. The material's texture stays as fine
 * grain over the photograph, which is half a metre to the pixel. Call before `variegate`, so
 * the photograph is not patched over.
 */
export const photographed = (material: THREE.MeshStandardMaterial, photo: GroundPhoto | null) => {
  if (!photo) return material;
  const before = material.onBeforeCompile;
  const key = material.customProgramCacheKey;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.uniforms.uPhoto = photo.map;
    shader.uniforms.uPhotoOn = photo.on;
    shader.uniforms.uPhotoBox = photo.box;
    shader.uniforms.uPhotoRim = photo.rim;
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec2 vPhoto;\nuniform vec4 uPhotoBox;`,
      )
      .replace(
        "#include <begin_vertex>",
        `#include <begin_vertex>
         {
           vec4 photoPlace = modelMatrix * vec4(transformed, 1.0);
           // Map north is scene -z.
           vPhoto = (vec2(photoPlace.x, -photoPlace.z) - uPhotoBox.xy) / uPhotoBox.zw;
         }`,
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec2 vPhoto;\nuniform sampler2D uPhoto;\nuniform float uPhotoOn;\nuniform vec3 uPhotoRim;`,
      )
      .replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         {
           vec2 photoEdge = min(vPhoto, 1.0 - vPhoto);
           float inPhoto = smoothstep(0.0, 0.05, min(photoEdge.x, photoEdge.y)) * uPhotoOn;
           #ifdef USE_MAP
             float grain = dot(sampledDiffuseColor.rgb, vec3(0.333));
             grain = clamp(grain / max(dot(textureLod(map, vMapUv, 8.0).rgb, vec3(0.333)), 0.01), 0.75, 1.25);
           #else
             float grain = 1.0;
           #endif
           vec3 photoColour = texture2D(uPhoto, clamp(vPhoto, 0.0, 1.0)).rgb;
           // Beyond the photograph the plain is the colour of the land at its rim.
           diffuseColor.rgb = mix(diffuseColor.rgb, uPhotoRim * grain, uPhotoOn);
           diffuseColor.rgb = mix(diffuseColor.rgb, photoColour * mix(1.0, grain, 0.7), inPhoto);
         }`,
      );
  };
  material.customProgramCacheKey = () => `${key.call(material)}|photo`;
  return material;
};
