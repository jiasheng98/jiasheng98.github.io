import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

/**
 * The broadcast picture: the scene drawn in high range, the brightest parts (the sun, glints on
 * a coat, floodlights and the big screen at night) blooming a little, then a lens's grade: a
 * touch more contrast and colour and darker corners. Falls back to drawing straight to the
 * screen when the device cannot keep the frame rate.
 */

const GRADE = {
  uniforms: {
    tDiffuse: { value: null },
    vignette: { value: 0.26 },
    saturation: { value: 1.08 },
    contrast: { value: 1.05 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse; uniform float vignette; uniform float saturation; uniform float contrast;
    varying vec2 vUv;
    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 colour = texel.rgb;
      float luma = dot(colour, vec3(0.2126, 0.7152, 0.0722));
      colour = mix(vec3(luma), colour, saturation);
      // Contrast about middle grey, in the scene's linear light.
      colour = max(vec3(0.0), (colour - 0.18) * contrast + 0.18);
      vec2 centred = vUv - 0.5;
      colour *= 1.0 - vignette * smoothstep(0.25, 0.85, dot(centred, centred) * 2.0);
      gl_FragColor = vec4(colour, texel.a);
    }`,
};

/**
 * Frames slower than `EASE` on average first draw the picture at a lower resolution; if they
 * are still slower than `SLOW` after that, the effects go.
 */
const EASE_FRAME = 1 / 48;
const SLOW_FRAME = 1 / 36;
const JUDGE_EVERY = 150;
const EASED_RATIO = 1.25;

export class ReplayPost {
  private readonly composer: EffectComposer | null = null;
  private readonly bloom: UnrealBloomPass | null = null;
  private enabled = true;
  private eased = false;
  private readonly onEase: (ratio: number) => void;
  private frames = 0;
  private average = 1 / 60;

  constructor(
    private readonly renderer: THREE.WebGLRenderer,
    private readonly scene: THREE.Scene,
    private readonly camera: THREE.Camera,
    {
      night,
      onEase,
      lite = false,
    }: {
      night: boolean;
      /**
       * A phone, or a device that has already lost its graphics context once: no effects at
       * all, and none of their memory (the high-range, multisampled picture is the largest
       * thing the replay allocates).
       */
      lite?: boolean;
      /** Asked to draw at this pixel ratio from now on (the caller resizes). */
      onEase: (ratio: number) => void;
    },
  ) {
    this.onEase = onEase;
    if (lite) {
      this.enabled = false;
      return;
    }
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const target = new THREE.WebGLRenderTarget(size.x, size.y, {
      type: THREE.HalfFloatType,
      samples: 4,
    });
    this.composer = new EffectComposer(renderer, target);
    this.composer.addPass(new RenderPass(scene, camera));
    // By day only what outshines white paint in the sun blooms; at night the lamps flare.
    this.bloom = new UnrealBloomPass(
      new THREE.Vector2(size.x / 2, size.y / 2),
      night ? 0.55 : 0.22,
      night ? 0.75 : 0.6,
      night ? 0.95 : 1.6,
    );
    this.composer.addPass(this.bloom);
    const grade = new ShaderPass(GRADE);
    if (night) grade.uniforms.vignette.value = 0.34;
    this.composer.addPass(grade);
    this.composer.addPass(new OutputPass());
  }

  /** False once the device has shown it cannot afford the extras. */
  get affordable() {
    return this.enabled;
  }

  setSize(width: number, height: number) {
    if (!this.composer || !this.bloom) return;
    const ratio = this.renderer.getPixelRatio();
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(width, height);
    // The glow is soft: half the picture's resolution is plenty, at a quarter of the cost.
    this.bloom.setSize((width * ratio) / 2, (height * ratio) / 2);
  }

  /** Draws a frame; `delta` is the real time since the last one, to judge the frame rate. */
  render(delta: number) {
    if (!this.enabled || !this.composer) {
      this.renderer.render(this.scene, this.camera);
      return;
    }
    this.composer.render(delta);
    if (delta <= 0) return;
    this.frames += 1;
    // The first frames compile and upload; judge on the ones after.
    if (this.frames > 30) this.average += (Math.min(delta, 0.1) - this.average) * 0.05;
    if (this.frames < JUDGE_EVERY) return;
    this.frames = 0;
    if (!this.eased && this.average > EASE_FRAME && this.renderer.getPixelRatio() > EASED_RATIO) {
      this.eased = true;
      this.average = 1 / 60;
      this.onEase(EASED_RATIO);
    } else if (this.average > SLOW_FRAME) {
      this.enabled = false;
    }
  }

  dispose() {
    this.composer?.dispose();
    this.bloom?.dispose();
  }
}
