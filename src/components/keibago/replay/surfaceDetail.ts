import * as THREE from "three";

/**
 * Fine relief for the horse's coat and the jockey's kit. Both bodies are smooth blended
 * surfaces, which on their own shade like moulded plastic; this gives the light something to
 * catch. A coat gets the grain of short hair lying along the body, faint dapples and a sheen
 * that breaks up; cloth gets the soft folds of silks pulled across a crouched rider.
 *
 * The relief is worked out from where each point sits on the body at rest, so it stays put as
 * the body moves, and fades out before it is too fine for the screen to show.
 */

const NOISE = /* glsl */ `
  float detailHash(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float detailNoise(vec3 p) {
    vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    float a = mix(detailHash(i), detailHash(i + vec3(1.0, 0.0, 0.0)), f.x);
    float b = mix(detailHash(i + vec3(0.0, 1.0, 0.0)), detailHash(i + vec3(1.0, 1.0, 0.0)), f.x);
    float c = mix(detailHash(i + vec3(0.0, 0.0, 1.0)), detailHash(i + vec3(1.0, 0.0, 1.0)), f.x);
    float d = mix(detailHash(i + vec3(0.0, 1.0, 1.0)), detailHash(i + vec3(1.0, 1.0, 1.0)), f.x);
    return mix(mix(a, b, f.y), mix(c, d, f.y), f.z);
  }`;

/** Turns the shading normal by a height (metres) that varies over the surface. */
const BUMP = /* glsl */ `
  {
    vec3 detailPos = -vViewPosition;
    vec3 detailDx = dFdx(detailPos);
    vec3 detailDy = dFdy(detailPos);
    // Metres a pixel covers here: relief finer than that is left out.
    float detailPixel = max(length(detailDx), length(detailDy));
    float detailFade = smoothstep(0.45, 0.12, detailPixel * DETAIL_FREQUENCY);
    vec3 detailR1 = cross(normalize(detailDy), normal);
    vec3 detailR2 = cross(normal, normalize(detailDx));
    float detailDet = dot(normalize(detailDx), detailR1);
    vec2 detailSlope = vec2(dFdx(detailHeight), dFdy(detailHeight)) / max(detailPixel, 1e-5);
    vec3 detailGrad = sign(detailDet) * (detailSlope.x * detailR1 + detailSlope.y * detailR2);
    normal = normalize(abs(detailDet) * normal - detailGrad * detailFade);
  }`;

const apply = (
  material: THREE.MeshStandardMaterial,
  key: string,
  {
    colour,
    height,
    frequency,
    roughness = "",
  }: {
    /** GLSL run after the base colour is known; may change `diffuseColor`. */
    colour: string;
    /** GLSL declaring `float detailHeight` in metres. */
    height: string;
    /** Cycles per metre of the finest relief, for the fade. */
    frequency: number;
    /** GLSL that may change `roughnessFactor`. */
    roughness?: string;
  },
) => {
  const before = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    before.call(material, shader, renderer);
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", `#include <common>\nvarying vec3 vRest;`)
      .replace("#include <begin_vertex>", `#include <begin_vertex>\nvRest = position;`);
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        `#include <common>\nvarying vec3 vRest;\n#define DETAIL_FREQUENCY ${frequency.toFixed(1)}\n${NOISE}`,
      )
      .replace("#include <color_fragment>", `#include <color_fragment>\n${colour}`)
      .replace("#include <roughnessmap_fragment>", `#include <roughnessmap_fragment>\n${roughness}`)
      .replace(
        "#include <normal_fragment_maps>",
        `#include <normal_fragment_maps>\n${height}\n${BUMP}`,
      );
  };
  material.customProgramCacheKey = () => key;
  return material;
};

/** A horse's coat: hair grain along the body, dapples, a sheen that is not one smooth band. */
export const coatDetail = (material: THREE.MeshStandardMaterial) =>
  apply(material, "horse-coat-detail", {
    frequency: 70,
    colour: /* glsl */ `
      {
        // Dapples: paler rings over the barrel and quarters, as a fit horse in good coat shows.
        float dapple = detailNoise(vRest * vec3(11.0, 11.0, 9.0));
        float where = smoothstep(0.95, 1.3, vRest.y) * smoothstep(0.75, 0.2, abs(vRest.z + 0.15));
        diffuseColor.rgb *= 1.0 + 0.1 * where * smoothstep(0.45, 0.75, dapple);
        // The coat is never one flat tone.
        diffuseColor.rgb *= 0.95 + 0.1 * detailNoise(vRest * 4.0 + 9.0);
      }`,
    roughness: /* glsl */ `
      roughnessFactor *= mix(0.8, 1.3, detailNoise(vRest * vec3(38.0, 38.0, 9.0) + 3.0));`,
    height: /* glsl */ `
      // Short hair lying back along the body: long, fine streaks.
      float detailHeight = 0.0011 * detailNoise(vRest * vec3(140.0, 140.0, 26.0))
        + 0.0018 * detailNoise(vRest * vec3(46.0, 46.0, 12.0) + 5.0);`,
  });

/** The jockey's kit: soft folds across the silks and breeches (the atlas's first panels). */
export const clothDetail = (material: THREE.MeshStandardMaterial) =>
  apply(material, "jockey-cloth-detail", {
    frequency: 30,
    colour: "",
    height: /* glsl */ `
      // Folds run across the back and round the limbs, wandering; none on the cap, skin or boots.
      float detailCloth = step(vMapUv.x, 0.745);
      float detailWander = detailNoise(vRest * 7.0) * 5.0;
      float detailHeight = detailCloth * (
        0.0045 * sin(dot(vRest, vec3(13.0, 34.0, 21.0)) + detailWander)
        + 0.0025 * sin(dot(vRest, vec3(-31.0, 17.0, 44.0)) + detailWander * 1.7));`,
  });
