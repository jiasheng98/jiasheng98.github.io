import * as THREE from "three";
import type { ReplayAtmosphere } from "./lib/replayAtmosphere";
import type { VenueSky } from "./venueScene";

/**
 * The race's light: sun colour and strength from its height, the sky from blue through golden
 * hour to a ナイター's dark, all greyed by cloud; fog closing in under rain; rain streaks or snow
 * falling around the camera.
 */

export type SceneLight = {
  skyTop: THREE.Color;
  horizon: THREE.Color;
  sunColor: THREE.Color;
  sunIntensity: number;
  /** Unit vector towards the light that casts shadows (the sun, or floodlights at night). */
  lightDirection: THREE.Vector3;
  /** Unit vector towards the real sun, for the sky's glow (below the horizon at night). */
  sunDirection: THREE.Vector3;
  hemiSky: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  fogNear: number;
  fogFar: number;
  shadowIntensity: number;
  exposure: number;
};

const color = (hex: string) => new THREE.Color(hex);
const smooth = THREE.MathUtils.smoothstep;

const DAY = { top: "#3f7fc8", horizon: "#b4d0e8", sun: "#fff0d8", hemi: "#e8f1ff" };
const GOLDEN = { top: "#5a6f9a", horizon: "#f2c194", sun: "#ffad66", hemi: "#f4d8c0" };
const OVERCAST = { top: "#9aa5ae", horizon: "#ccd2d6" };
const RAIN = { top: "#6c767f", horizon: "#a1a9b0" };

/** Compass bearing (0 = north, 90 = east) and height to a vector; map north is -z. */
const direction = (azimuth: number, elevation: number) => {
  const az = THREE.MathUtils.degToRad(azimuth);
  const el = THREE.MathUtils.degToRad(elevation);
  return new THREE.Vector3(
    Math.sin(az) * Math.cos(el),
    Math.sin(el),
    -Math.cos(az) * Math.cos(el),
  ).normalize();
};

export const sceneLight = (atmosphere: ReplayAtmosphere): SceneLight => {
  const { cloud, sunElevation, sunAzimuth } = atmosphere;
  const rain = atmosphere.precipitation === "rain" ? atmosphere.precipitationStrength : 0;
  const sunDirection = direction(sunAzimuth, sunElevation);

  if (atmosphere.night) {
    // Floodlights from high on the stand side: bright, cool and almost overhead.
    return {
      skyTop: color("#060a14"),
      horizon: color(cloud > 0.5 ? "#2a303a" : "#1a2232"),
      sunColor: color("#eef3ff"),
      sunIntensity: 2.3,
      lightDirection: direction(sunAzimuth + 180, 62),
      sunDirection,
      hemiSky: color("#5a6a8c"),
      hemiGround: color("#1d2418"),
      hemiIntensity: 1.15,
      fogNear: 200,
      fogFar: 1500 - 500 * rain,
      shadowIntensity: 0.75,
      exposure: 1.15,
    };
  }

  // 0 at midday, 1 with the sun on the horizon.
  const golden = 1 - smooth(sunElevation, 3, 24);
  const clearTop = color(DAY.top).lerp(color(GOLDEN.top), golden);
  const clearHorizon = color(DAY.horizon).lerp(color(GOLDEN.horizon), golden);
  const grey = rain > 0 ? RAIN : OVERCAST;
  const dusk = smooth(sunElevation, -4, 6);
  return {
    skyTop: clearTop.lerp(color(grey.top), cloud).multiplyScalar(0.35 + 0.65 * dusk),
    horizon: clearHorizon.lerp(color(grey.horizon), cloud).multiplyScalar(0.4 + 0.6 * dusk),
    sunColor: color(DAY.sun).lerp(color(GOLDEN.sun), golden * (1 - cloud)),
    sunIntensity: 3.1 * dusk * (1 - 0.82 * cloud),
    // The lit side never drops below ~8°, or the ground would be all shadow and long smears.
    lightDirection: direction(sunAzimuth, Math.max(sunElevation, 8)),
    sunDirection,
    hemiSky: color(DAY.hemi)
      .lerp(color(GOLDEN.hemi), golden * (1 - cloud))
      .lerp(color("#d5dbe0"), cloud),
    hemiGround: color("#4c5a32"),
    hemiIntensity: (1.25 + 0.55 * cloud) * (0.55 + 0.45 * dusk),
    fogNear: 400 - 220 * rain,
    fogFar: 2600 - 900 * cloud - 700 * rain,
    shadowIntensity: 1 - 0.8 * cloud,
    exposure: 1.05 + 0.08 * cloud,
  };
};

/**
 * With the sky lighting the scene as well (its reflection on coats, glass and a wet track), the
 * hemisphere fill gives up this share so the picture is no brighter overall.
 */
export const SKY_FILL = { hemisphere: 0.85, environment: 0.5 };

/**
 * Colours the sky and skyline for the race's hour and weather, and lights the scene from the
 * sky: everything glossy then reflects it.
 */
export const applyAtmosphere = (
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  sky: VenueSky,
  light: SceneLight,
  atmosphere: ReplayAtmosphere,
  /** False on a phone: the sky is coloured but not turned into the scene's reflections. */
  reflections = true,
) => {
  const { dome, hills } = sky;
  const night = atmosphere.night;
  const rain = atmosphere.precipitation ? atmosphere.precipitationStrength : 0;
  dome.uniforms.top.value.copy(light.skyTop);
  dome.uniforms.horizon.value.copy(light.horizon);
  dome.uniforms.sunDirection.value.copy(light.sunDirection);
  // The glow fades under cloud and is gone once the sun has set.
  dome.uniforms.sunGlow.value
    .copy(light.sunColor)
    .multiplyScalar(night ? 0 : 1 - 0.85 * atmosphere.cloud);
  // A few fair-weather clouds on a clear day, a full deck under 曇 and rain.
  dome.uniforms.cloudCover.value = Math.min(1, 0.3 + 0.75 * atmosphere.cloud + 0.2 * rain);
  dome.uniforms.night.value = night ? 1 : 0;
  // Clouds take the sun's colour on top and the sky's underneath; grey and flat when overcast.
  const lit = color("#ffffff").lerp(light.sunColor, 0.55).lerp(color("#c9ced3"), atmosphere.cloud);
  const shade = light.skyTop
    .clone()
    .lerp(color("#8f99a3"), 0.6)
    .lerp(color("#6b747c"), atmosphere.cloud);
  if (night) {
    lit.set("#2a3242");
    shade.set("#10141d");
  }
  dome.uniforms.cloudLit.value.copy(lit);
  dome.uniforms.cloudShade.value.copy(shade);
  dome.uniforms.ground.value.copy(light.hemiGround).lerp(light.horizon, 0.35);
  hills.uniforms.horizon.value.copy(light.horizon);
  hills.uniforms.night.value = night ? 1 : 0;
  hills.uniforms.tint.value.set(night ? "#0d1320" : "#58727f").lerp(light.skyTop, night ? 0 : 0.25);
  hills.uniforms.near.value.set(night ? "#0a100e" : "#4a6747");

  if (!reflections) return { dispose: () => undefined };
  // The sky as the scene's environment.
  const backdrop = new THREE.Scene();
  backdrop.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), dome));
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(backdrop, 0, 0.1, 100).texture;
  pmrem.dispose();
  (backdrop.children[0] as THREE.Mesh).geometry.dispose();
  scene.environment = environment;
  scene.environmentIntensity = SKY_FILL.environment * (night ? 1.6 : 1);
  return { dispose: () => environment.dispose() };
};

const BOX = 90;
const HEIGHT = 40;

/**
 * Rain or snow in a box around the camera. Drops are fixed in the world and wrap around the box
 * as the camera moves, so panning does not drag the weather along with it.
 */
export class Precipitation {
  readonly object: THREE.LineSegments | THREE.Points;
  private readonly base: Float32Array;
  private readonly positions: Float32Array;
  private readonly snow: boolean;
  private fallen = 0;
  private blown = 0;

  constructor(
    kind: "rain" | "snow",
    strength: number,
    private readonly windX = 1.2,
  ) {
    this.snow = kind === "snow";
    const count = Math.round((this.snow ? 2500 : 5000) * strength);
    this.base = new Float32Array(count * 3);
    for (let i = 0; i < this.base.length; i += 3) {
      this.base[i] = Math.random() * BOX;
      this.base[i + 1] = Math.random() * HEIGHT;
      this.base[i + 2] = Math.random() * BOX;
    }
    // Rain: a short streak per drop (two vertices); snow: one flake.
    this.positions = new Float32Array(count * (this.snow ? 3 : 6));
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(this.positions, 3));
    if (this.snow) {
      this.object = new THREE.Points(
        geometry,
        new THREE.PointsMaterial({
          color: "#ffffff",
          size: 0.14,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        }),
      );
    } else {
      this.object = new THREE.LineSegments(
        geometry,
        new THREE.LineBasicMaterial({
          color: "#c9d3dd",
          transparent: true,
          opacity: 0.32,
          depthWrite: false,
        }),
      );
    }
    this.object.frustumCulled = false;
  }

  update(dt: number, camera: THREE.Vector3, time: number) {
    const speed = this.snow ? 1.4 : 11;
    this.fallen = (this.fallen + speed * dt) % HEIGHT;
    this.blown = (this.blown + this.windX * dt) % BOX;
    const wrap = (value: number, size: number) => ((value % size) + size) % size;
    const streak = 0.75;
    for (let i = 0, k = 0; i < this.base.length; i += 3) {
      const drift = this.blown + (this.snow ? Math.sin(time * 0.8 + i) * 0.6 : 0);
      const x = camera.x - BOX / 2 + wrap(this.base[i] + drift - camera.x, BOX);
      const y = camera.y - HEIGHT / 2 + wrap(this.base[i + 1] - this.fallen - camera.y, HEIGHT);
      const z = camera.z - BOX / 2 + wrap(this.base[i + 2] - camera.z, BOX);
      this.positions[k++] = x;
      this.positions[k++] = y;
      this.positions[k++] = z;
      if (!this.snow) {
        this.positions[k++] = x + (this.windX / speed) * streak;
        this.positions[k++] = y + streak;
        this.positions[k++] = z;
      }
    }
    this.object.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.object.geometry.dispose();
    (this.object.material as THREE.Material).dispose();
  }
}
