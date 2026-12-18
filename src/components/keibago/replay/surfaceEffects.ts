import type { GroundPhoto } from "./groundShading";
import * as THREE from "three";
import { variegate } from "./groundShading";
import type { CourseTrack } from "./track";

/**
 * What the going does when horses run on it. Every hoof strike throws something up: sand and a
 * dust cloud on dirt, divots of grass and earth on turf. The course near the field is grown as
 * stacked shells (the usual fur technique): mown blades on turf, a loose sand cushion on dirt,
 * pressed flat where the horses run. Longer, fluffy grass grows in clumps on the banks either
 * side. Only the stretch around the leaders is grown, so it stays cheap.
 */

type Surface = "turf" | "dirt";

// ---------------------------------------------------------------------------------------------
// Relief maps for the course surfaces, from a noise height field.

const heightNoise = (size: number, seed: number, blobs: number, radius: [number, number]) => {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, size, size);
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < blobs; i += 1) {
    const r = radius[0] + rand() * (radius[1] - radius[0]);
    const x = rand() * size;
    const y = rand() * size;
    const shade = Math.round(rand() * 255);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    gradient.addColorStop(0, `rgba(${shade},${shade},${shade},0.55)`);
    gradient.addColorStop(1, `rgba(${shade},${shade},${shade},0)`);
    ctx.fillStyle = gradient;
    // Draw wrapped so the texture tiles.
    for (const dx of [-size, 0, size]) {
      for (const dy of [-size, 0, size]) {
        ctx.beginPath();
        ctx.arc(x + dx, y + dy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return ctx.getImageData(0, 0, size, size).data;
};

/**
 * Harrow ridges along a dirt course: this many across one 20 m repeat of the course texture,
 * one every 15.6 cm. The colour map, the relief and the sand cushion all line up on them.
 */
export const HARROW_RIDGES = 128;
/** Metres between harrow ridges. */
const HARROW_METRES = 20 / HARROW_RIDGES;

/** A tangent-space normal map from a tiling height field. */
export const reliefMap = (surface: Surface) => {
  const size = 256;
  const heights =
    surface === "dirt"
      ? heightNoise(size, 17, 2600, [1, 3.5]) // grains and small clumps
      : heightNoise(size, 23, 1400, [1.5, 5]); // tufts
  const data = new Uint8Array(size * size * 4);
  // The course repeats this every 1.25 m (16 to a 20 m repeat): dirt carries the harrow's
  // ridges across it, a whole number of them so it tiles.
  const ridges = surface === "dirt" ? HARROW_RIDGES / 16 : 0;
  const at = (x: number, y: number) =>
    heights[(((y + size) % size) * size + ((x + size) % size)) * 4] / 255 +
    (ridges ? 0.5 * Math.cos((2 * Math.PI * ridges * y) / size) : 0);
  const strength = surface === "dirt" ? 3.2 : 2;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * strength;
      const dy = (at(x, y + 1) - at(x, y - 1)) * strength;
      const length = Math.hypot(dx, dy, 1);
      const i = (y * size + x) * 4;
      data[i] = ((-dx / length) * 0.5 + 0.5) * 255;
      data[i + 1] = ((-dy / length) * 0.5 + 0.5) * 255;
      data[i + 2] = (1 / length) * 0.5 * 255 + 127;
      data[i + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
};

// ---------------------------------------------------------------------------------------------
// Particles: grains, divots and dust, pooled and drawn as world-sized points.

type ParticleKind = "grain" | "dust";

/**
 * A puff of dust: a soft cloud of overlapping blobs, ragged at the edge, white on black (the
 * red channel is its opacity). Each particle shows it at its own turn, so no two look alike.
 */
const puffTexture = () => {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, size, size);
  let s = 71;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.globalCompositeOperation = "lighter";
  for (let i = 0; i < 46; i += 1) {
    const angle = rand() * Math.PI * 2;
    const reach = Math.pow(rand(), 0.7) * size * 0.27;
    const x = size / 2 + Math.cos(angle) * reach;
    const y = size / 2 + Math.sin(angle) * reach;
    const r = size * (0.09 + rand() * 0.14);
    const gradient = ctx.createRadialGradient(x, y, 0, x, y, r);
    const strength = 0.1 + rand() * 0.16;
    gradient.addColorStop(0, `rgba(255,255,255,${strength})`);
    gradient.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  return texture;
};

class ParticlePool {
  readonly points: THREE.Points;
  private readonly capacity: number;
  private readonly position: Float32Array;
  private readonly color: Float32Array;
  private readonly alpha: Float32Array;
  private readonly size: Float32Array;
  private readonly turn: Float32Array;
  private readonly velocity: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly floor: Float32Array;
  private readonly growth: Float32Array;
  private readonly baseAlpha: Float32Array;
  private readonly spin: Float32Array;
  private next = 0;
  private readonly puff: THREE.Texture | null;
  readonly uniforms: {
    uScale: { value: number };
    uLight: { value: THREE.Color };
    uPuff: { value: THREE.Texture | null };
  };

  constructor(
    capacity: number,
    private readonly kind: ParticleKind,
  ) {
    this.capacity = capacity;
    this.position = new Float32Array(capacity * 3);
    this.color = new Float32Array(capacity * 3);
    this.alpha = new Float32Array(capacity);
    this.size = new Float32Array(capacity);
    this.turn = new Float32Array(capacity);
    this.velocity = new Float32Array(capacity * 3);
    this.life = new Float32Array(capacity);
    this.maxLife = new Float32Array(capacity);
    this.floor = new Float32Array(capacity);
    this.growth = new Float32Array(capacity);
    this.baseAlpha = new Float32Array(capacity);
    this.spin = new Float32Array(capacity);
    this.puff = kind === "dust" ? puffTexture() : null;
    this.uniforms = {
      uScale: { value: 600 },
      uLight: { value: new THREE.Color(1, 1, 1) },
      uPuff: { value: this.puff },
    };

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.position, 3));
    geometry.setAttribute("aColor", new THREE.BufferAttribute(this.color, 3));
    geometry.setAttribute("aAlpha", new THREE.BufferAttribute(this.alpha, 1));
    geometry.setAttribute("aSize", new THREE.BufferAttribute(this.size, 1));
    geometry.setAttribute("aTurn", new THREE.BufferAttribute(this.turn, 1));
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec3 aColor; attribute float aAlpha; attribute float aSize; attribute float aTurn;
        uniform float uScale; varying vec3 vColor; varying float vAlpha; varying vec2 vTurn;
        void main() {
          vColor = aColor; vAlpha = aAlpha; vTurn = vec2(cos(aTurn), sin(aTurn));
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = aAlpha > 0.0 ? aSize * uScale / max(0.1, -mv.z) : 0.0;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader:
        kind === "dust"
          ? /* glsl */ `
        uniform sampler2D uPuff; uniform vec3 uLight;
        varying vec3 vColor; varying float vAlpha; varying vec2 vTurn;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          vec2 uv = vec2(c.x * vTurn.x - c.y * vTurn.y, c.x * vTurn.y + c.y * vTurn.x) + 0.5;
          float opacity = texture2D(uPuff, uv).r * vAlpha;
          if (opacity < 0.004) discard;
          // Lit from above: the top of the cloud a little brighter than its underside.
          vec3 colour = vColor * uLight * (0.86 + 0.34 * (0.5 - gl_PointCoord.y));
          gl_FragColor = vec4(colour, opacity);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
          : /* glsl */ `
        uniform vec3 uLight; varying vec3 vColor; varying float vAlpha; varying vec2 vTurn;
        void main() {
          vec2 c = gl_PointCoord - 0.5;
          // A clod, not a disc: longer one way than the other, turned at random.
          vec2 q = vec2(c.x * vTurn.x - c.y * vTurn.y, c.x * vTurn.y + c.y * vTurn.x);
          float d = length(q * vec2(1.0, 1.55));
          if (d > 0.5) discard;
          vec3 colour = vColor * uLight * (0.8 + 0.4 * (0.5 - gl_PointCoord.y));
          gl_FragColor = vec4(colour, vAlpha * smoothstep(0.5, 0.36, d));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.points = new THREE.Points(geometry, material);
    this.points.frustumCulled = false;
    // Dust drifts over the kickback.
    this.points.renderOrder = kind === "dust" ? 3 : 2;
  }

  spawn(
    position: THREE.Vector3,
    velocity: THREE.Vector3,
    color: THREE.Color,
    size: number,
    life: number,
    alpha: number,
    growth = 0,
  ) {
    const i = this.next;
    this.next = (this.next + 1) % this.capacity;
    this.position.set([position.x, position.y, position.z], i * 3);
    this.velocity.set([velocity.x, velocity.y, velocity.z], i * 3);
    this.color.set([color.r, color.g, color.b], i * 3);
    this.size[i] = size;
    this.life[i] = life;
    this.maxLife[i] = life;
    this.floor[i] = position.y - 0.02;
    this.growth[i] = growth;
    this.baseAlpha[i] = alpha;
    // Dust fades in from nothing; a clod is there at once.
    this.alpha[i] = this.kind === "dust" ? 0.0001 : alpha;
    this.turn[i] = Math.random() * Math.PI * 2;
    this.spin[i] = (Math.random() - 0.5) * (this.kind === "dust" ? 0.9 : 14);
  }

  update(dt: number) {
    if (dt <= 0) return;
    const dust = this.kind === "dust";
    const gravity = dust ? 0.12 : -9.8;
    const drag = dust ? 1.9 : 0.5;
    for (let i = 0; i < this.capacity; i += 1) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.alpha[i] = 0;
        continue;
      }
      const k = i * 3;
      const damp = Math.exp(-drag * dt);
      this.velocity[k] *= damp;
      this.velocity[k + 2] *= damp;
      this.velocity[k + 1] = this.velocity[k + 1] * (dust ? damp : 1) + gravity * dt;
      this.position[k] += this.velocity[k] * dt;
      this.position[k + 1] += this.velocity[k + 1] * dt;
      this.position[k + 2] += this.velocity[k + 2] * dt;
      if (!dust && this.position[k + 1] < this.floor[i]) {
        // Landed: settle and fade quickly.
        this.position[k + 1] = this.floor[i];
        this.velocity[k] = this.velocity[k + 1] = this.velocity[k + 2] = 0;
        this.spin[i] = 0;
        this.life[i] = Math.min(this.life[i], 0.25);
      }
      const remaining = this.life[i] / this.maxLife[i];
      const age = this.maxLife[i] - this.life[i];
      this.size[i] += this.growth[i] * dt;
      this.turn[i] += this.spin[i] * dt;
      this.alpha[i] =
        this.baseAlpha[i] *
        Math.min(1, remaining * (dust ? 1.6 : 2.5)) *
        (dust ? Math.min(1, age / 0.14) : 1);
    }
    const geometry = this.points.geometry;
    for (const name of ["position", "aAlpha", "aSize", "aTurn"]) {
      (geometry.getAttribute(name) as THREE.BufferAttribute).needsUpdate = true;
    }
    (geometry.getAttribute("aColor") as THREE.BufferAttribute).needsUpdate = true;
  }

  clear() {
    this.life.fill(0);
    this.alpha.fill(0);
    (this.points.geometry.getAttribute("aAlpha") as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose() {
    this.points.geometry.dispose();
    (this.points.material as THREE.Material).dispose();
    this.puff?.dispose();
  }
}

// The kickback is the going itself: damp sand from under the cushion and the dry sand on top;
// on turf, clods of dark earth with a little torn grass.
const SAND = ["#a8977a", "#96866a", "#bfae8e", "#d3c4a8", "#b3a283"].map(
  (hex) => new THREE.Color(hex),
);
const TURF = ["#4b3a27", "#5a4731", "#3e3122", "#4f6b2a", "#6b8f3a"].map(
  (hex) => new THREE.Color(hex),
);
const DUST = { dirt: new THREE.Color("#e6dcc6"), turf: new THREE.Color("#b9b596") };
/** Water thrown up off a wet track. */
const SPRAY = new THREE.Color("#dfe6ea");

// ---------------------------------------------------------------------------------------------
// Grass and sand grown on the stretch around the field.
//
// The soft look follows Codrops' "fluffiest grass" (thebenezer/FluffyGrass, MIT): colour runs
// from a dark root to a tip whose shade wanders with a low-frequency world noise, and grass is
// not shaded per blade (every blade takes the ground's upward normal), so a clump reads as one
// soft mass that only the sun's shadow darkens.

const GROWN_AHEAD = 90;
const GROWN_BEHIND = 70;
const MAX_HORSES = 24;

/** A tiling texture of mostly-filled texels; `gaps` of them empty, the rest of random height. */
const strandNoise = (seed: number, gaps: number) => {
  const size = 256;
  const data = new Uint8Array(size * size * 4);
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < size * size; i += 1) {
    const value = rand() < gaps ? 0 : Math.pow(rand(), 0.6) * 255;
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = value;
    data[i * 4 + 3] = 255;
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
};

/** Smooth patches tens of metres across, for colour and wind that vary over the ground. */
const patchNoise = () => {
  const size = 128;
  const heights = heightNoise(size, 7, 260, [6, 24]);
  const texture = new THREE.DataTexture(new Uint8Array(heights), size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
};

/** World metres per repeat of the patch texture. */
const PATCH_METRES = 60;

type ShellLook = {
  layers: number;
  /** Top shell above the course, metres. */
  height: number;
  /** Strand texture repeats per metre. */
  tiling: number;
  /** Fraction of texels left empty, showing the ground beneath. */
  gaps: number;
  sway: number;
  /** Colour at the roots and the tips, as multiples of the course texture. */
  root: number;
  tip: number;
};

const SHELL_LOOK: Record<Surface, ShellLook> = {
  // Mown racing turf, ~16 cm.
  turf: { layers: 14, height: 0.16, tiling: 1.6, gaps: 0.12, sway: 0.03, root: 0.72, tip: 1.12 },
  // A loose cushion of sand on the dirt: fine grains a few centimetres deep, no sway.
  dirt: { layers: 6, height: 0.04, tiling: 3.2, gaps: 0.3, sway: 0, root: 0.86, tip: 1.06 },
};

/** Uniforms shared by the shells and the clumps. */
const sharedUniforms = () => ({
  uTime: { value: 0 },
  uHorses: { value: Array.from({ length: MAX_HORSES }, () => new THREE.Vector4()) },
  uPatch: { value: patchNoise() },
});
type SharedUniforms = ReturnType<typeof sharedUniforms>;

/**
 * Stacked shells over the course (the usual fur/grass technique): grass blades on turf, a sand
 * cushion on dirt. Pressed flat where the horses are.
 */
class CourseShells {
  private readonly group = new THREE.Group();
  private readonly materials: THREE.MeshStandardMaterial[] = [];
  private readonly look: ShellLook;
  private readonly height: number;
  private readonly strands: THREE.DataTexture;
  private centre = Number.NaN;

  constructor(
    scene: THREE.Scene,
    private readonly track: CourseTrack,
    surface: Surface,
    courseMap: THREE.Texture,
    uniforms: SharedUniforms,
    wetness: number,
    sand: THREE.Color,
  ) {
    scene.add(this.group);
    this.look = SHELL_LOOK[surface];
    // Wet sand packs down; wet turf lies a little flatter.
    this.height = this.look.height * (1 - (surface === "dirt" ? 0.6 : 0.2) * wetness);
    this.strands = strandNoise(surface === "dirt" ? 53 : 31, this.look.gaps);
    const map = courseMap.clone();
    map.needsUpdate = true;
    // The course ribbon repeats its texture every 20 m; the shells use metre UVs.
    map.repeat.set(1 / 20, 1 / 20);
    // The same darkening the course itself gets on a wet going.
    const tint = sand.clone().multiplyScalar(1 - (surface === "dirt" ? 0.38 : 0.14) * wetness);
    const { layers, tiling, sway, root, tip } = this.look;
    for (let k = 1; k <= layers; k += 1) {
      const layer = k / layers;
      const material = new THREE.MeshStandardMaterial({
        map,
        color: tint,
        roughness: surface === "dirt" ? 0.97 - 0.5 * wetness : 0.95,
        side: THREE.DoubleSide,
      });
      material.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uniforms, {
          uLayer: { value: layer },
          uStrands: { value: this.strands },
        });
        shader.vertexShader = shader.vertexShader
          .replace(
            "#include <common>",
            `#include <common>
             uniform float uTime; uniform float uLayer; uniform vec4 uHorses[${MAX_HORSES}];
             varying vec2 vStrandUv; varying vec2 vGround; varying float vAcross;`,
          )
          .replace(
            "#include <begin_vertex>",
            `#include <begin_vertex>
             vec4 shellWorld = modelMatrix * vec4(transformed, 1.0);
             float press = 0.0;
             for (int i = 0; i < ${MAX_HORSES}; i++) {
               vec4 horse = uHorses[i];
               if (horse.w < 0.5) continue;
               press = max(press, smoothstep(1.7, 0.35, distance(shellWorld.xz, horse.xz)));
             }
             float sway = sin(uTime * 1.6 + shellWorld.x * 0.35 + shellWorld.z * 0.27);
             transformed.x += sway * ${sway.toFixed(3)} * uLayer * uLayer;
             transformed.y -= press * uLayer * ${this.height.toFixed(3)} * 0.85;
             vStrandUv = uv * ${tiling.toFixed(2)};
             vAcross = uv.y;
             vGround = shellWorld.xz / ${PATCH_METRES.toFixed(1)};`,
          );
        shader.fragmentShader = shader.fragmentShader
          .replace(
            "#include <common>",
            `#include <common>
             uniform sampler2D uStrands; uniform sampler2D uPatch; uniform float uLayer;
             varying vec2 vStrandUv; varying vec2 vGround; varying float vAcross;`,
          )
          .replace(
            "#include <map_fragment>",
            `#include <map_fragment>
             float strand = texture2D(uStrands, vStrandUv).r;
             ${
               // The sand stands up in the harrow's ridges and thins out in the furrows.
               surface === "dirt"
                 ? `strand *= mix(0.45, 1.0, 0.5 + 0.5 * cos(6.2831853 * vAcross / ${HARROW_METRES.toFixed(5)}));`
                 : ""
             }
             if (strand < uLayer * 0.9 + 0.06) discard;
             // Dark at the roots, light at the tips, the tips' shade wandering across the ground.
             diffuseColor.rgb *= mix(${root.toFixed(2)}, ${tip.toFixed(2)}, uLayer);`,
          );
      };
      material.customProgramCacheKey = () => `${surface}-shell-${k}`;
      // The same patches as the course under it, so the grown stretch does not stand out.
      variegate(material, surface === "dirt" ? 0.45 : 0.6, {
        puddles: surface === "dirt" ? wetness : 0,
        cut: true,
      });
      this.materials.push(material);
    }
  }

  /** Grows the shells on the stretch around `u`, rebuilding only when the field has moved on. */
  follow(u: number) {
    if (Number.isFinite(this.centre) && Math.abs(u - this.centre) < 25) return;
    this.centre = u;
    for (const child of [...this.group.children]) {
      (child as THREE.Mesh).geometry.dispose();
      this.group.remove(child);
    }
    const from = u - GROWN_BEHIND;
    const to = u + GROWN_AHEAD;
    this.materials.forEach((material, index) => {
      const layer = (index + 1) / this.materials.length;
      const mesh = new THREE.Mesh(
        this.track.ribbon(-0.5, this.track.width + 0.3, {
          segments: 80,
          from,
          to,
          raise: 0.01 + layer * this.height,
          uvMetres: 1,
        }),
        material,
      );
      mesh.receiveShadow = true;
      this.group.add(mesh);
    });
  }

  dispose() {
    for (const child of this.group.children) (child as THREE.Mesh).geometry.dispose();
    for (const material of this.materials) material.dispose();
    this.strands.dispose();
  }
}

/** Blades drawn white on black: the clump cards' alpha. */
const bladeCard = () => {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, 128, 128);
  let s = 11;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  ctx.fillStyle = "#fff";
  for (let i = 0; i < 26; i += 1) {
    // A tapered, slightly curved blade from the bottom edge.
    const x = 6 + rand() * 116;
    const top = 6 + rand() * 60;
    const lean = (rand() - 0.5) * 34;
    const width = 2.5 + rand() * 3;
    ctx.beginPath();
    ctx.moveTo(x - width, 128);
    ctx.quadraticCurveTo(x - width * 0.6, (128 + top) / 2, x + lean, top);
    ctx.quadraticCurveTo(x + width * 0.6, (128 + top) / 2, x + width, 128);
    ctx.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  return texture;
};

/** Three cards crossed at 60°, uv.y 0 at the roots and 1 at the tips. */
const clumpGeometry = () => {
  const cards = [0, 1, 2].map((i) => {
    const card = new THREE.PlaneGeometry(0.7, 0.38);
    card.translate(0, 0.19, 0);
    card.rotateY((i * Math.PI) / 3);
    return card;
  });
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (const card of cards) {
    const offset = positions.length / 3;
    positions.push(...(card.attributes.position.array as Float32Array));
    uvs.push(...(card.attributes.uv.array as Float32Array));
    indices.push(...Array.from(card.index!.array, (index) => index + offset));
    card.dispose();
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
  // Every card faces up: lit like the ground beneath it, so the clump reads as one soft mass.
  geometry.setAttribute(
    "normal",
    new THREE.Float32BufferAttribute(
      Array.from({ length: positions.length / 3 }, () => [0, 1, 0]).flat(),
      3,
    ),
  );
  geometry.setIndex(indices);
  return geometry;
};

/** Grid cell for keeping bank grass off the venue's other courses, metres. */
const CELL = 2;
const cellKey = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

/** Cells covered by these courses' running surfaces (rails included). */
const coveredCells = (courses: CourseTrack[]) => {
  const cells = new Set<string>();
  for (const course of courses) {
    for (let u = 0; u < course.lapLength; u += 1) {
      for (let offset = -1.5; offset <= course.width + 1.5; offset += 1) {
        const { position } = course.at(u, offset);
        cells.add(cellKey(position.x, position.z));
      }
    }
  }
  return cells;
};

/** Clumps per square metre on the banks. */
const CLUMP_DENSITY = 5;
/** Grown from this far off each rail out to BANK_REACH. */
const BANK_FROM = 1.3;
const BANK_REACH = 9;

/**
 * Longer, fluffy grass in instanced clumps on the banks either side of the course, swaying in
 * the wind, grown around the field like the shells.
 */
class BankGrass {
  private readonly mesh: THREE.InstancedMesh;
  private readonly alpha = bladeCard();
  private readonly covered: Set<string>;
  private centre = Number.NaN;
  private readonly random = (() => {
    let s = 4242;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  })();

  constructor(
    scene: THREE.Scene,
    private readonly track: CourseTrack,
    uniforms: SharedUniforms,
    /** The venue's other courses, kept clear of grass. */
    others: CourseTrack[],
    /** Paving, water and buildings (venueScenery), kept clear too. */
    bare: ((x: number, z: number) => boolean) | null,
    /**
     * The ground's aerial photograph: grass grows only where the photograph is green, in the
     * photograph's own green.
     */
    photo: GroundPhoto | null,
  ) {
    this.covered = coveredCells(others);
    if (bare) {
      // Looked up once for the strips the grass grows on, not for every clump as it is planted.
      for (let u = 0; u < track.lapLength; u += CELL) {
        for (let across = BANK_FROM; across <= BANK_REACH + CELL; across += CELL) {
          for (const offset of [track.width + 0.6 + across, -0.8 - across]) {
            const { position } = track.at(u, offset);
            if (bare(position.x, position.z)) this.covered.add(cellKey(position.x, position.z));
          }
        }
      }
    }
    const material = new THREE.MeshStandardMaterial({
      alphaMap: this.alpha,
      alphaTest: 0.5,
      roughness: 1,
      side: THREE.DoubleSide,
    });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms, {
        uRoot: { value: new THREE.Color("#5b7d36") },
        uTipA: { value: new THREE.Color("#8fb85a") },
        uTipB: { value: new THREE.Color("#6a9440") },
        uPhoto: photo?.map ?? { value: null },
        uPhotoOn: photo?.on ?? { value: 0 },
        uPhotoBox: photo?.box ?? { value: new THREE.Vector4(0, 0, 1, 1) },
      });
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
           uniform float uTime; uniform sampler2D uPatch;
           uniform sampler2D uPhoto; uniform float uPhotoOn; uniform vec4 uPhotoBox;
           varying float vBladeHeight; varying float vPatch; varying vec4 vGround;`,
        )
        .replace(
          "#include <project_vertex>",
          `vec4 mvPosition = vec4(transformed, 1.0);
           #ifdef USE_INSTANCING
             mvPosition = instanceMatrix * mvPosition;
           #endif
           vec4 clumpWorld = modelMatrix * mvPosition;
           // What the photograph shows at the clump's root: its colour, and whether it is grass.
           vGround = vec4(0.0);
           #ifdef USE_INSTANCING
             if (uPhotoOn > 0.5) {
               vec4 root = modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
               vec2 photoUv = (vec2(root.x, -root.z) - uPhotoBox.xy) / uPhotoBox.zw;
               if (photoUv.x > 0.0 && photoUv.x < 1.0 && photoUv.y > 0.0 && photoUv.y < 1.0) {
                 vec3 seen = texture2D(uPhoto, photoUv).rgb;
                 float grass = step(seen.r * 1.1, seen.g) * step(seen.b * 1.2, seen.g);
                 vGround = vec4(seen, 1.0);
                 // Not grass there: the clump is folded away.
                 if (grass < 0.5) mvPosition.xyz = (instanceMatrix * vec4(0.0, -2.0, 0.0, 1.0)).xyz, clumpWorld = modelMatrix * mvPosition;
               }
             }
           #endif
           vec2 ground = clumpWorld.xz / ${PATCH_METRES.toFixed(1)};
           vPatch = texture2D(uPatch, ground).r;
           vBladeHeight = uv.y;
           // Gusts roll across the field: a wave in the wind direction, broken up by the patches.
           float gust = texture2D(uPatch, ground * 0.7 + vec2(uTime * 0.012, uTime * 0.006)).r;
           float wave = sin(uTime * 1.9 + dot(clumpWorld.xz, vec2(0.32, 0.18)) + gust * 7.0);
           float bend = (0.05 + 0.09 * gust) * (0.6 + 0.4 * wave) * uv.y * uv.y;
           clumpWorld.xz += vec2(0.85, 0.53) * bend;
           clumpWorld.y -= bend * 0.35;
           mvPosition = viewMatrix * clumpWorld;
           gl_Position = projectionMatrix * mvPosition;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
           uniform vec3 uRoot; uniform vec3 uTipA; uniform vec3 uTipB;
           varying float vBladeHeight; varying float vPatch; varying vec4 vGround;`,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
           vec3 tipColour = mix(uTipB, uTipA, vPatch);
           diffuseColor.rgb = mix(uRoot, tipColour, smoothstep(0.0, 0.85, vBladeHeight));
           // On photographed ground the clump is that ground's green, lighter at the tips.
           diffuseColor.rgb = mix(diffuseColor.rgb,
             vGround.rgb * mix(0.85, 1.3, smoothstep(0.0, 0.85, vBladeHeight)), vGround.a * 0.8);`,
        )
        .replace(
          "#include <normal_fragment_begin>",
          // Both faces of every card take the ground's upward normal (three flips back faces).
          `#include <normal_fragment_begin>
           normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
           nonPerturbedNormal = normal;`,
        );
    };
    material.customProgramCacheKey = () => "bank-grass";
    const area = (GROWN_AHEAD + GROWN_BEHIND) * (BANK_REACH - BANK_FROM) * (track.closed ? 2 : 1);
    this.mesh = new THREE.InstancedMesh(
      clumpGeometry(),
      material,
      Math.round(area * CLUMP_DENSITY),
    );
    this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  follow(u: number) {
    if (Number.isFinite(this.centre) && Math.abs(u - this.centre) < 25) return;
    this.centre = u;
    const r = this.random;
    const matrix = new THREE.Matrix4();
    const rotation = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    const reach = BANK_REACH - BANK_FROM;
    for (let i = 0; i < this.mesh.count; i += 1) {
      const along = u - GROWN_BEHIND + r() * (GROWN_AHEAD + GROWN_BEHIND);
      // Outside the outer rail, or (on an oval) inside the inner one.
      const outside = !this.track.closed || r() < 0.5;
      const across = BANK_FROM + Math.pow(r(), 0.8) * reach;
      const offset = outside ? this.track.width + 0.6 + across : -0.8 - across;
      const { position } = this.track.at(along, offset);
      rotation.setFromAxisAngle(up, r() * Math.PI * 2);
      const width = 0.75 + r() * 0.6;
      // On another course there is no grass: the clump is shrunk to nothing.
      if (this.covered.has(cellKey(position.x, position.z))) scale.setScalar(0);
      else scale.set(width, 0.65 + r() * 0.9, width);
      matrix.compose(position, rotation, scale);
      this.mesh.setMatrixAt(i, matrix);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.alpha.dispose();
  }
}

// ---------------------------------------------------------------------------------------------

export class SurfaceEffects {
  private readonly grains = new ParticlePool(4200, "grain");
  private readonly dust = new ParticlePool(1500, "dust");
  private readonly uniforms = sharedUniforms();
  private readonly shells: CourseShells | null;
  private readonly bank: BankGrass;
  private readonly random = (() => {
    let s = 97;
    return () => (s = (s * 16807) % 2147483647) / 2147483647;
  })();
  private strikeCount = 0;

  constructor(
    scene: THREE.Scene,
    track: CourseTrack,
    private readonly surface: Surface,
    courseMap?: THREE.Texture,
    /** 0 dry (良) to 1 waterlogged (不良): darker, heavier kickback and less dust. */
    private readonly wetness = 0,
    /** The venue's other courses, where the banks' grass must not grow. */
    others: CourseTrack[] = [],
    /** Paving, water and buildings, where it must not grow either. */
    bare: ((x: number, z: number) => boolean) | null = null,
    /** The venue's sand colour (venueScene's sandColour): the kickback is the same sand. */
    private readonly sand = new THREE.Color(1, 1, 1),
    /** The ground's aerial photograph, when the venue has one (venueScene). */
    photo: GroundPhoto | null = null,
  ) {
    scene.add(this.grains.points, this.dust.points);
    this.shells = courseMap
      ? new CourseShells(scene, track, surface, courseMap, this.uniforms, wetness, sand)
      : null;
    this.bank = new BankGrass(scene, track, this.uniforms, others, bare, photo);
  }

  /** The light the kickback and dust are seen in: white in full sun, dim and cool at night. */
  setLight(light: THREE.Color) {
    this.grains.uniforms.uLight.value.copy(light);
    this.dust.uniforms.uLight.value.copy(light);
  }

  /** A hoof landed at `position` on a horse heading `heading`, at relative pace `pace`. */
  strike(position: THREE.Vector3, heading: number, pace: number) {
    const r = this.random;
    const back = new THREE.Vector3(-Math.sin(heading), 0, -Math.cos(heading));
    const side = new THREE.Vector3(back.z, 0, -back.x);
    const power = Math.min(1.4, Math.max(0.4, pace));
    const dirt = this.surface === "dirt";
    const palette = dirt ? SAND : TURF;
    const wet = this.wetness;
    // Sand flies from every strike; turf gives up a few clods, more when it is soft.
    const count = Math.round((dirt ? 16 : 5 + 4 * wet) * power);
    for (let i = 0; i < count; i += 1) {
      // Thrown back and up off the hoof in a fan, a few pieces much higher than the rest.
      const high = r() < 0.18 ? 1.7 : 1;
      const velocity = back
        .clone()
        .multiplyScalar((1.6 + r() * 4.4) * power)
        .addScaledVector(side, (r() - 0.5) * 2.2)
        .setY(((dirt ? 1.6 : 1.5) + r() * (dirt ? 3 : 2.6) * power) * high);
      const shade = palette[Math.floor(r() * palette.length)];
      this.grains.spawn(
        position.clone().addScaledVector(side, (r() - 0.5) * 0.12),
        velocity,
        dirt
          ? shade
              .clone()
              .multiply(this.sand)
              .multiplyScalar(1 - 0.4 * wet)
          : wet
            ? shade.clone().multiplyScalar(1 - 0.4 * wet)
            : shade,
        (dirt ? 0.022 + r() * r() * 0.05 : 0.03 + r() * r() * 0.07) * (1 + 0.5 * wet),
        0.8 + r() * 0.6,
        1,
      );
    }
    this.strikeCount += 1;
    const origin = position
      .clone()
      .addScaledVector(back, 0.25)
      .setY(position.y + 0.12);
    // Dust: every strike on dry dirt; turf throws clods, not dust. A wet track throws none.
    if (dirt && r() >= wet * 1.4) {
      // A low cloud that rolls out behind the hoof and thins as it spreads.
      this.dust.spawn(
        origin,
        back
          .clone()
          .multiplyScalar(0.9 + r() * 1.3)
          .addScaledVector(side, (r() - 0.5) * 0.7)
          .setY(0.3 + r() * 0.45),
        dirt ? DUST.dirt.clone().multiply(this.sand) : DUST.turf,
        dirt ? 0.55 + r() * 0.35 : 0.45,
        dirt ? 1.7 + r() * 1.1 : 1,
        dirt ? 0.36 * (1 - 0.6 * wet) : 0.1,
        dirt ? 1.7 : 0.8,
      );
      // The burst at the hoof itself: small, quick and denser.
      if (dirt)
        this.dust.spawn(
          origin,
          back
            .clone()
            .multiplyScalar(2 + r() * 1.6)
            .setY(0.9 + r() * 0.8),
          DUST.dirt.clone().multiply(this.sand),
          0.3 + r() * 0.2,
          0.55 + r() * 0.3,
          0.42,
          1.5,
        );
    }
    // Water: a fine spray off a wet track, thrown higher and gone sooner than dust.
    if (wet > 0.3 && r() < wet) {
      this.dust.spawn(
        origin,
        back
          .clone()
          .multiplyScalar(1.6 + r() * 1.8)
          .addScaledVector(side, (r() - 0.5) * 1.2)
          .setY(1 + r() * 1.1),
        SPRAY,
        0.35 + r() * 0.3,
        0.6 + r() * 0.4,
        0.2 * wet,
        1.9,
      );
    }
  }

  /** Advances particles and grass; `scale` converts world metres to pixels for the points. */
  update(dt: number, scale: number, leaderU: number, horses: THREE.Vector3[], time: number) {
    this.grains.uniforms.uScale.value = scale;
    this.dust.uniforms.uScale.value = scale;
    this.grains.update(dt);
    this.dust.update(dt);
    this.shells?.follow(leaderU);
    this.bank.follow(leaderU);
    this.uniforms.uTime.value = time;
    this.uniforms.uHorses.value.forEach((slot, i) => {
      const p = horses[i];
      if (p) slot.set(p.x, p.y, p.z, 1);
      else slot.set(0, 0, 0, 0);
    });
  }

  clear() {
    this.grains.clear();
    this.dust.clear();
  }

  dispose() {
    this.grains.dispose();
    this.dust.dispose();
    this.shells?.dispose();
    this.bank.dispose();
    this.uniforms.uPatch.value.dispose();
  }
}
