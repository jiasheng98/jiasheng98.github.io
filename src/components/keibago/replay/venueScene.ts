import * as THREE from "three";
import { HARROW_RIDGES, reliefMap } from "./surfaceEffects";
import { BANK_WIDTH, type CourseTrack, type StartChute } from "./track";
import { buildScenery, plainStand, setStandStyle } from "./venueScenery";
import { turfTint, venueLandmarks, type VenueLandmarks } from "./venueLandmarks";
import { addFinishDressing, type FinishCard } from "./finishDressing";
import { groundPhoto, photographed, variegate, type GroundPhoto } from "./groundShading";
import { plantTrees, type TreeSpot } from "./trees";
import { venueGroundUrl, type VenueScenery } from "./lib/courses/venueScenery";

/**
 * The racecourse around the track: sky and ground, the course surfaces (mown turf, harrowed
 * dirt), white rails on posts, ハロン棒 every 200 m, the finish post and line, a grandstand
 * along the home straight with Turf Vision across the infield, the venue's other courses, and
 * trees. Built from the same CourseTrack the horses run on, so everything sits on the real shape.
 */

export type SiblingCourse = { track: CourseTrack; surface: "turf" | "dirt" };

const PALETTE = {
  skyTop: "#6f9fd1",
  skyHorizon: "#dfe9ef",
  ground: "#6f8f45",
  infield: "#7a9c4c",
  // Bright, light-green JRA turf (野芝 overseeded with ryegrass) in two mowing shades.
  turfA: "#5f8a3c",
  turfB: "#71a046",
  // Off-white cushion sand, as the JRA and NAR tracks lay it (washed sea sand).
  dirt: "#cbb999",
  dirtDark: "#8a6644",
  rail: "#f5f5f2",
  standConcrete: "#d9d6cf",
  standGlass: "#5d7387",
  roof: "#eceae4",
  trunk: "#5b4330",
  leaf: "#3f6b33",
  leafLight: "#557f3b",
} as const;

// ---------------------------------------------------------------------------------------------
// Canvas textures

const canvasTexture = (
  size: [number, number],
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat = true,
) => {
  const [w, h] = size;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!, w, h);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 8;
  if (repeat) texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
};

const noise = (ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number, seed = 1) => {
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < (w * h) / 6; i += 1) {
    const shade = rand() > 0.5 ? 255 : 0;
    ctx.fillStyle = `rgba(${shade},${shade},${shade},${alpha * rand()})`;
    ctx.fillRect(rand() * w, rand() * h, 1 + rand() * 2, 1 + rand() * 2);
  }
};

/** Smooth tiling value noise, 0–1, on a `cells` × `cells` lattice over a `size` square. */
const valueNoise = (size: number, cells: number, seed: number) => {
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const lattice = Array.from({ length: cells * cells }, rand);
  const at = (i: number, j: number) =>
    lattice[((j + cells) % cells) * cells + ((i + cells) % cells)];
  const smooth = (t: number) => t * t * (3 - 2 * t);
  return (x: number, y: number) => {
    const fx = (x / size) * cells;
    const fy = (y / size) * cells;
    const i = Math.floor(fx);
    const j = Math.floor(fy);
    const tx = smooth(fx - i);
    const ty = smooth(fy - j);
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * tx;
    const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * tx;
    return top + (bottom - top) * ty;
  };
};

/**
 * Turf mown in bands across the course, light and dark, one pair per 20 m repeat at 2 cm a
 * texel: soft band edges, the blades' grain streaked the way the mower ran, greener and more
 * yellow patches, and sand-filled divots from earlier races.
 */
let turfCanvas: HTMLCanvasElement | null = null;
const drawTurf = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  // The canvas holds display (sRGB) values; three keeps its colours in linear light.
  const light = new THREE.Color(PALETTE.turfB).convertLinearToSRGB();
  const dark = new THREE.Color(PALETTE.turfA).convertLinearToSRGB();
  const patch = valueNoise(w, 12, 17);
  const tint = valueNoise(w, 5, 29);
  const edge = valueNoise(w, 16, 31);
  let s = 7;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const image = ctx.createImageData(w, h);
  const colour = new THREE.Color();
  for (let y = 0; y < h; y += 1) {
    // Grain streaked along the course: each texel follows the one before it in the row. The
    // first pass only warms the streak up, so the row's ends meet and it tiles.
    let streak = 0.5;
    for (let pass = 0; pass < 2; pass += 1) {
      for (let x = 0; x < w; x += 1) {
        streak = 0.82 * streak + 0.18 * rand();
        if (pass === 0) continue;
        // A dark band through the middle of the repeat, light either side, blended over
        // ~40 cm along a ragged mower line.
        const along = (x + (edge(x, y) - 0.5) * 14) / w;
        const band =
          THREE.MathUtils.smoothstep(Math.abs((((along % 1) + 1) % 1) - 0.5), 0.24, 0.26) * 2 - 1;
        colour.copy(dark).lerp(light, 0.5 + 0.5 * band);
        const shade = (0.9 + 0.2 * patch(x, y)) * (0.84 + 0.32 * streak) * (0.96 + 0.08 * rand());
        // Greener in places, drier and yellower in others.
        const dry = tint(x, y) - 0.5;
        const i = (y * w + x) * 4;
        image.data[i] = Math.min(255, colour.r * 255 * shade * (1 + 0.18 * dry));
        image.data[i + 1] = Math.min(255, colour.g * 255 * shade);
        image.data[i + 2] = Math.min(255, colour.b * 255 * shade * (1 - 0.2 * dry));
        image.data[i + 3] = 255;
      }
    }
  }
  ctx.putImageData(image, 0, 0);
  // Divots kicked out and filled with sand: small pale patches, some with torn edges.
  for (let k = 0; k < 70; k += 1) {
    const x = rand() * w;
    const y = rand() * h;
    const rx = 2 + rand() * 3;
    const ry = 1.5 + rand() * 2.2;
    const turn = rand() * Math.PI;
    const fill = 0.22 + rand() * 0.25;
    for (const dx of [-w, 0, w]) {
      for (const dy of [-h, 0, h]) {
        ctx.fillStyle = "rgba(40,52,24,0.16)";
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, rx + 1.2, ry + 1, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(196,172,128,${fill})`;
        ctx.beginPath();
        ctx.ellipse(x + dx, y + dy, rx, ry, turn, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
};
const turfTexture = () =>
  canvasTexture([1024, 1024], (ctx, w, h) => {
    // Drawn once a session; every course and replay copies it.
    if (!turfCanvas) {
      turfCanvas = document.createElement("canvas");
      turfCanvas.width = w;
      turfCanvas.height = h;
      drawTurf(turfCanvas.getContext("2d")!, w, h);
    }
    ctx.drawImage(turfCanvas, 0, 0);
  });

/**
 * Harrowed sand, one 20 m repeat at 2 cm a texel: ridges along the course lit on top and
 * shadowed in the furrows (the harrow's passes fading in and out), patches drier and damper,
 * a fine grain with the odd pebble, and lines of hoof prints from earlier races.
 */
let dirtCanvas: HTMLCanvasElement | null = null;
const drawDirt = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
  // The canvas holds display (sRGB) values; three keeps its colours in linear light.
  const sand = new THREE.Color(PALETTE.dirt).convertLinearToSRGB();
  const damp = valueNoise(w, 6, 5);
  const patch = valueNoise(w, 24, 9);
  const pass = valueNoise(w, 10, 13);
  const wobble = valueNoise(w, 5, 21);
  let s = 3;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const image = ctx.createImageData(w, h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const phase = (2 * Math.PI * HARROW_RIDGES * y) / h + (wobble(x, y) - 0.5) * 0.9;
      const ridge = 0.5 + 0.5 * Math.cos(phase);
      // The harrow's mark is plain in some passes and smoothed out in others.
      const depth = 0.35 + 0.65 * pass(x, y);
      let shade =
        (1 + (Math.pow(ridge, 1.6) - 0.45) * 0.22 * depth) *
        (0.93 + 0.12 * damp(x, y)) *
        (0.96 + 0.08 * patch(x, y)) *
        (0.93 + 0.14 * rand());
      const pebble = rand();
      if (pebble < 0.004) shade *= 1.22;
      else if (pebble < 0.007) shade *= 0.78;
      // Damp patches are a touch browner, dry ridge tops a touch paler.
      const warm = 1 + 0.04 * (damp(x, y) - 0.5);
      const i = (y * w + x) * 4;
      image.data[i] = Math.min(255, sand.r * 255 * shade * warm);
      image.data[i + 1] = Math.min(255, sand.g * 255 * shade);
      image.data[i + 2] = Math.min(255, sand.b * 255 * shade * (2 - warm));
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  // Hoof prints in lines along the course: a pressed dark cup with sand thrown up behind it.
  for (let line = 0; line < 70; line += 1) {
    let x = rand() * w;
    const y = rand() * h;
    const prints = 6 + Math.floor(rand() * 10);
    for (let k = 0; k < prints; k += 1) {
      x = (x + 60 + rand() * 70) % w;
      const py = y + (rand() - 0.5) * 14;
      for (const dx of [-w, 0, w]) {
        for (const dy of [-h, 0, h]) {
          ctx.fillStyle = "rgba(60,40,24,0.28)";
          ctx.beginPath();
          ctx.ellipse(x + dx, py + dy, 3.2, 2.6, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "rgba(255,244,224,0.22)";
          ctx.beginPath();
          ctx.ellipse(x + dx - 3.4, py + dy, 1.6, 3, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
};
const dirtTexture = () =>
  canvasTexture([1024, 1024], (ctx, w, h) => {
    // Drawn once a session; every course and replay copies it.
    if (!dirtCanvas) {
      dirtCanvas = document.createElement("canvas");
      dirtCanvas.width = w;
      dirtCanvas.height = h;
      drawDirt(dirtCanvas.getContext("2d")!, w, h);
    }
    ctx.drawImage(dirtCanvas, 0, 0);
  });

/** Rough grass: fine light and dark flecks and short strokes, as blades catch the light. */
const grassTexture = (color: string) =>
  canvasTexture([256, 256], (ctx, w, h) => {
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 0.14, 11);
    let s = 19;
    const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
    ctx.lineWidth = 1;
    for (let i = 0; i < 1800; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const light = rand() > 0.5;
      ctx.strokeStyle = light
        ? `rgba(214,232,150,${0.05 + rand() * 0.1})`
        : `rgba(20,40,10,${0.05 + rand() * 0.12})`;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (rand() - 0.5) * 3, y - 2 - rand() * 4);
      ctx.stroke();
    }
  });

/** ハロン棒: red and white bands with the distance to go in hundreds of metres. */
const poleTexture = (hundreds: number) =>
  canvasTexture(
    [64, 256],
    (ctx, w, h) => {
      for (let y = 0; y < h; y += 32) {
        ctx.fillStyle = (y / 32) % 2 ? "#d22f27" : "#ffffff";
        ctx.fillRect(0, y, w, 32);
      }
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, 64);
      ctx.fillStyle = "#111111";
      ctx.font = 'bold 44px "Space Grotesk", sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(hundreds), w / 2, 34);
    },
    false,
  );

// ---------------------------------------------------------------------------------------------

/**
 * Orientation whose local z points `outward` and y up (x follows), always a proper rotation:
 * on a clockwise course the direction of travel is the mirror of `cross(up, outward)`.
 */
const facing = (outward: THREE.Vector3) => {
  const up = new THREE.Vector3(0, 1, 0);
  const z = outward.clone().setY(0).normalize();
  const x = new THREE.Vector3().crossVectors(up, z).normalize();
  return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, up, z));
};

const standard = (color: string, roughness = 0.85) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

const shadowed = <T extends THREE.Object3D>(object: T, cast = false) => {
  object.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.receiveShadow = true;
      child.castShadow = cast;
    }
  });
  return object;
};

/** The sky dome and the skyline under it; atmosphere.ts colours both for the race's light. */
export type VenueSky = { dome: THREE.ShaderMaterial; hills: THREE.ShaderMaterial };

const SKY_NOISE = /* glsl */ `
  float skyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float skyNoise(vec2 p) {
    vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(skyHash(i), skyHash(i + vec2(1.0, 0.0)), f.x),
               mix(skyHash(i + vec2(0.0, 1.0)), skyHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  // Four octaves, written out with no loop. The sky and skyline shaders killed one phone's
  // graphics process as they compiled (Samsung Xclipse 940); the loop that rewrote its own
  // argument was the one thing in them no other shader of the scene had.
  float skyFbm(vec2 p) {
    vec2 q1 = p * 2.03 + vec2(17.0, 9.0);
    vec2 q2 = q1 * 2.03 + vec2(17.0, 9.0);
    vec2 q3 = q2 * 2.03 + vec2(17.0, 9.0);
    return 0.5 * skyNoise(p) + 0.25 * skyNoise(q1) + 0.125 * skyNoise(q2) + 0.0625 * skyNoise(q3);
  }`;

/**
 * A sky dome: blue overhead fading to a hazy horizon, the sun's disc and glow, clouds drifting
 * across (a few on a fine day, a full deck under 曇 and 雨), stars at night. The replay recolours
 * it for the race's weather and hour (atmosphere.ts) and lights the scene from it.
 */
const addSky = (
  scene: THREE.Scene,
  backdrop: VenueLandmarks["backdrop"],
  horizon: VenueScenery["horizon"] | null = null,
): VenueSky => {
  // The measured horizon, a texel per degree from north: the nearer hills' and the far ranges'
  // rise above the eye (24 steps to the degree) and the far ridge's own height (16 m steps).
  const measured = new Uint8Array(360 * 4);
  if (horizon) {
    for (let i = 0; i < 360; i += 1) {
      measured[i * 4] = Math.min(255, Math.round((horizon.near[i] ?? 0) * 24));
      measured[i * 4 + 1] = Math.min(255, Math.round((horizon.far[i] ?? 0) * 24));
      measured[i * 4 + 2] = Math.min(255, Math.round((horizon.peak[i] ?? 0) / 16));
      measured[i * 4 + 3] = 255;
    }
  }
  const profile = new THREE.DataTexture(measured, 360, 1, THREE.RGBAFormat);
  profile.wrapS = THREE.RepeatWrapping;
  profile.magFilter = profile.minFilter = THREE.LinearFilter;
  profile.needsUpdate = true;
  const geometry = new THREE.SphereGeometry(4000, 48, 24);
  const dome = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(PALETTE.skyTop) },
      horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      sunDirection: { value: new THREE.Vector3(0.4, 0.7, 0.3).normalize() },
      sunGlow: { value: new THREE.Color("#fff2d6") },
      cloudLit: { value: new THREE.Color("#ffffff") },
      cloudShade: { value: new THREE.Color("#9aa7b6") },
      ground: { value: new THREE.Color("#5d6b48") },
      cloudCover: { value: 0.3 },
      night: { value: 0 },
      time: { value: 0 },
    },
    vertexShader: `varying vec3 vDirection; void main() { vDirection = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 top; uniform vec3 horizon; uniform vec3 sunDirection; uniform vec3 sunGlow;
      uniform vec3 cloudLit; uniform vec3 cloudShade; uniform vec3 ground;
      uniform float cloudCover; uniform float night; uniform float time;
      varying vec3 vDirection;
      ${SKY_NOISE}
      float cloudAt(vec2 p, float threshold) {
        float n = skyFbm(p) * 0.78 + skyFbm(p * 2.9 + 31.0) * 0.22;
        return smoothstep(threshold, threshold + 0.2, n);
      }
      void main() {
        vec3 direction = normalize(vDirection);
        float up = max(direction.y, 0.0);
        vec3 colour = mix(horizon, top, pow(up, 0.5));
        float facing = max(dot(direction, sunDirection), 0.0);
        // The sun: a wide warm glow, a tight halo and the disc itself.
        colour += sunGlow * (pow(facing, 8.0) * 0.22 + pow(facing, 90.0) * 0.5);
        colour += sunGlow * smoothstep(0.99962, 0.99985, facing) * 9.0;
        // Stars, twinkling, thinning toward the horizon's glow.
        if (night > 0.5) {
          vec2 cell = direction.xz / (up + 0.25) * 150.0;
          float star = skyHash(floor(cell));
          float dotShape = 1.0 - smoothstep(0.1, 0.45, length(fract(cell) - 0.5));
          colour += vec3(0.9, 0.95, 1.0) * step(0.992, star) * dotShape * smoothstep(0.05, 0.4, up)
            * (0.55 + 0.45 * sin(time * 1.7 + star * 97.0));
        }
        if (direction.y > 0.0) {
          // Clouds on a flat deck far overhead, drifting with the wind.
          vec2 p = direction.xz / (direction.y + 0.1) * 1.25 + vec2(time * 0.0035, time * 0.0012);
          float threshold = mix(0.66, 0.2, cloudCover);
          float density = cloudAt(p, threshold);
          // Lit on the side towards the sun: thinner there means brighter.
          float towardSun = cloudAt(p + normalize(sunDirection.xz + 0.0001) * 0.07, threshold);
          float lit = clamp(1.0 - 0.9 * towardSun * density, 0.0, 1.0);
          vec3 cloud = mix(cloudShade, cloudLit, 0.25 + 0.75 * lit);
          // Silver lining where the sun shines through thin cloud.
          cloud += sunGlow * pow(facing, 24.0) * (1.0 - density) * 0.6;
          float fade = smoothstep(0.0, 0.16, direction.y);
          colour = mix(colour, mix(horizon, cloud, fade), density * mix(0.55, 1.0, fade));
        }
        colour = mix(colour, ground, 1.0 - smoothstep(-0.04, 0.0, direction.y));
        gl_FragColor = vec4(colour, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sky = new THREE.Mesh(geometry, dome);
  sky.renderOrder = -3;
  sky.frustumCulled = false;
  scene.add(sky);

  // The skyline: far ranges, nearer hills and the town's roofline, hazed toward the horizon's
  // colour; 富士山 where it shows.
  const radius = 3600;
  const fuji = backdrop.fuji === undefined ? null : THREE.MathUtils.degToRad(backdrop.fuji);
  const hills = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    transparent: true,
    depthWrite: false,
    fog: false,
    uniforms: {
      horizon: { value: new THREE.Color(PALETTE.skyHorizon) },
      tint: { value: new THREE.Color("#5f7a86") },
      near: { value: new THREE.Color("#4d6a4a") },
      relief: { value: backdrop.relief },
      urban: { value: backdrop.urban },
      profile: { value: profile },
      measured: { value: horizon ? 1 : 0 },
      ringRadius: { value: radius },
      // Map north is -z: the bearing's direction in the scene.
      fuji: {
        value:
          fuji === null
            ? new THREE.Vector3()
            : new THREE.Vector3(Math.sin(fuji), 1, -Math.cos(fuji)),
      },
      night: { value: 0 },
      glow: { value: new THREE.Color("#ffd9a0") },
    },
    vertexShader: `varying vec3 vPlace; void main() { vPlace = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      uniform vec3 horizon; uniform vec3 tint; uniform vec3 near; uniform vec3 fuji; uniform vec3 glow;
      uniform float relief; uniform float urban; uniform float night;
      uniform sampler2D profile; uniform float measured; uniform float ringRadius;
      varying vec3 vPlace;
      ${SKY_NOISE}
      void main() {
        vec2 around = normalize(vPlace.xz);
        float y = vPlace.y;
        // Far range, nearer hills, then the roofline of the town: each a ridge height in metres.
        float far = relief * (0.25 + 0.75 * skyFbm(around * 2.6 + 3.0)) * 520.0;
        float mid = relief * (0.2 + 0.8 * skyFbm(around * 6.5 + 11.0)) * 230.0 + 16.0;
        float bearing = atan(around.y, around.x);
        float snowLine = 0.0;
        if (measured > 0.5) {
          // The real skyline: the elevation model's sight lines, by compass bearing (north is -z).
          vec4 sight = texture2D(profile, vec2(atan(around.x, -around.y) / 6.2831853 + 0.5 / 360.0, 0.5));
          float peak = sight.b * 255.0 * 16.0;
          far = tan(radians(sight.g * 255.0 / 24.0)) * ringRadius;
          mid = tan(radians(sight.r * 255.0 / 24.0)) * ringRadius;
          // Snow on what stands above 2,600 m (富士山), down to that height on the ridge.
          snowLine = peak > 2600.0 ? far * 2600.0 / peak : 0.0;
        }
        float block = skyHash(vec2(floor(bearing * 260.0), 3.0));
        float cluster = smoothstep(0.35, 0.75, skyFbm(around * 9.0 + 40.0));
        float town = 14.0 + urban * (10.0 + cluster * (30.0 + 110.0 * block * block * block));
        vec4 colour = vec4(0.0);
        if (fuji.y > 0.5 && measured < 0.5) {
          // A broad cone with a snow cap, paler than the ranges in front of it.
          float off = acos(clamp(dot(around, normalize(fuji.xz)), -1.0, 1.0));
          float cone = 190.0 * pow(max(0.0, 1.0 - off / 0.16), 1.25);
          cone = min(cone, 172.0 + 6.0 * skyNoise(vec2(off * 180.0, 2.0)));
          if (y < cone) {
            float snow = smoothstep(96.0, 128.0, y + 14.0 * skyNoise(vec2(off * 120.0, 7.0)));
            colour = vec4(mix(mix(tint, horizon, 0.72), vec3(1.0), snow * 0.8), 0.9);
          }
        }
        if (y < far) {
          colour = vec4(mix(tint, horizon, 0.55), 1.0);
          if (snowLine > 0.0)
            colour.rgb = mix(colour.rgb, vec3(1.0),
              0.8 * smoothstep(snowLine, snowLine + 0.08 * far, y + 0.05 * far * skyNoise(around * 300.0)));
        }
        if (y < mid) colour = vec4(mix(near, horizon, 0.32), 1.0);
        if (y < town) {
          vec3 wall = mix(vec3(0.62, 0.64, 0.66), vec3(0.8, 0.79, 0.76), block);
          colour = vec4(mix(wall * mix(1.0, 0.16, night), horizon, 0.42), 1.0);
          // Lit windows after dark.
          vec2 pane = vec2(bearing * 2600.0, y / 3.4);
          float lit = step(0.72, skyHash(floor(pane))) * step(14.0, y) * night;
          colour.rgb += glow * lit * 0.9;
        }
        // Haze thickest at the foot of everything.
        colour.rgb = mix(colour.rgb, horizon, (1.0 - smoothstep(0.0, 60.0, y)) * 0.5);
        if (colour.a < 0.01) discard;
        gl_FragColor = colour;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  // Named for glHealth, which leaves it out on a GPU whose driver dies compiling it.
  hills.name = "skyline";
  const ring = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, 560, 96, 1, true).translate(0, 279, 0),
    hills,
  );
  ring.renderOrder = -2;
  ring.frustumCulled = false;
  scene.add(ring);
  return { dome, hills };
};

/** `wetness` 0 (良) to 1 (不良): wet dirt goes dark and glossy, wet turf a little darker. */
/** The venue being built: its sand's colour and its rail posts (set by buildVenue). */
const look = {
  sand: new THREE.Color(1, 1, 1),
  turf: new THREE.Color(1, 1, 1),
  railPosts: PALETTE.rail as string,
  /** The venue's ground from the air, when it has been photographed. */
  photo: null as GroundPhoto | null,
};

/** Grass ground: the aerial photograph where there is one, drawn grass elsewhere. */
const groundMaterial = (color: string, doubleSided = false) =>
  variegate(
    photographed(
      new THREE.MeshStandardMaterial({
        map: grassTexture(color),
        roughness: 1,
        ...(doubleSided ? { side: THREE.DoubleSide } : {}),
      }),
      look.photo,
    ),
  );

/** The sand's colour for how pale it is: dark, black-flecked 青森 sand to white silica. */
export const sandColour = (pale: number) =>
  new THREE.Color(0.8, 0.76, 0.7).lerp(new THREE.Color(1.16, 1.17, 1.2), pale);

export const surfaceMaterial = (surface: "turf" | "dirt", wetness = 0) => {
  // Relief: sand grains and clumps on dirt, tufts on turf, tiled every ~1.25 m.
  const normalMap = reliefMap(surface);
  normalMap.repeat.set(16, 16);
  const material = new THREE.MeshStandardMaterial({
    map: surface === "dirt" ? dirtTexture() : turfTexture(),
    normalMap,
    normalScale: new THREE.Vector2(surface === "dirt" ? 1.4 : 0.8, surface === "dirt" ? 1.4 : 0.8),
    color: (surface === "dirt" ? look.sand : look.turf)
      .clone()
      .multiplyScalar(1 - (surface === "dirt" ? 0.38 : 0.14) * wetness),
    roughness: (surface === "dirt" ? 0.97 : 0.9) - (surface === "dirt" ? 0.5 : 0.2) * wetness,
    side: THREE.DoubleSide,
  });
  return variegate(material, surface === "dirt" ? 0.45 : 0.6, {
    puddles: surface === "dirt" ? wetness : 0,
  });
};

/** Whether a scene point (x, z) is on the start chute, where the rails open for it. */
type Opening = (x: number, z: number) => boolean;

/**
 * White rail on posts every 3 m, `offset` from the inner rail line, with a gap wherever
 * `open` says a start chute crosses it.
 */
const addRail = (
  scene: THREE.Scene,
  track: CourseTrack,
  offset: number,
  height = 1.05,
  open: Opening | null = null,
) => {
  const material = standard(PALETTE.rail, 0.5);
  const isOpen = (u: number) => {
    if (!open) return false;
    const { position } = track.at(u, offset);
    return open(position.x, position.z);
  };
  if (!open) {
    const rail = new THREE.Mesh(track.rail(offset, height, 720), material);
    rail.castShadow = true;
    scene.add(rail);
  } else {
    // Runs of closed rail between the openings, sampled every 2 m round the lap.
    const step = 2;
    const n = Math.ceil(track.lapLength / step);
    const closed = Array.from({ length: n }, (_, i) => !isOpen(i * step));
    const first = closed.indexOf(false);
    if (first < 0) {
      const rail = new THREE.Mesh(track.rail(offset, height, 720), material);
      rail.castShadow = true;
      scene.add(rail);
    } else {
      let from = -1;
      for (let k = 1; k <= n; k += 1) {
        const i = first + k;
        const isClosed = k < n && closed[i % n];
        if (isClosed && from < 0) from = i;
        if (!isClosed && from >= 0) {
          if (i - from > 1) {
            const rail = new THREE.Mesh(
              track.railPiece(offset, height, from * step, (i - 1) * step),
              material,
            );
            rail.castShadow = true;
            scene.add(rail);
          }
          from = -1;
        }
      }
    }
  }
  const spacing = 3;
  const count = Math.floor(track.lapLength / spacing);
  const posts = new THREE.InstancedMesh(
    new THREE.BoxGeometry(0.08, height, 0.08),
    standard(look.railPosts, 0.5),
    count,
  );
  const matrix = new THREE.Matrix4();
  let placed = 0;
  for (let i = 0; i < count; i += 1) {
    if (isOpen(i * spacing)) continue;
    const { position } = track.at(i * spacing, offset);
    position.y = track.heightAt(i * spacing) + height / 2;
    matrix.makeTranslation(position.x, position.y, position.z);
    posts.setMatrixAt(placed, matrix);
    placed += 1;
  }
  posts.count = placed;
  posts.castShadow = true;
  scene.add(posts);
};

/**
 * The start chute (ポケット, 引き込み線, 芝スタート): its surface level with the course where
 * it joins, an embankment down to the ground, and rails along both sides where it runs
 * outside the course. Returns where the course's rails open for it.
 */
const addStartChute = (
  scene: THREE.Scene,
  track: CourseTrack,
  chute: StartChute,
  raceDistance: number,
  surface: "turf" | "dirt",
  wetness: number,
): Opening => {
  const inner = -0.6;
  const outer = track.width + 0.4;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const steps = Math.max(2, Math.ceil(chute.length / 2));
  const onCourse: boolean[] = [];
  for (let i = 0; i <= steps; i += 1) {
    const along = (i / steps) * chute.length;
    for (const offset of [inner, outer]) {
      const { position, y } = track.racePoint(along, raceDistance, offset);
      // Where the chute runs onto the race's course, it sinks under it: the course's own
      // surface takes over (a 芝スタート turns to dirt there).
      const { offset: fromRail } = track.groundNear(position.x, position.z);
      const on = fromRail > -0.6 && fromRail < track.width + 0.4;
      onCourse.push(on);
      positions.push(position.x, y + (on ? -0.3 : 0.05), position.z);
    }
    uvs.push(along / 20, inner / 20, along / 20, outer / 20);
    // Quads wholly on the course are left out; the rest draw over the mapped ground.
    const k = i * 2;
    if (i > 0 && !(onCourse[k - 2] && onCourse[k - 1] && onCourse[k] && onCourse[k + 1]))
      indices.push(k - 2, k - 1, k, k - 1, k + 1, k);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  // Drawn over the venue's mapped ground (venueScenery's areas pull forward by up to 12 units).
  const stripMaterial = surfaceMaterial(surface, wetness);
  stripMaterial.polygonOffset = true;
  stripMaterial.polygonOffsetUnits = -16;
  const strip = new THREE.Mesh(geometry, stripMaterial);
  strip.receiveShadow = true;
  scene.add(strip);

  // Embankment: grass sides from the chute's edges down to the plain, following the chute's
  // surface as it rides the terrain.
  const sideHeights = [inner, outer].map((offset) =>
    Array.from(
      { length: steps + 1 },
      (_, i) => track.racePoint((i / steps) * chute.length, raceDistance, offset).y,
    ),
  );
  if (Math.max(...sideHeights.flat()) > 0.2) {
    const bank = standard(PALETTE.ground, 1);
    bank.side = THREE.DoubleSide;
    [inner - 0.2, outer + 0.2].forEach((offset, side) => {
      const wall: number[] = [];
      const wallIndices: number[] = [];
      for (let i = 0; i <= steps; i += 1) {
        const { position } = track.racePoint((i / steps) * chute.length, raceDistance, offset);
        wall.push(
          position.x,
          sideHeights[side][i] + 0.05,
          position.z,
          position.x,
          -0.06,
          position.z,
        );
        const k = i * 2;
        if (i > 0) wallIndices.push(k - 2, k - 1, k, k - 1, k + 1, k);
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute("position", new THREE.Float32BufferAttribute(wall, 3));
      geometry.setIndex(wallIndices);
      geometry.computeVertexNormals();
      scene.add(new THREE.Mesh(geometry, bank));
    });
  }

  // Rails along the chute's sides, only where they run outside the course.
  const railMaterial = standard(PALETTE.rail, 0.5);
  for (const offset of [inner - 0.2, outer + 0.2]) {
    let run: THREE.Vector3[] = [];
    const flush = () => {
      if (run.length >= 2) {
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), run.length * 2, 0.08, 6, false),
          railMaterial,
        );
        tube.castShadow = true;
        scene.add(tube);
        const posts = run.filter((_, i) => i % 2 === 0);
        for (const p of posts) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.05, 0.08), railMaterial);
          post.position.set(p.x, p.y - 0.52, p.z);
          scene.add(post);
        }
      }
      run = [];
    };
    for (let along = 0; along <= chute.length; along += 1.5) {
      const { position, y } = track.racePoint(along, raceDistance, offset);
      const { offset: fromRail } = track.groundNear(position.x, position.z);
      if (fromRail > track.width + 1.2 || fromRail < -1.4) {
        run.push(new THREE.Vector3(position.x, y + 1.05, position.z));
      } else flush();
    }
    flush();
  }

  // The rails open across the chute, except right at the join where it is the course.
  const join = track.at(chute.joinU, 0).position;
  const heading = track.at(chute.joinU, 0).heading;
  const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
  const outward = track.outward(heading);
  return (x, z) => {
    const dx = x - join.x;
    const dz = z - join.z;
    const along = dx * forward.x + dz * forward.z;
    const across = dx * outward.x + dz * outward.z;
    return along < -1 && along > -chute.length - 1 && across > inner - 0.1 && across < outer + 0.1;
  };
};

const addCourse = (
  scene: THREE.Scene,
  track: CourseTrack,
  surface: "turf" | "dirt",
  {
    rails = true,
    banks = true,
    wetness = 0,
    open = null,
  }: { rails?: boolean; banks?: boolean; wetness?: number; open?: Opening | null } = {},
): THREE.MeshStandardMaterial => {
  const course = new THREE.Mesh(
    // A venue's other courses sit a touch proud so they draw over the race course's bank.
    track.ribbon(-0.6, track.width + 0.4, { segments: 720, raise: banks ? 0 : 0.06 }),
    surfaceMaterial(surface, wetness),
  );
  course.receiveShadow = true;
  scene.add(course);
  if (banks) {
    // Outside the outer rail the ground falls away from a raised stretch to the plain.
    scene.add(
      shadowed(
        new THREE.Mesh(
          track.ribbon(track.width + 0.4, track.width + BANK_WIDTH, { segments: 360 }),
          groundMaterial(PALETTE.ground, true),
        ),
      ),
    );
  }
  if (rails) {
    addRail(scene, track, -0.8, 1.05, open);
    addRail(scene, track, track.width + 0.6, 1.05, open);
  }
  return course.material;
};

/** ハロン棒 on the inner rail every 200 m before the finish, and the finish line. */
const addMarkers = (scene: THREE.Scene, track: CourseTrack, surface: "turf" | "dirt") => {
  const finish = track.finishU();
  for (let metres = 200; metres < track.lapLength - 50; metres += 200) {
    const u = finish - metres;
    const { position } = track.at(u, -2);
    const y = track.heightAt(u);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.12, 3.2, 12),
      new THREE.MeshStandardMaterial({ map: poleTexture(metres / 100), roughness: 0.6 }),
    );
    pole.position.set(position.x, y + 1.6, position.z);
    pole.castShadow = true;
    scene.add(pole);
  }

  // The line across the course (the board at the finish is finishDressing's horseshoe): wide enough to read from the broadcast camera, raised over the grown turf (the
  // dirt's sand cushion is only a few centimetres).
  const line = new THREE.Mesh(
    track.ribbon(-0.6, track.width + 0.4, {
      segments: 8,
      from: finish - 0.35,
      to: finish + 0.35,
      raise: surface === "turf" ? 0.19 : 0.05,
    }),
    new THREE.MeshBasicMaterial({
      // White paint, a shade under the brightness that blooms under floodlights.
      color: "#dedede",
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetUnits: -8,
    }),
  );
  scene.add(line);
};

/**
 * The grandstand along the outside of the home straight: stepped tiers full of spectators, a
 * glazed upper block and a cantilevered roof, facing the course.
 */
/**
 * Metres from `u` (up to `max`, stepping by `step`, negative to look back) before the course
 * turns more than ~7° from its heading 20 m into that run (the outline can kink right at the
 * finish post): how far the straight runs that way.
 */
const straightRun = (track: CourseTrack, u: number, step: number, max: number) => {
  const heading = track.at(u + Math.sign(step) * 20, 0).heading;
  for (let d = Math.abs(step); d <= max; d += Math.abs(step)) {
    const turn = track.at(u + Math.sign(step) * d, 0).heading - heading;
    if (Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn))) > 0.12) return d - Math.abs(step);
  }
  return max;
};

const addGrandstand = (scene: THREE.Scene, track: CourseTrack, night: boolean) => {
  const finish = track.finishU();
  // Along the home straight only: on a small oval (佐賀, 高知) a fixed 300 m would run the box
  // into the final bend, across the course and in front of the camera.
  const start = finish - Math.max(60, straightRun(track, finish, -10, 300));
  const end = finish + Math.max(30, straightRun(track, finish, 10, 90));
  // Real stands sit behind a broad apron; the broadcast camera works in front of them.
  const setback = track.width + 62;
  const depth = 46;
  const corners = [
    track.at(start, setback).position,
    track.at(end, setback).position,
    track.at(end, setback + depth).position,
    track.at(start, setback + depth).position,
  ];
  // Map metres are x east, y north: scene z is map -y.
  scene.add(
    plainStand(
      corners.map((corner) => [corner.x, -corner.z] as [number, number]),
      30,
      (x, z) => track.groundNear(x, z),
      night,
    ),
  );
  // Apron: the paved area between the outer rail and the stand.
  const apron = new THREE.Mesh(
    track.ribbon(track.width + 4, setback, { segments: 24, from: start, to: end, raise: 0.04 }),
    new THREE.MeshStandardMaterial({ color: "#c4c1ba", roughness: 0.95, side: THREE.DoubleSide }),
  );
  apron.receiveShadow = true;
  scene.add(apron);
};

/**
 * The big screen (ターフビジョン): across the infield facing the stand, or at 川崎 outside the
 * back straight, at the venue's size (venueLandmarks).
 */
const addTurfVision = (
  scene: THREE.Scene,
  track: CourseTrack,
  { width, height, place, at, heading }: VenueLandmarks["screen"],
  night: boolean,
  title: string,
) => {
  const group = new THREE.Group();
  // The picture: the venue's card until the replay puts its own live shot on it.
  const idle = canvasTexture(
    [1024, Math.max(64, Math.round((1024 * height) / width))],
    (ctx, w, h) => {
      const wash = ctx.createLinearGradient(0, 0, w, h);
      wash.addColorStop(0, "#0b2545");
      wash.addColorStop(1, "#134a7c");
      ctx.fillStyle = wash;
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      for (let x = -h; x < w; x += h * 0.9) {
        ctx.beginPath();
        ctx.moveTo(x, h);
        ctx.lineTo(x + h * 0.5, h);
        ctx.lineTo(x + h * 1.5, 0);
        ctx.lineTo(x + h, 0);
        ctx.fill();
      }
      ctx.fillStyle = "#ffffff";
      ctx.font = `bold ${Math.round(h * 0.46)}px "Space Grotesk", "Noto Sans JP", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(title, w / 2, h * 0.52, w * 0.9);
    },
    false,
  );
  const picture = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 0.6, height - 0.6),
    new THREE.MeshBasicMaterial({
      map: idle,
      color: new THREE.Color().setScalar(night ? 1.5 : 0.95),
    }),
  );
  const screen = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, 1),
    new THREE.MeshStandardMaterial({
      color: "#0d1620",
      emissive: "#1b3b5a",
      emissiveIntensity: night ? 1.4 : 0.6,
      roughness: 0.3,
    }),
  );
  const legs = 6;
  screen.position.y = legs + height / 2;
  group.add(screen);
  picture.position.set(0, legs + height / 2, 0.52);
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(width + 1.2, height + 1.2, 0.8),
    standard("#5d6368", 0.6),
  );
  frame.position.set(0, legs + height / 2, -0.5);
  group.add(frame);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.2, legs, 1.2), standard("#888888"));
    leg.position.set(side * width * 0.36, legs / 2, 0);
    group.add(leg);
  }
  if (at) {
    // Where the aerial photograph shows it, looking at the nearest stretch of the course (the
    // home straight) unless its heading is given.
    const [x, z] = [at[0], -at[1]];
    const near = track.groundNear(x, z);
    group.position.set(x, near.y, z);
    if (heading === undefined) group.quaternion.copy(facing(track.outwardAt(near.u)));
    else {
      const rad = THREE.MathUtils.degToRad(heading);
      group.quaternion.copy(facing(new THREE.Vector3(Math.sin(rad), 0, -Math.cos(rad))));
    }
  } else if (place === "backside") {
    // Behind the far side of the course: the far point of the lap from the finish, outside.
    const u = track.finishU() + track.lapLength / 2;
    const { position } = track.at(u, track.width + 25);
    group.position.set(position.x, 0, position.z);
    // Its face looks back across the course to the stand.
    group.quaternion.copy(facing(track.outwardAt(u).negate()));
  } else {
    const u = track.finishU() - 140;
    const inward = Math.min(90, track.radius * 0.7);
    const { position } = track.at(u, -inward);
    group.position.set(position.x, track.heightAt(u) * 0.3, position.z);
    group.quaternion.copy(facing(track.outwardAt(u)));
  }
  scene.add(shadowed(group, true));
  // The picture gives light, it takes no shadow.
  group.add(picture);
  return picture;
};

/**
 * Floodlight towers for night racing, spaced round the infield just inside the inner rail
 * (the broadcast camera works outside the course, so they never stand between it and the
 * field). Their lamps glow at night.
 */
const addFloodlights = (scene: THREE.Scene, track: CourseTrack, count: number, night: boolean) => {
  const pole = standard("#a7abaf", 0.5);
  const lamp = new THREE.MeshStandardMaterial({
    color: "#f4f6f8",
    emissive: "#fff6e0",
    emissiveIntensity: night ? 2.2 : 0.05,
    roughness: 0.3,
  });
  const height = 28;
  const poles = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.35, 0.6, height, 8).translate(0, height / 2, 0),
    pole,
    count,
  );
  const heads = new THREE.InstancedMesh(
    new THREE.BoxGeometry(5, 2.4, 0.6).translate(0, height + 1, 0),
    lamp,
    count,
  );
  for (let i = 0; i < count; i += 1) {
    const u = (i / count) * track.lapLength;
    const { position } = track.at(u, -9);
    const toward = track.outwardAt(u);
    const matrix = new THREE.Matrix4().compose(
      new THREE.Vector3(position.x, track.groundAt(u, -9), position.z),
      // The lamps face out over the course.
      facing(toward),
      new THREE.Vector3(1, 1, 1),
    );
    poles.setMatrixAt(i, matrix);
    heads.setMatrixAt(i, matrix);
  }
  poles.castShadow = true;
  scene.add(poles, heads);
};

const addTrees = (scene: THREE.Scene, track: CourseTrack) => {
  const count = Math.round(track.lapLength / 9);
  const finish = track.finishU();
  const spots: TreeSpot[] = [];
  for (let i = 0; i < count; i += 1) {
    const u = (i / count) * track.lapLength;
    // Keep the view to the stand clear.
    const fromFinish = (((finish - u) % track.lapLength) + track.lapLength) % track.lapLength;
    if (fromFinish < 320 || fromFinish > track.lapLength - 100) continue;
    // A belt of trees round the outside, two or three deep.
    const offset = track.width + BANK_WIDTH + 8 + ((i * 37) % 46);
    const { position } = track.at(u, offset);
    spots.push({ x: position.x, y: position.y, z: position.z, scale: 0.85 + ((i * 7) % 5) * 0.11 });
  }
  scene.add(plantTrees(spots));
};

export const buildVenue = (
  scene: THREE.Scene,
  track: CourseTrack,
  surface: "turf" | "dirt",
  siblings: SiblingCourse[],
  {
    wetness = 0,
    scenery = null,
    night = false,
    start = null,
    venue = null,
    card = null,
    photo = true,
    photoSide,
  }: {
    /** Whether to lay the venue's aerial photograph on the ground (left out on a weak device). */
    photo?: boolean;
    /** The photograph's longest side in pixels, when it should be taken smaller (a phone). */
    photoSide?: number;
    /** The venue's name, for its screen and floodlights (venueLandmarks). */
    venue?: string | null;
    /** The race's name, grade and date, for the boards at the finish. */
    card?: Omit<FinishCard, "venue"> | null;
    wetness?: number;
    scenery?: VenueScenery | null;
    night?: boolean;
    /** The race's start chute, when it starts off the course, and the chute's surface. */
    start?: { chute: StartChute; raceDistance: number; surface: "turf" | "dirt" } | null;
  } = {},
) => {
  const venueLook = venueLandmarks(venue);
  look.sand = sandColour(venueLook.sand);
  look.railPosts = venueLook.railPosts;
  const month = /\d{4}\D?(\d{1,2})\D?\d{1,2}/.exec(card?.raceDate ?? "");
  look.turf = new THREE.Color(...turfTint(venue, month ? Number(month[1]) : null));
  setStandStyle(venueLook.stand);
  const sky = addSky(scene, venueLook.backdrop, scenery?.horizon ?? null);
  const photoUrl = photo && venue && scenery?.ground ? venueGroundUrl(venue) : null;
  look.photo =
    photoUrl && scenery?.ground
      ? groundPhoto(photoUrl, scenery.ground.min, scenery.ground.max, scenery.ground.rim, photoSide)
      : null;

  const ground = new THREE.Mesh(new THREE.CircleGeometry(4000, 64), groundMaterial(PALETTE.ground));
  (ground.material.map as THREE.Texture).repeat.set(1000, 1000);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.1;
  ground.receiveShadow = true;
  scene.add(ground);

  if (track.closed) {
    // Inside the inner rail the ground falls from the course to the infield, a flat lawn.
    scene.add(
      shadowed(
        new THREE.Mesh(
          track.ribbon(-BANK_WIDTH, -0.6, { segments: 360 }),
          groundMaterial(PALETTE.infield, true),
        ),
      ),
    );
    const edge = new THREE.Shape();
    const samples = 240;
    for (let i = 0; i < samples; i += 1) {
      const { position } = track.at((i / samples) * track.lapLength, -BANK_WIDTH + 0.5);
      // Shapes are drawn in x/y; the mesh is turned flat, so map z to -y.
      if (i === 0) edge.moveTo(position.x, -position.z);
      else edge.lineTo(position.x, -position.z);
    }
    const lawnMaterial = groundMaterial(PALETTE.infield);
    const lawnTexture = lawnMaterial.map as THREE.Texture;
    lawnTexture.repeat.set(0.125, 0.125);
    const lawn = new THREE.Mesh(new THREE.ShapeGeometry(edge), lawnMaterial);
    lawn.rotation.x = -Math.PI / 2;
    // Under every mapped lawn and path, which lie on the ground itself.
    lawn.position.y = -0.06;
    lawn.receiveShadow = true;
    scene.add(lawn);
  }

  const chuteOpen = start
    ? addStartChute(scene, track, start.chute, start.raceDistance, start.surface, wetness)
    : null;
  // A jump race crosses from course to course: every rail is left open where its route does.
  const open: Opening | null = track.hasRoute()
    ? (x, z) => (chuteOpen?.(x, z) ?? false) || track.routeOpening(x, z)
    : chuteOpen;
  // The venue's other courses first, then the race's own on top.
  // Another course's rails stop where they would cross the racing surface. A layout of the
  // same surface shares ground with the race's (京都's 内回り and 外回り share the back
  // straight), so its rails also stop where they would double the race's own beside it.
  const nearRaceCourse =
    (margin: number): Opening =>
    (x, z) => {
      const { offset } = track.groundNear(x, z);
      return (offset > -margin && offset < track.width + margin) || (open?.(x, z) ?? false);
    };
  for (const sibling of siblings) {
    sibling.track.followTerrainOf(track);
    addCourse(scene, sibling.track, sibling.surface, {
      banks: false,
      wetness,
      open: nearRaceCourse(sibling.surface === surface ? 6 : 0.4),
    });
  }
  const courseMaterial = addCourse(scene, track, surface, { wetness, open });
  addMarkers(scene, track, surface);
  addFinishDressing(scene, track, { ...card, venue, night, surface });
  // The real venue from OpenStreetMap when it has been built; the generic one otherwise.
  const real = scenery
    ? buildScenery(scene, track, scenery, {
        night,
        photo: Boolean(look.photo),
        // The big screen is drawn by addTurfVision: a building mapped on its spot is the screen.
        clear: venueLook.screen.at ? [venueLook.screen.at] : [],
      })
    : null;
  let screen: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | null = null;
  if (track.closed) {
    if (!real?.hasStands) addGrandstand(scene, track, night);
    const landmarks = venueLandmarks(venue);
    screen = addTurfVision(
      scene,
      track,
      landmarks.screen,
      night,
      [venue ? `${venue}競馬場` : null, card?.raceName].filter(Boolean).join("　") || "KEIBA",
    );
    if (landmarks.floodlights && !real?.hasFloodlights)
      addFloodlights(scene, track, landmarks.floodlights, night);
  }
  if (!real) addTrees(scene, track);
  /** The race course's surface texture, for the grass grown over it; the sky, to recolour. */
  // The big screen stands close to the course: when it comes between the camera and the field
  // it is taken out of the picture, as the town's buildings are.
  const board = screen?.parent ?? null;
  const boardBox = board ? new THREE.Box3().setFromObject(board).expandByScalar(1) : null;
  const sight = new THREE.Ray();
  const hit = new THREE.Vector3();
  const updateOcclusion = (camera: THREE.Vector3, target: THREE.Vector3) => {
    real?.updateOcclusion(camera, target);
    if (!board || !boardBox) return;
    sight.origin.copy(camera);
    sight.direction.subVectors(target, camera).normalize();
    board.visible = !(
      boardBox.containsPoint(camera) ||
      (sight.intersectBox(boardBox, hit) !== null &&
        hit.distanceTo(camera) < camera.distanceTo(target))
    );
  };
  /** The big screen's picture, for the replay to show its live shot on. */
  return {
    courseMap: courseMaterial.map,
    sky,
    scenery: real,
    screen,
    updateOcclusion,
    /** The ground's aerial photograph, for the grass grown on it. */
    photo: look.photo,
    /** The race surface's own colour (this venue's sand or turf), for what grows and flies off it. */
    sand: (surface === "dirt" ? look.sand : look.turf).clone(),
  };
};
