import * as THREE from "three";
import { BRACKET_COLORS, bracketFor } from "./brackets";
export type RideAction = "sit" | "push" | "whip" | "ease";
import {
  BONE,
  HEAD,
  HOOF_OFFSET,
  LEGS,
  NECK_PIVOT,
  TAIL_LINKS,
  TAIL_ROOT,
  headPoint,
  horseBody,
} from "./horseBody";
import {
  barrelPatch,
  coatFor,
  hairTexture,
  maneGeometry,
  markingsFor,
  paintCoat,
  tailGeometry,
} from "./horseCoat";
import {
  JOCKEY_BONE,
  JOCKEY_FACE,
  JOCKEY_PARENTS,
  NECK_BASE,
  PELVIS,
  ankle,
  elbowPole,
  hand,
  jockeyBody,
  jockeyIk,
  jockeyJoints,
  kneePole,
} from "./jockeyBody";
import { clothDetail, coatDetail } from "./surfaceDetail";
import { jockeyAtlas, nameHash, paintSilksImage, roughnessAtlas, silksLook } from "./jockeyKit";

export { silksLook, type SilksLook } from "./jockeyKit";

/**
 * A racehorse and jockey at thoroughbred proportions (about 1.62 m at the withers, 2.5 m nose
 * to tail, hooves at y = 0, facing +z). The horse is one seamless skinned body (horseBody.ts)
 * on a rig of shoulder/hip → knee/hock → fetlock joints running a rotary gallop, with its coat,
 * mane, tail and tack from horseCoat.ts. The jockey is built the same way (jockeyBody.ts) and
 * rides on the horse's body bone, feet in the irons and hands on the reins by IK. Our own
 * model: nothing is loaded from outside.
 */

export { BRACKET_COLORS, bracketFor };

const matte = (color: string, roughness = 0.8) =>
  new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

// Tack and other small parts (straps, bit, irons, hooves, ears): some thirty per horse. They
// take shadows but throw none: theirs fall inside the body's own, and drawing each a second
// time for the shadow map was 450 draw calls a frame over a full field.
const mesh = (geometry: THREE.BufferGeometry, material: THREE.Material) => {
  const item = new THREE.Mesh(geometry, material);
  item.receiveShadow = true;
  return item;
};

// ---------------------------------------------------------------------------------------------
// Textures drawn on canvases: the number cloth and the silks.

const canvasTexture = (draw: (ctx: CanvasRenderingContext2D) => void, w = 256, h = 128) => {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
};

/**
 * The saddle cloth's flank behind the saddle flap: a big number on white with a trim along the
 * bottom edge. The edges are plain white, so the cloth under the flap (clamped to them) is too.
 */
const clothTexture = (horseNumber: number) =>
  canvasTexture(
    (ctx) => {
      ctx.fillStyle = "#f7f5ef";
      ctx.fillRect(0, 0, 192, 128);
      ctx.fillStyle = "#1d2a44";
      ctx.fillRect(0, 112, 192, 8);
      ctx.fillStyle = "#111111";
      ctx.font = `bold ${horseNumber >= 10 ? 88 : 104}px "Space Grotesk", "Inter", sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(horseNumber), 96, 60, 172);
    },
    192,
    128,
  );

/** A leaf-shaped ear, cupped open on its front (+z) face, base at the origin. */
const earShape = () => {
  const profile = [
    [0.024, 0],
    [0.031, 0.025],
    [0.031, 0.055],
    [0.024, 0.085],
    [0.012, 0.11],
    [0.001, 0.125],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const geometry = new THREE.LatheGeometry(profile, 12);
  const position = geometry.getAttribute("position");
  for (let i = 0; i < position.count; i += 1) {
    const z = position.getZ(i);
    // Thin front to back, the front pressed in to a hollow.
    position.setZ(i, z > 0 ? z * 0.15 : z * 0.55);
  }
  geometry.computeVertexNormals();
  return geometry;
};

const numberSprite = (horseNumber: number, color: string) => {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = color;
  ctx.strokeStyle = "rgba(0,0,0,0.35)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(64, 64, 50, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = ["#f4f1ea", "#f2cd2e", "#f2a1c0"].includes(color) ? "#1d1d1f" : "#ffffff";
  ctx.font = 'bold 62px "Space Grotesk", sans-serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(horseNumber), 64, 68);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: texture,
      depthTest: false,
      // Under the brightness that blooms, so a white number does not flare at night.
      color: new THREE.Color().setScalar(0.82),
    }),
  );
  sprite.scale.setScalar(0.9);
  sprite.renderOrder = 10;
  return sprite;
};

// ---------------------------------------------------------------------------------------------
// Gait: a rotary gallop on the right lead. Each leg spends ~38% of the stride on the ground,
// sweeping back under the body, then folds and reaches forward through the air.

type Leg = {
  upper: THREE.Bone;
  middle: THREE.Bone;
  lower: THREE.Bone;
  fore: boolean;
  offset: number;
};

/** The whip, and where it points (in the body's frame) carried, raised, and where it lands. */
const WHIP_LENGTH = 0.62;
const WHIP_CARRY = new THREE.Vector3(0.12, 0.45, -0.88).normalize();
const WHIP_RAISED = new THREE.Vector3(0.35, 0.72, -0.6).normalize();
/** Side of the quarters behind the saddle, on the whip hand's side. */
const WHIP_TARGET = new THREE.Vector3(0.3, 1.3, -0.68);
/** The whip hand up above the shoulder, and down by the hip at the end of the stroke. */
const WHIP_HAND_RAISED = new THREE.Vector3(0.34, 2.3, 0.42);
const WHIP_HAND_STRUCK = new THREE.Vector3(0.36, 1.86, 0.1);
const NECK_PIVOT_V = new THREE.Vector3(...NECK_PIVOT);
/** Up the crest of the neck, in the neck bone's frame. */
const CREST = new THREE.Vector3(0, 0.43, 0.9).normalize();

const STANCE = 0.38;
// LH, RH, LF, RF touch down in turn, then all four are off the ground.
const LEG_PHASES = { LH: 0, RH: 0.11, LF: 0.4, RF: 0.5 };

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Joint angles (rad, +x tips the limb back) for one leg at phase φ. */
const legPose = (phi: number, fore: boolean) => {
  // A long, flying stride: the leading foreleg reaches well out in front, the hind legs drive
  // far back, and both pairs gather right under the belly in the air.
  const reach = fore ? -0.85 : -0.62;
  const push = fore ? 0.72 : 0.88;
  if (phi < STANCE) {
    const t = phi / STANCE;
    const load = Math.sin(Math.PI * t);
    return {
      upper: reach + (push - reach) * t,
      // Under load the knee stays straight, the fetlock sinks.
      middle: fore ? 0.05 : -0.25 + 0.1 * load,
      lower: -0.45 * load,
    };
  }
  const t = (phi - STANCE) / (1 - STANCE);
  const fold = Math.sin(Math.PI * Math.min(1, t * 1.15));
  return {
    upper: push + (reach - push) * smooth(t),
    middle: fore ? 1.9 * fold : -0.25 - 1.2 * fold,
    lower: fore ? 1.0 * fold : 0.8 * fold,
  };
};

export class HorseFigure {
  readonly root = new THREE.Group();
  /** The rig: bones in BONE order. Body and neck carry the tack and jockey as children. */
  private readonly bones: THREE.Bone[] = [];
  private readonly body: THREE.Bone;
  private readonly neck: THREE.Bone;
  private readonly tail: THREE.Bone[];
  /** The jockey's rig in JOCKEY_BONE order; the pelvis hangs off the body bone. */
  private readonly jockeyBones: THREE.Bone[] = [];
  /** The jockey's silks, cap and kit, painted on one canvas. */
  private readonly atlas: { canvas: HTMLCanvasElement; texture: THREE.CanvasTexture };
  /** The floating number above the horse, when it has one. */
  private label: THREE.Sprite | null = null;
  /** Reins from the bit (on the neck) to each hand (on the jockey), redrawn every frame. */
  private readonly reins: Array<{ bit: THREE.Object3D; hand: THREE.Object3D; strap: THREE.Mesh }> =
    [];
  private readonly legs: Leg[] = [];
  private cycle = Math.random();
  /** Strides completed, so the whip strikes every other stride. */
  private strides = 0;
  /** Riding blends, 0–1: driving (push or whip), the whip arm, sitting up. */
  private pushing = 0;
  private whipping = 0;
  private whipRaise = 0;
  private whipStrike = 0;
  private readonly whip: THREE.Group;
  private readonly whipTarget = new THREE.Vector3();
  private easing = 0;
  /** Phase of the tail's flutter in the airflow, faster with speed. */
  private flutter = Math.random();
  /** The ears, pricked at rest and laid back when the horse is asked for everything. */
  private readonly ears: Array<{ ear: THREE.Object3D; side: number }> = [];
  /** A flick of one ear now and then: when the next comes, and how far through it is. */
  private flick = { wait: 1 + Math.random() * 3, phase: 1, side: 0 };
  /** The mane streaming in the air: time and how fast the horse is going. */
  private readonly maneFlow = { uTime: { value: Math.random() * 10 }, uFlow: { value: 0 } };
  /** Lean into a bend (rad, + to the left), eased. */
  private lean = 0;
  /** Body height that keeps the lowest hoof on the ground, eased frame to frame. */
  private ground = 0;
  private readonly hooves: THREE.Object3D[] = [];
  private readonly probe = new THREE.Vector3();
  private readonly probe2 = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);
  private readonly inverse = new THREE.Matrix4();
  /** Gait phase of each leg last frame, to catch the moment a hoof lands. */
  private readonly lastPhase: number[] = [];
  /** World positions of hooves that landed this frame, for the kickback and dust. */
  private strikes: THREE.Vector3[] = [];
  /** The stride actually shown, eased toward the one asked for. */
  private stride = 0;
  /** Scratch space for the jockey's IK. */
  private readonly ik = {
    matrix: new THREE.Matrix4(),
    quaternion: new THREE.Quaternion(),
    target: new THREE.Vector3(),
    pole: new THREE.Vector3(),
  };

  constructor({
    horseNumber,
    horseName,
    bracket,
    coatColor,
    silksImage,
    scale = 1,
    label = true,
  }: {
    horseNumber: number;
    horseName: string;
    bracket: number;
    /** 毛色 from the card (鹿毛, 芦毛…); one is picked from the name when missing. */
    coatColor?: string | null;
    /** The owner's 勝負服 as an image URL (JRA cards); patterned silks are drawn when missing. */
    silksImage?: string | null;
    scale?: number;
    /** The floating number above the horse (off for portraits). */
    label?: boolean;
  }) {
    const seed = nameHash(horseName || String(horseNumber));
    const coat = coatFor(coatColor, seed);
    const markings = markingsFor(seed);
    const shared = horseBody();
    const { field } = shared;

    // The rig, in bind pose: legs hanging straight from their top joints.
    const bone = (parent: THREE.Object3D | null, position: readonly number[]) => {
      const item = new THREE.Bone();
      item.position.set(position[0], position[1], position[2]);
      parent?.add(item);
      this.bones.push(item);
      return item;
    };
    this.body = bone(null, [0, 0, 0]);
    this.neck = bone(this.body, NECK_PIVOT);
    const tail0 = bone(this.body, TAIL_ROOT);
    const tail1 = bone(tail0, TAIL_LINKS[0]);
    const tail2 = bone(tail1, TAIL_LINKS[1]);
    this.tail = [tail0, tail1, tail2];
    const phases = [LEG_PHASES.LH, LEG_PHASES.RH, LEG_PHASES.LF, LEG_PHASES.RF];
    LEGS.forEach((rig, index) => {
      const upper = bone(this.body, rig.top);
      const middle = bone(upper, [0, -rig.upperLength, 0]);
      const lower = bone(middle, [0, -rig.cannonLength, 0]);
      // Ground contact is taken at the hoof's centre.
      const hoof = new THREE.Object3D();
      hoof.position.set(...HOOF_OFFSET);
      lower.add(hoof);
      this.hooves.push(hoof);
      this.legs.push({ upper, middle, lower, fore: rig.fore, offset: phases[index] });
    });
    if (this.bones.length !== BONE.count) throw new Error("horse rig out of step with BONE");

    // The body: shared shape and skinning, this horse's own coat.
    const geometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(shared.attributes)) {
      geometry.setAttribute(name, attribute);
    }
    geometry.setIndex(shared.index);
    geometry.setAttribute(
      "color",
      new THREE.BufferAttribute(paintCoat(shared, coat, markings, seed), 3),
    );
    const sheen = new THREE.Color(coat.body).lerp(new THREE.Color("#ffffff"), 0.4);
    const coatMaterial = new THREE.MeshPhysicalMaterial({
      vertexColors: true,
      roughness: 0.48,
      metalness: 0,
      // Short, groomed hair: a soft sheen along the muscles.
      sheen: 0.7,
      sheenRoughness: 0.35,
      sheenColor: sheen,
    });
    // The ears share this material before it gains the body's relief (they are not skinned).
    const earMaterial = coatMaterial.clone();
    coatDetail(coatMaterial);
    const skin = new THREE.SkinnedMesh(geometry, coatMaterial);
    skin.castShadow = true;
    skin.receiveShadow = true;
    skin.add(this.body);
    this.root.add(skin);
    this.root.updateMatrixWorld(true);
    const skeleton = new THREE.Skeleton(this.bones);
    skin.bind(skeleton);

    // Mane, forelock and tail.
    const hair = hairTexture();
    const hairMaterial = new THREE.MeshStandardMaterial({
      color: coat.mane,
      alphaMap: hair,
      alphaTest: 0.45,
      roughness: 0.7,
      side: THREE.DoubleSide,
    });
    // The mane lifts off the neck and streams back at speed, rippling along its length.
    const maneMaterial = hairMaterial.clone();
    const flow = this.maneFlow;
    maneMaterial.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, flow);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>\nuniform float uTime; uniform float uFlow;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           float loose = (1.0 - uv.y) * (1.0 - uv.y);
           float ripple = sin(uTime * 17.0 + position.z * 21.0 + uv.x * 31.0);
           float ripple2 = sin(uTime * 11.0 + position.z * 9.0 + uv.x * 17.0);
           transformed += loose * uFlow * (vec3(-0.03, 0.03, -0.09)
             + vec3(0.016, 0.014, 0.008) * ripple + vec3(0.008, 0.01, 0.0) * ripple2);`,
        );
    };
    maneMaterial.customProgramCacheKey = () => "horse-mane";
    const mane = new THREE.Mesh(maneGeometry(field), maneMaterial);
    mane.castShadow = true;
    this.neck.add(mane);
    const tailHair = new THREE.SkinnedMesh(tailGeometry(), hairMaterial);
    tailHair.castShadow = true;
    this.root.add(tailHair);
    tailHair.bind(skeleton);

    // Ears, eyes and the bridle, on the neck bone (positions found on the head's surface).
    const pivot = new THREE.Vector3(...NECK_PIVOT);
    const onNeck = (object: THREE.Object3D, bodyPoint: THREE.Vector3) => {
      object.position.copy(bodyPoint).sub(pivot);
      this.neck.add(object);
      return object;
    };
    const down = new THREE.Vector3(0, -1, 0);
    // A dark, wet eye.
    const eyeMaterial = new THREE.MeshPhysicalMaterial({
      color: "#120a07",
      roughness: 0.25,
      clearcoat: 1,
      clearcoatRoughness: 0.05,
    });
    const earGeometry = earShape();
    const lidMaterial = matte("#1a1310", 0.6);
    for (const side of [-1, 1]) {
      const earBase = field.surface(
        new THREE.Vector3(side * 0.055, 2.4, HEAD.poll[2] + 0.02),
        down,
        -0.01,
      );
      const ear = mesh(earGeometry, earMaterial.clone());
      (ear.material as THREE.MeshPhysicalMaterial).vertexColors = false;
      (ear.material as THREE.MeshPhysicalMaterial).color.set(coat.body).multiplyScalar(0.85);
      // Pricked, the openings turned forward and a little out.
      ear.rotation.set(0.25, side * 0.35, side * -0.2);
      onNeck(ear, earBase.add(new THREE.Vector3(side * 0.005, -0.012, 0)));
      this.ears.push({ ear, side });
      // The eye: an almond, long along the head, set into the coat under a rim of lid.
      const eyeSpot = field.surface(
        new THREE.Vector3(...headPoint(0.19, -0.012, side * 0.4)),
        new THREE.Vector3(-side, 0, 0),
      );
      const outward = field.gradient(eyeSpot.x, eyeSpot.y, eyeSpot.z);
      const along = new THREE.Vector3(...HEAD.axis);
      along.addScaledVector(outward, -along.dot(outward)).normalize();
      const eyeFrame = new THREE.Quaternion().setFromRotationMatrix(
        new THREE.Matrix4().makeBasis(
          along,
          new THREE.Vector3().crossVectors(outward, along),
          outward,
        ),
      );
      const eye = mesh(new THREE.SphereGeometry(0.022, 16, 12), eyeMaterial);
      eye.scale.set(1.15, 0.72, 0.5);
      eye.quaternion.copy(eyeFrame);
      onNeck(eye, eyeSpot.clone().addScaledVector(outward, -0.004));
      const lid = mesh(new THREE.TorusGeometry(0.022, 0.0045, 6, 20), lidMaterial);
      lid.scale.set(1.15, 0.72, 1);
      lid.quaternion.copy(eyeFrame);
      onNeck(lid, eyeSpot.clone().addScaledVector(outward, 0.001));
    }
    const leather = matte("#24180f", 0.55);
    const steelBit = new THREE.MeshStandardMaterial({
      color: "#c9cdd1",
      roughness: 0.3,
      metalness: 0.85,
    });
    // Cheek straps from the noseband up behind the eye to the poll.
    const strap = (
      from: THREE.Vector3,
      to: THREE.Vector3,
      radius: number,
      parent: THREE.Object3D,
    ) => {
      const item = mesh(new THREE.CylinderGeometry(radius, radius, 1, 5), leather);
      item.position.copy(from).add(to).multiplyScalar(0.5);
      item.scale.y = from.distanceTo(to);
      item.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        to.clone().sub(from).normalize(),
      );
      parent.add(item);
      return item;
    };
    // Points round the head at `along` from the poll, `angle` from the top (+ toward +x), on
    // the coat plus `lift`: where the headpiece, browband and throatlatch lie.
    const front = new THREE.Vector3(...HEAD.front);
    const aroundHead = (along: number, angle: number, lift = 0.006) => {
      const centre = new THREE.Vector3(...headPoint(along, -0.03));
      const direction = front
        .clone()
        .multiplyScalar(Math.cos(angle))
        .add(new THREE.Vector3(Math.sin(angle), 0, 0));
      return field
        .surface(centre.clone().addScaledVector(direction, 0.4), direction.clone().negate(), lift)
        .sub(pivot);
    };
    const tube = (points: THREE.Vector3[], radius: number, closed = false) =>
      this.neck.add(
        mesh(
          new THREE.TubeGeometry(
            new THREE.CatmullRomCurve3(points, closed),
            points.length * 4,
            radius,
            5,
            closed,
          ),
          leather,
        ),
      );
    const arc = (along: number, from: number, to: number, steps: number, lift?: number) =>
      Array.from({ length: steps + 1 }, (_, i) =>
        aroundHead(along, from + ((to - from) * i) / steps, lift),
      );
    // Headpiece over the poll behind the ears.
    tube(arc(-0.06, -1.9, 1.9, 10), 0.008);
    // Noseband right round the face, a hand above the nostrils.
    tube(arc(0.4, 0, Math.PI * 2, 20).slice(0, -1), 0.009, true);
    // Browband across the forehead in front of the ears.
    tube(arc(0.03, -1.25, 1.25, 8), 0.007);
    const bitRing = new THREE.TorusGeometry(0.022, 0.004, 5, 14);
    for (const side of [-1, 1]) {
      // Cheekpiece from the headpiece down the side of the face to the bit.
      tube(
        // Behind the eye and over the jowl, then forward to the noseband.
        (
          [
            [-0.06, 1.85],
            [0.04, 2.05],
            [0.14, 2.2],
            [0.24, 2.1],
            [0.33, 1.95],
            [0.4, 1.85],
          ] as const
        ).map(([along, angle]) => aroundHead(along, side * angle)),
        0.008,
      );
      const bit = new THREE.Object3D();
      // At the corners of the mouth.
      onNeck(bit, new THREE.Vector3(...headPoint(0.47, -0.085, side * 0.058)));
      const ring = mesh(bitRing, steelBit);
      ring.rotation.y = Math.PI / 2;
      ring.position.copy(bit.position).add(new THREE.Vector3(side * 0.012, 0, 0));
      this.neck.add(ring);
      this.reins.push({
        bit,
        hand: new THREE.Object3D(),
        strap: strap(new THREE.Vector3(), new THREE.Vector3(0, 1, 0), 0.007, this.body),
      });
    }

    // Saddle cloth over the back, number on each flank; saddle and girth on top.
    const back: [number, number] = [-1.2, 1.2];
    const cloth = new THREE.MeshStandardMaterial({
      map: clothTexture(horseNumber),
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const span: [number, number] = [-0.24, 0.44];
    // The number sits on the cloth behind the saddle flap (which covers 0.16 forward), where
    // the stand side can see it; the texture's white edge carries on under the flap.
    const numbered: [number, number] = [-0.22, 0.15];
    this.body.add(
      mesh(
        barrelPatch(field, span, back, 0.012, (z, angle) => {
          // Each flank reads left to right as seen from that side.
          const along = (z - numbered[0]) / (numbered[1] - numbered[0]);
          return [angle > 0 ? 1 - along : along, 1 - (Math.abs(angle) - 0.42) / 0.78];
        }),
        cloth,
      ),
    );
    // The racing saddle: a light seat with flaps down each side under the jockey's knees, the
    // girth under the belly and a white overgirth right round, over the seat.
    this.body.add(
      mesh(
        barrelPatch(field, [0.08, 0.42], [-0.46, 0.46], 0.04, () => [0, 0], {
          rows: 8,
          columns: 12,
        }),
        leather,
      ),
    );
    for (const side of [-1, 1]) {
      this.body.add(
        mesh(
          barrelPatch(
            field,
            [0.16, 0.44],
            side > 0 ? [0.44, 1.08] : [-1.08, -0.44],
            (z, angle) => 0.026 - 0.008 * smooth(Math.min(1, (Math.abs(angle) - 0.44) / 0.64)),
            () => [0, 0],
            { rows: 6, columns: 8 },
          ),
          leather,
        ),
      );
    }
    this.body.add(
      mesh(
        barrelPatch(field, [0.3, 0.35], [1.0, Math.PI * 2 - 1.0], 0.01, () => [0, 0], {
          rows: 1,
          columns: 28,
        }),
        leather,
      ),
    );
    const overgirth = matte("#efece4", 0.6);
    this.body.add(
      mesh(
        barrelPatch(
          field,
          [0.255, 0.295],
          [-Math.PI, Math.PI],
          (z, angle) => {
            const a = Math.abs(angle);
            // Over the seat, then over the flaps, then tight on the girth and belly.
            return a < 0.4
              ? 0.05
              : a < 0.6
                ? 0.05 - 0.022 * smooth((a - 0.4) / 0.2)
                : a < 1.08
                  ? 0.028
                  : 0.028 - 0.012 * smooth(Math.min(1, (a - 1.08) / 0.2));
          },
          () => [0, 0],
          { rows: 1, columns: 56 },
        ),
        overgirth,
      ),
    );

    // Irons on short leathers from the saddle, where the jockey's feet sit.
    const steel = new THREE.MeshStandardMaterial({
      color: "#c9cdd1",
      roughness: 0.3,
      metalness: 0.85,
    });
    for (const side of [-1, 1]) {
      const foot = new THREE.Vector3(...ankle(side));
      const iron = mesh(new THREE.TorusGeometry(0.055, 0.007, 6, 18), steel);
      iron.scale.set(1, 0.78, 1);
      iron.position.copy(foot).add(new THREE.Vector3(0, -0.01, 0.07));
      iron.rotation.set(0.15, side * 0.25, 0);
      this.body.add(iron);
      const tread = mesh(new THREE.BoxGeometry(0.11, 0.008, 0.035), steel);
      tread.position.copy(iron.position).add(new THREE.Vector3(0, -0.045, 0));
      tread.rotation.y = side * 0.25;
      this.body.add(tread);
      const bar = new THREE.Vector3(side * 0.2, 1.6, 0.36);
      const top = iron.position.clone().add(new THREE.Vector3(0, 0.044, 0));
      const strapGeometry = new THREE.BoxGeometry(0.022, 1, 0.004);
      const leatherStrap = mesh(strapGeometry, leather);
      leatherStrap.position.copy(bar).add(top).multiplyScalar(0.5);
      leatherStrap.scale.y = bar.distanceTo(top);
      leatherStrap.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        bar.clone().sub(top).normalize(),
      );
      this.body.add(leatherStrap);
    }

    // The jockey: one skinned body on its own rig, hung off the horse's body bone.
    const capColor = BRACKET_COLORS[(bracket - 1 + 8) % 8];
    const look = silksLook(horseName, horseNumber);
    const atlas = jockeyAtlas(look, capColor);
    this.atlas = atlas;
    if (silksImage) {
      // The card's silks image shows the jacket from the front: body in the middle, sleeves
      // either side. Paint it over the drawn pattern once it has loaded.
      const image = new Image();
      image.onload = () => {
        paintSilksImage(atlas.canvas, image);
        atlas.texture.needsUpdate = true;
      };
      image.src = silksImage;
    }
    const jockeyShape = jockeyBody();
    const jockeyGeometry = new THREE.BufferGeometry();
    for (const [name, attribute] of Object.entries(jockeyShape.attributes)) {
      jockeyGeometry.setAttribute(name, attribute);
    }
    jockeyGeometry.setIndex(jockeyShape.index);
    const jockeySkin = new THREE.SkinnedMesh(
      jockeyGeometry,
      clothDetail(
        new THREE.MeshStandardMaterial({
          map: atlas.texture,
          roughnessMap: roughnessAtlas(),
          vertexColors: true,
          metalness: 0,
        }),
      ),
    );
    jockeySkin.castShadow = true;
    jockeySkin.receiveShadow = true;
    const joints = jockeyJoints();
    joints.forEach((joint, index) => {
      const item = new THREE.Bone();
      const parent = JOCKEY_PARENTS[index];
      const from = parent < 0 ? [0, 0, 0] : joints[parent];
      item.position.set(joint[0] - from[0], joint[1] - from[1], joint[2] - from[2]);
      (parent < 0 ? this.body : this.jockeyBones[parent]).add(item);
      this.jockeyBones.push(item);
    });
    this.root.add(jockeySkin);
    this.root.updateMatrixWorld(true);
    jockeySkin.bind(new THREE.Skeleton(this.jockeyBones));
    this.reins.forEach((rein, index) => {
      this.jockeyBones[JOCKEY_BONE.arm(index === 0 ? -1 : 1)[2]].add(rein.hand);
    });
    // Goggles over the eyes, strapped round the cap; on the head bone.
    const head = this.jockeyBones[JOCKEY_BONE.head];
    const face = new THREE.Vector3(...JOCKEY_FACE).sub(new THREE.Vector3(...NECK_BASE));
    const lens = mesh(
      new THREE.SphereGeometry(0.108, 20, 6, Math.PI / 2 - 0.62, 1.24, Math.PI / 2 - 0.17, 0.25),
      // Smoked lenses that catch the sky.
      new THREE.MeshStandardMaterial({ color: "#3a4652", roughness: 0.05, metalness: 0.9 }),
    );
    lens.scale.set(0.86, 1, 1);
    lens.position.copy(face);
    lens.rotation.x = -0.25;
    head.add(lens);
    const strapBand = mesh(new THREE.TorusGeometry(0.108, 0.007, 4, 28), matte("#151515", 0.6));
    strapBand.scale.set(0.9, 1.06, 1);
    strapBand.rotation.x = Math.PI / 2 - 0.25;
    strapBand.position.copy(face).add(new THREE.Vector3(0, 0.004, -0.005));
    head.add(strapBand);
    // The helmet's chin strap, from under each ear round the jaw.
    const chinStrap = mesh(
      new THREE.TorusGeometry(0.083, 0.005, 4, 24, Math.PI),
      matte("#17181a", 0.6),
    );
    chinStrap.rotation.z = Math.PI;
    chinStrap.scale.set(0.92, 1.12, 1);
    chinStrap.position.copy(face).add(new THREE.Vector3(0, 0.0, -0.035));
    head.add(chinStrap);
    // The whip, held in the hand on the +x side and aimed each frame in update(): a black
    // shaft and the padded popper at its end.
    this.whip = new THREE.Group();
    const shaft = mesh(
      new THREE.CylinderGeometry(0.004, 0.008, WHIP_LENGTH, 6),
      matte("#151311", 0.4),
    );
    this.whip.add(shaft);
    const popper = mesh(new THREE.BoxGeometry(0.012, 0.07, 0.03), matte("#151311", 0.5));
    popper.position.y = WHIP_LENGTH / 2 + 0.03;
    this.whip.add(popper);
    this.body.add(this.whip);

    if (label) {
      const sprite = numberSprite(horseNumber, capColor);
      sprite.position.set(0, 2.85, 0.2);
      this.root.add(sprite);
      this.label = sprite;
    }

    this.root.scale.setScalar(scale);
  }

  /** Advance the gallop. stride ~1 at race pace; 0 stands still. */
  /** Where the horse is in a jump: 0 at take-off to 1 at landing, or null on the ground. */
  private flight: number | null = null;

  /** Puts the horse in the air over a fence (0 at take-off to 1 at landing), or back down. */
  setFlight(phase: number | null) {
    this.flight = phase;
  }

  update(delta: number, targetStride: number, ride: RideAction = "sit") {
    // Riding blends toward the action asked for over about a quarter of a second.
    const toward = (current: number, target: number) =>
      delta > 0 ? current + (target - current) * Math.min(1, delta * 4) : target;
    this.pushing = toward(this.pushing, ride === "push" || ride === "whip" ? 1 : 0);
    this.whipping = toward(this.whipping, ride === "whip" ? 1 : 0);
    this.easing = toward(this.easing, ride === "ease" ? 1 : 0);
    // Ease the stride so the legs never switch speed abruptly.
    this.stride =
      delta > 0
        ? this.stride + (targetStride - this.stride) * Math.min(1, delta * 5)
        : targetStride;
    const stride = this.stride;
    const rate = 2.2 * Math.max(0, stride);
    const next = this.cycle + delta * rate;
    if (next >= 1) this.strides += 1;
    this.cycle = next % 1;
    const motion = Math.min(1, Math.max(0, stride));
    const tau = Math.PI * 2;

    const landed: number[] = [];
    this.legs.forEach((leg, index) => {
      const phi = (this.cycle + leg.offset) % 1;
      // Stance starts at φ = 0: a wrap since last frame is a hoof landing.
      if (
        delta > 0 &&
        motion > 0.3 &&
        this.lastPhase[index] !== undefined &&
        phi < this.lastPhase[index]
      ) {
        landed.push(index);
      }
      this.lastPhase[index] = phi;
    });

    for (const leg of this.legs) {
      const pose = legPose((this.cycle + leg.offset) % 1, leg.fore);
      const rest = leg.fore
        ? { upper: 0.05, middle: 0, lower: -0.1 }
        : { upper: 0.15, middle: -0.3, lower: -0.1 };
      leg.upper.rotation.x = rest.upper + (pose.upper - rest.upper) * motion;
      leg.middle.rotation.x = rest.middle + (pose.middle - rest.middle) * motion;
      leg.lower.rotation.x = rest.lower + (pose.lower - rest.lower) * motion;
    }

    // Over a fence the gallop gives way to the jump: the hind legs drive off and trail, the
    // forelegs fold up under the chest, then reach down for the landing.
    if (this.flight !== null) {
      const p = this.flight;
      const blend = smooth(Math.min(1, p / 0.15, (1 - p) / 0.12));
      const landing = smooth(Math.max(0, (p - 0.6) / 0.4));
      for (const leg of this.legs) {
        const pose = leg.fore
          ? {
              upper: -0.95 + 0.25 * landing,
              middle: 1.9 * (1 - landing),
              lower: 0.9 * (1 - landing) - 0.3 * landing,
            }
          : {
              upper: 0.85 - 0.75 * smooth(Math.min(1, p / 0.7)),
              middle: -0.3 - 0.9 * Math.sin(Math.PI * Math.min(1, p / 0.9)),
              lower: 0.6 * Math.sin(Math.PI * p),
            };
        leg.upper.rotation.x += (pose.upper - leg.upper.rotation.x) * blend;
        leg.middle.rotation.x += (pose.middle - leg.middle.rotation.x) * blend;
        leg.lower.rotation.x += (pose.lower - leg.lower.rotation.x) * blend;
      }
    }

    // One rise and fall per stride, highest in the moment of suspension after the leading fore.
    const lift = Math.sin(tau * (this.cycle - 0.62));
    this.body.position.y = this.ground + 0.06 * lift * motion;
    this.body.rotation.x = 0.06 * Math.sin(tau * (this.cycle - 0.2)) * motion;
    // The head and neck swing down as the forelegs land and up as the hind push off.
    const nod = Math.sin(tau * (this.cycle - 0.1));
    // Pushed, the horse stretches its head and neck further with every stride.
    this.neck.rotation.x =
      (0.02 + 0.06 * this.pushing + (0.08 + 0.06 * this.pushing) * nod) * motion;
    // The forehand rolls a touch onto the leading leg each stride, and the head swings with it.
    this.body.rotation.z = 0.018 * Math.sin(tau * (this.cycle - 0.45)) * motion;
    this.neck.rotation.z = -0.03 * Math.sin(tau * (this.cycle - 0.4)) * motion;
    this.neck.rotation.y = 0.02 * Math.sin(tau * (this.cycle - 0.3)) * motion;
    // Ears: pricked when travelling easily, flat back when driven, with a flick now and then.
    this.flick.wait -= delta;
    if (this.flick.wait <= 0) {
      this.flick = { wait: 1.5 + Math.random() * 4, phase: 0, side: Math.random() < 0.5 ? -1 : 1 };
    }
    this.flick.phase = Math.min(1, this.flick.phase + delta * 3.2);
    const flicked = Math.sin(Math.PI * this.flick.phase);
    for (const { ear, side } of this.ears) {
      const back = 0.95 * this.pushing * motion + (side === this.flick.side ? 0.5 * flicked : 0);
      ear.rotation.set(0.25 - back, side * (0.35 + 0.25 * back), side * -0.2);
    }
    this.maneFlow.uTime.value += delta;
    this.maneFlow.uFlow.value = motion;
    // The whip stroke, every other stride: the hand lifts up and out with the whip raised,
    // brings it down onto the side of the quarters behind the saddle, holds through, and
    // returns to the reins.
    const phase = (this.cycle * 0.5 + (this.strides % 2) * 0.5) % 1;
    const raise =
      phase < 0.55 ? smooth(phase / 0.55) : phase < 0.68 ? 1 - smooth((phase - 0.55) / 0.13) : 0;
    const strike =
      phase < 0.55
        ? 0
        : phase < 0.68
          ? smooth((phase - 0.55) / 0.13)
          : phase < 0.82
            ? 1
            : 1 - smooth((phase - 0.82) / 0.18);
    this.whipRaise = raise * this.whipping;
    this.whipStrike = strike * this.whipping;
    this.poseJockey(motion, lift, nod);
    // The tail: at speed the air lifts it out behind (+x raises it), the dock highest and each
    // link straighter than the last. Ripples run down it: a fast flutter from the airflow, and
    // a slower lift and drop with each stride.
    this.flutter += delta * (3 + 4 * motion);
    this.tail.forEach((link, i) => {
      const lag = 1.1 * i;
      link.rotation.x =
        (0.85 - 0.22 * i) * motion +
        (0.06 + 0.03 * i) * motion * Math.sin(tau * this.flutter - lag) +
        (0.05 + 0.02 * i) * Math.sin(tau * this.cycle * 2 - 0.9 * i);
      link.rotation.z =
        (0.04 + 0.03 * i) * Math.sin(tau * this.cycle - 0.8 * i) +
        0.05 * i * motion * Math.sin(tau * this.flutter * 0.7 - lag);
    });

    // Plant the lowest hoof on the ground (y = 0 in the horse's own frame).
    this.root.updateMatrixWorld(true);
    const inverse = this.root.matrixWorld.clone().invert();
    let lowest = Infinity;
    for (const hoof of this.hooves) {
      hoof.getWorldPosition(this.probe).applyMatrix4(inverse);
      lowest = Math.min(lowest, this.probe.y - 0.04 * this.root.scale.y);
    }
    if (Number.isFinite(lowest)) {
      const target = this.ground - lowest / this.root.scale.y;
      this.ground += (target - this.ground) * (delta > 0 ? Math.min(1, delta * 12) : 1);
      this.body.position.y = this.ground + 0.06 * lift * motion;
    }

    // Reins: a straight strap from each side of the bit to the hand, in the body's frame.
    this.root.updateMatrixWorld(true);
    this.inverse.copy(this.body.matrixWorld).invert();
    // With the whip up, both reins go to the other hand, as a jockey switches them.
    const otherHand = this.reins[0].hand
      .getWorldPosition(this.whipTarget)
      .applyMatrix4(this.inverse);
    this.reins.forEach(({ bit, hand, strap }, index) => {
      const from = bit.getWorldPosition(this.probe).applyMatrix4(this.inverse);
      const to = hand.getWorldPosition(this.probe2).applyMatrix4(this.inverse);
      if (index === 1) to.lerp(otherHand, this.whipping);
      strap.position.copy(from).add(to).multiplyScalar(0.5);
      strap.scale.y = from.distanceTo(to);
      strap.quaternion.setFromUnitVectors(this.up, to.sub(from).normalize());
    });
    // Aim the whip from the hand: back along the forearm when carried, up and out when
    // raised, and onto the side of the quarters in the stroke.
    const grip = this.reins[1].hand.getWorldPosition(this.probe).applyMatrix4(this.inverse);
    const aim = this.probe2
      .copy(WHIP_CARRY)
      .lerp(WHIP_RAISED, this.whipRaise)
      .lerp(this.whipTarget.copy(WHIP_TARGET).sub(grip).normalize(), this.whipStrike)
      .normalize();
    this.whip.quaternion.setFromUnitVectors(this.up, aim);
    this.whip.position.copy(grip).addScaledVector(aim, WHIP_LENGTH / 2 - 0.04);

    if (landed.length) {
      for (const index of landed) {
        this.strikes.push(this.hooves[index].getWorldPosition(new THREE.Vector3()));
      }
    }
  }

  /**
   * The jockey: still in the crouch when sitting; driving, the body thrusts forward and back
   * with the horse's head and the hands push up the crest; easing, sits up with quiet hands.
   * The feet stay in the irons and the hands on the reins (or the whip hand on its stroke)
   * by IK, everything in the horse's body frame.
   */
  private poseJockey(motion: number, lift: number, nod: number) {
    const push = this.pushing * (1 - this.easing) * motion;
    const bones = this.jockeyBones;
    const pelvis = bones[JOCKEY_BONE.pelvis];
    const chest = bones[JOCKEY_BONE.chest];
    const head = bones[JOCKEY_BONE.head];
    pelvis.position.set(
      PELVIS[0],
      PELVIS[1] - 0.03 * lift * motion + 0.1 * this.easing,
      PELVIS[2] + 0.06 * push * nod - 0.05 * this.easing,
    );
    pelvis.rotation.x = 0.07 * push * nod - 0.38 * this.easing;
    chest.rotation.x = 0.05 * push * nod;
    // The head stays up, eyes on the course.
    head.rotation.x = -(pelvis.rotation.x + chest.rotation.x);
    pelvis.updateMatrix();
    chest.updateMatrix();
    this.neck.updateMatrix();
    const { matrix, quaternion, target, pole } = this.ik;
    // Into the chest's space (the arms' parent): inverse of pelvis × chest.
    matrix.multiplyMatrices(pelvis.matrix, chest.matrix).invert();
    quaternion.copy(pelvis.quaternion).multiply(chest.quaternion).invert();
    for (const side of [-1, 1]) {
      const [upper, fore, fist] = JOCKEY_BONE.arm(side);
      // The grip rides on the neck; driving, the hands reach up the crest as the head goes out.
      const reach = 0.04 * nod * motion + 0.09 * push * nod;
      target
        .set(...hand(side))
        .sub(NECK_PIVOT_V)
        .addScaledVector(CREST, reach)
        .applyMatrix4(this.neck.matrix);
      target.y += 0.06 * this.easing;
      target.z -= 0.16 * this.easing;
      if (side > 0) {
        target.lerp(WHIP_HAND_RAISED, this.whipRaise).lerp(WHIP_HAND_STRUCK, this.whipStrike);
      }
      target.applyMatrix4(matrix);
      pole.copy(elbowPole(side)).applyQuaternion(quaternion);
      jockeyIk(bones[upper], bones[fore], bones[fist], target, pole);
    }
    // Legs: into the pelvis's space.
    matrix.copy(pelvis.matrix).invert();
    quaternion.copy(pelvis.quaternion).invert();
    for (const side of [-1, 1]) {
      const [thigh, shin, foot] = JOCKEY_BONE.leg(side);
      target.set(...ankle(side)).applyMatrix4(matrix);
      pole.copy(kneePole(side)).applyQuaternion(quaternion);
      jockeyIk(bones[thigh], bones[shin], bones[foot], target, pole);
    }
  }

  /**
   * Leans the horse into a bend, as a galloping horse does: `angle` in radians, + to its left.
   * Eased, so it rolls in and out of the turn.
   */
  bank(angle: number, delta: number) {
    this.lean += (angle - this.lean) * (delta > 0 ? Math.min(1, delta * 3) : 1);
    this.root.rotation.z = -this.lean;
  }

  /** Shows or hides the floating number (hidden in close-up replays). */
  showLabel(visible: boolean) {
    if (this.label) this.label.visible = visible;
  }

  /** Hooves that landed since the last call, in world space. */
  takeStrikes(): THREE.Vector3[] {
    const strikes = this.strikes;
    this.strikes = [];
    return strikes;
  }

  dispose() {
    this.root.traverse((object) => {
      if (object instanceof THREE.Mesh || object instanceof THREE.Sprite) {
        object.geometry?.dispose();
        const material = object.material as THREE.Material & {
          map?: THREE.Texture;
          alphaMap?: THREE.Texture;
        };
        material.map?.dispose();
        material.alphaMap?.dispose();
        material.dispose();
      }
    });
  }
}
