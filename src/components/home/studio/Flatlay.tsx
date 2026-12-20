"use client";

import { useTexture } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import type { MotionValue } from "motion/react";
import { useMemo, useRef } from "react";
import * as THREE from "three";

import { canvasTexture, OAK, rbox, rng, ScreenMaterial, tube, turned, type V3 } from "./kit";

/*
 * The continuity planner: a pale oak desk seen from above in early light through blinds, with the
 * plan open on a tablet among what a disaster plan is for: a helmet, a hand-crank radio, water, a
 * first-aid pouch, a torch, the evacuation map, a phone with an alert on it, and the checklist.
 * The light from the blinds drifts and steam rises from the coffee; on hover the camera comes down
 * to the tablet.
 */

export const FLATLAY_SHOT = {
  rest: { eye: [0.04, 1.12, 0.46] as V3, look: [0.02, 0, -0.02] as V3, fov: 38 },
  hover: { eye: [-0.02, 0.56, 0.26] as V3, look: [-0.03, 0, 0.0] as V3, fov: 36 },
  focus: { rest: [0, 0, 0] as V3, hover: [-0.03, 0, 0.02] as V3, range: 0.5 },
  sway: 0.01,
  exposure: 0.95,
  environment: 0.35,
};

const font = (weight: number, size: number) =>
  `${weight} ${size}px 'Hiragino Sans', 'Hiragino Kaku Gothic ProN', 'Noto Sans JP', 'Helvetica Neue', Arial, sans-serif`;

/* Paper ------------------------------------------------------------------------------------ */

function checklistTexture() {
  return canvasTexture(1024, 720, (ctx) => {
    ctx.fillStyle = "#f4f1ea";
    ctx.fillRect(0, 0, 1024, 720);
    ctx.fillStyle = "rgba(0,0,0,0.07)";
    ctx.fillRect(508, 0, 8, 720);
    const random = rng(3);
    ctx.fillStyle = "#24345c";
    ctx.font = font(600, 34);
    ctx.fillText("事業継続 チェック", 50, 70);
    for (const x0 of [50, 568]) {
      for (let i = 0; i < 9; i++) {
        const y = 130 + i * 64;
        ctx.strokeStyle = "rgba(40,60,110,0.12)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x0 - 16, y + 20);
        ctx.lineTo(x0 + 420, y + 20);
        ctx.stroke();
        if (x0 === 50 || i < 5) {
          ctx.strokeStyle = "#24345c";
          ctx.lineWidth = 3;
          ctx.strokeRect(x0, y - 16, 24, 24);
          if (x0 === 50 && i < 6) {
            ctx.strokeStyle = "#c0392b";
            ctx.beginPath();
            ctx.moveTo(x0 + 4, y - 4);
            ctx.lineTo(x0 + 12, y + 6);
            ctx.lineTo(x0 + 30, y - 24);
            ctx.stroke();
          }
          // A line of handwriting: a run of short strokes.
          ctx.strokeStyle = "#24345c";
          ctx.lineWidth = 3;
          ctx.beginPath();
          let x = x0 + 44;
          const end = x0 + 170 + random() * 220;
          ctx.moveTo(x, y);
          while (x < end) {
            x += 5 + random() * 9;
            ctx.lineTo(x, y - 8 + random() * 14);
          }
          ctx.stroke();
        }
      }
    }
  });
}

/** The ward's evacuation map: streets, a park, the river and the route marked in red. */
function mapTexture() {
  return canvasTexture(1024, 768, (ctx) => {
    ctx.fillStyle = "#f2efe6";
    ctx.fillRect(0, 0, 1024, 768);
    ctx.fillStyle = "#e3ded1";
    const random = rng(21);
    for (let i = 0; i < 70; i++) {
      ctx.fillRect(random() * 1024, random() * 768, 40 + random() * 90, 30 + random() * 70);
    }
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 16;
    for (let x = 60; x < 1024; x += 150) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + 40, 768);
      ctx.stroke();
    }
    for (let y = 80; y < 768; y += 140) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(1024, y - 30);
      ctx.stroke();
    }
    ctx.fillStyle = "#cfe0c3";
    ctx.fillRect(640, 300, 220, 170);
    ctx.strokeStyle = "#b9d4e8";
    ctx.lineWidth = 46;
    ctx.beginPath();
    ctx.moveTo(0, 650);
    ctx.bezierCurveTo(300, 560, 600, 740, 1024, 620);
    ctx.stroke();
    ctx.strokeStyle = "#d8262c";
    ctx.lineWidth = 9;
    ctx.setLineDash([22, 12]);
    ctx.beginPath();
    ctx.moveTo(140, 150);
    ctx.lineTo(260, 145);
    ctx.lineTo(290, 380);
    ctx.lineTo(700, 370);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#1f8a4c";
    ctx.beginPath();
    ctx.moveTo(750, 330);
    ctx.lineTo(790, 400);
    ctx.lineTo(710, 400);
    ctx.fill();
    ctx.fillStyle = "#d8262c";
    ctx.beginPath();
    ctx.arc(140, 150, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#1a1a1a";
    ctx.font = font(700, 40);
    ctx.fillText("避難経路図", 40, 60);
    // Fold lines.
    ctx.fillStyle = "rgba(0,0,0,0.06)";
    ctx.fillRect(510, 0, 4, 768);
    ctx.fillRect(0, 382, 1024, 4);
  });
}

/** A phone's lock screen with an earthquake early warning on it. */
function alertTexture() {
  return canvasTexture(390, 844, (ctx) => {
    const g = ctx.createLinearGradient(0, 0, 0, 844);
    g.addColorStop(0, "#1c2333");
    g.addColorStop(1, "#0b0e15");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 390, 844);
    ctx.fillStyle = "#ffffff";
    ctx.font = font(300, 84);
    ctx.textAlign = "center";
    ctx.fillText("6:42", 195, 190);
    ctx.font = font(400, 20);
    ctx.fillText("3月11日 火曜日", 195, 92);
    ctx.textAlign = "left";
    ctx.fillStyle = "rgba(245,245,247,0.92)";
    ctx.beginPath();
    ctx.roundRect(18, 250, 354, 150, 24);
    ctx.fill();
    ctx.fillStyle = "#d8262c";
    ctx.beginPath();
    ctx.roundRect(36, 270, 36, 36, 8);
    ctx.fill();
    ctx.fillStyle = "#111";
    ctx.font = font(700, 20);
    ctx.fillText("緊急地震速報", 86, 295);
    ctx.font = font(400, 17);
    ctx.fillStyle = "#333";
    ctx.fillText("強い揺れに備えてください。", 36, 340);
    ctx.fillText("事業継続計画を確認", 36, 370);
  });
}

/* Objects ---------------------------------------------------------------------------------- */

/** A hard hat: shell, brim peaked at the front, three ribs over the crown and a white band. */
function Helmet() {
  const g = useMemo(() => {
    const shell = turned(
      [
        [0.1, 0.02],
        [0.115, 0.008],
        [0.148, 0.0],
        [0.155, 0.004],
        [0.15, 0.012],
        [0.12, 0.018],
        [0.118, 0.035],
        [0.11, 0.07],
        [0.095, 0.1],
        [0.07, 0.122],
        [0.035, 0.133],
        [0.0, 0.135],
      ],
      64,
    );
    shell.scale(1, 1, 1.18);
    const rib = new THREE.TorusGeometry(0.1, 0.007, 10, 48, Math.PI);
    rib.rotateY(Math.PI / 2);
    rib.scale(1, 1.3, 1.16);
    rib.translate(0, 0.008, 0);
    const band = new THREE.CylinderGeometry(0.1195, 0.1195, 0.022, 64, 1, true);
    band.scale(1, 1, 1.18);
    return { shell, rib, band };
  }, []);
  const yellow = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#f1b417",
        roughness: 0.32,
        clearcoat: 0.7,
        clearcoatRoughness: 0.2,
      }),
    [],
  );
  return (
    <group position={[-0.33, 0, -0.27]} rotation={[0, 0.55, 0]}>
      <mesh geometry={g.shell} material={yellow} castShadow receiveShadow />
      <mesh geometry={g.rib} material={yellow} scale={[1, 1.02, 1.0]} castShadow />
    </group>
  );
}

function Radio() {
  const grille = useMemo(
    () =>
      canvasTexture(256, 160, (ctx) => {
        ctx.fillStyle = "#2a2a2c";
        ctx.fillRect(0, 0, 256, 160);
        ctx.fillStyle = "#0e0e10";
        for (let y = 8; y < 160; y += 12)
          for (let x = 8; x < 256; x += 12) {
            ctx.beginPath();
            ctx.arc(x, y, 3.5, 0, Math.PI * 2);
            ctx.fill();
          }
      }),
    [],
  );
  const handle = useMemo(
    () =>
      tube(
        [
          [-0.075, 0.03, -0.02],
          [-0.075, 0.065, -0.02],
          [0.075, 0.065, -0.02],
          [0.075, 0.03, -0.02],
        ],
        0.006,
      ),
    [],
  );
  return (
    <group position={[0.36, 0, -0.02]} rotation={[0, -0.25, 0]}>
      <mesh position={[0, 0.03, 0]} castShadow receiveShadow>
        <primitive object={rbox(0.17, 0.06, 0.1, 0.014)} attach="geometry" />
        <meshStandardMaterial color="#e2662a" roughness={0.45} />
      </mesh>
      <mesh position={[-0.02, 0.0605, 0.0]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[0.1, 0.065]} />
        <meshStandardMaterial map={grille} roughness={0.6} />
      </mesh>
      <mesh position={[0.058, 0.063, 0.01]} castShadow>
        <cylinderGeometry args={[0.014, 0.014, 0.01, 24]} />
        <meshStandardMaterial color="#1b1b1d" roughness={0.4} />
      </mesh>
      <mesh geometry={handle} castShadow>
        <meshStandardMaterial color="#1b1b1d" roughness={0.4} />
      </mesh>
      {/* The antenna, folded down along the top. */}
      <mesh position={[0.0, 0.066, 0.043]} rotation={[0, 0, Math.PI / 2]} castShadow>
        <cylinderGeometry args={[0.003, 0.003, 0.19, 8]} />
        <meshStandardMaterial color="#cfd2d6" metalness={1} roughness={0.2} />
      </mesh>
    </group>
  );
}

/** A 2-litre bottle of stored water, lying on its side. */
function Water() {
  const g = useMemo(
    () =>
      turned(
        [
          [0.0, 0.0],
          [0.048, 0.002],
          [0.052, 0.02],
          [0.052, 0.21],
          [0.046, 0.25],
          [0.03, 0.28],
          [0.016, 0.295],
          [0.016, 0.31],
          [0.0, 0.31],
        ],
        48,
      ),
    [],
  );
  return (
    <group position={[0.4, 0.052, 0.2]} rotation={[0, 1.35, Math.PI / 2]}>
      <mesh geometry={g} castShadow>
        <meshPhysicalMaterial
          color="#e9f2f7"
          roughness={0.05}
          transmission={0.92}
          thickness={0.04}
          ior={1.4}
        />
      </mesh>
      <mesh position={[0, 0.12, 0]}>
        <cylinderGeometry args={[0.0525, 0.0525, 0.09, 48, 1, true]} />
        <meshStandardMaterial color="#2f6fb4" roughness={0.5} side={THREE.DoubleSide} />
      </mesh>
      <mesh position={[0, 0.315, 0]} castShadow>
        <cylinderGeometry args={[0.017, 0.017, 0.02, 24]} />
        <meshStandardMaterial color="#2f6fb4" roughness={0.4} />
      </mesh>
    </group>
  );
}

function FirstAid() {
  return (
    <group position={[0.3, 0, -0.33]} rotation={[0, 0.35, 0]}>
      <mesh position={[0, 0.035, 0]} castShadow receiveShadow>
        <primitive object={rbox(0.19, 0.07, 0.13, 0.03, 5)} attach="geometry" />
        <meshPhysicalMaterial color="#c42a2a" roughness={0.75} sheen={0.6} sheenColor="#ff8080" />
      </mesh>
      {[
        [0.06, 0.018],
        [0.018, 0.06],
      ].map(([w, d], i) => (
        <mesh key={i} position={[0, 0.0705, 0]}>
          <boxGeometry args={[w, 0.002, d]} />
          <meshStandardMaterial color="#f5f3ef" roughness={0.6} />
        </mesh>
      ))}
    </group>
  );
}

function Torch() {
  return (
    <group position={[-0.17, 0.019, 0.36]} rotation={[0, 0.5, Math.PI / 2]}>
      <mesh castShadow>
        <cylinderGeometry args={[0.017, 0.017, 0.13, 32]} />
        <meshStandardMaterial color="#1c1d21" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0.08, 0]} castShadow>
        <cylinderGeometry args={[0.024, 0.018, 0.04, 32]} />
        <meshStandardMaterial color="#1c1d21" metalness={0.7} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.101, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.021, 32]} />
        <meshPhysicalMaterial color="#dfe6ea" roughness={0.05} metalness={0.4} />
      </mesh>
    </group>
  );
}

function Mug({ steam }: { steam: React.RefObject<THREE.Mesh | null> }) {
  const body = useMemo(
    () =>
      turned([
        [0.0, 0.0],
        [0.036, 0.0],
        [0.041, 0.006],
        [0.043, 0.09],
        [0.039, 0.09],
        [0.037, 0.012],
        [0.0, 0.012],
      ]),
    [],
  );
  const wisp = useMemo(
    () =>
      canvasTexture(128, 256, (ctx) => {
        const random = rng(8);
        for (let i = 0; i < 14; i++) {
          const x = 64 + (random() - 0.5) * 40;
          const y = 40 + random() * 180;
          const r = 14 + random() * 26;
          const g = ctx.createRadialGradient(x, y, 0, x, y, r);
          g.addColorStop(0, "rgba(255,255,255,0.12)");
          g.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = g;
          ctx.fillRect(x - r, y - r, r * 2, r * 2);
        }
      }),
    [],
  );
  const ceramic = useMemo(
    () =>
      new THREE.MeshPhysicalMaterial({
        color: "#edeae4",
        roughness: 0.25,
        clearcoat: 0.7,
        side: THREE.DoubleSide,
      }),
    [],
  );
  return (
    <group position={[-0.36, 0, 0.06]}>
      <mesh geometry={body} material={ceramic} castShadow receiveShadow />
      <mesh position={[0.05, 0.05, 0]} material={ceramic} castShadow>
        <torusGeometry args={[0.022, 0.006, 10, 24]} />
      </mesh>
      <mesh position={[0, 0.078, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.038, 40]} />
        <meshPhysicalMaterial color="#2a170c" roughness={0.08} clearcoat={1} />
      </mesh>
      <mesh ref={steam} position={[0, 0.16, 0]}>
        <planeGeometry args={[0.09, 0.18]} />
        <meshBasicMaterial map={wisp} transparent depthWrite={false} opacity={0.7} />
      </mesh>
    </group>
  );
}

/* The scene -------------------------------------------------------------------------------- */

export function Flatlay({ progress }: { progress: MotionValue<number> }) {
  const oak = useTexture(
    { map: `${OAK}_diff.webp`, roughnessMap: `${OAK}_rough.webp`, normalMap: `${OAK}_nor.webp` },
    (t) => {
      for (const tex of Array.isArray(t) ? t : [t]) {
        tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
        tex.repeat.set(1.3, 1.3);
        tex.anisotropy = 16;
      }
    },
  );
  const plan = useTexture("/work/continuity/core-business.webp", (t) => {
    (t as THREE.Texture).colorSpace = THREE.SRGBColorSpace;
  });
  const paper = useMemo(
    () => ({ checklist: checklistTexture(), map: mapTexture(), alert: alertTexture() }),
    [],
  );
  const blinds = useMemo(
    () =>
      canvasTexture(512, 512, (ctx) => {
        ctx.fillStyle = "#000";
        ctx.fillRect(0, 0, 512, 512);
        ctx.filter = "blur(5px)";
        ctx.fillStyle = "#fff";
        for (let y = 8; y < 512; y += 40) ctx.fillRect(-20, y, 552, 25);
      }),
    [],
  );
  const sun = useRef<THREE.SpotLight>(null);
  const steam = useRef<THREE.Mesh>(null);
  const aim = useMemo(() => new THREE.Object3D(), []);
  const state = useRef({ t: 0 });
  useFrame(({ camera }, dt) => {
    state.current.t += Math.min(dt, 0.05);
    const t = state.current.t;
    // The blinds stir, so their light drifts across the desk.
    if (sun.current) {
      sun.current.position.set(
        -1.5 + 0.05 * Math.sin(t * 0.33),
        2.3,
        -1.1 + 0.04 * Math.sin(t * 0.21 + 1),
      );
    }
    if (steam.current) {
      steam.current.quaternion.copy(camera.quaternion);
      const s = 1 + 0.08 * Math.sin(t * 0.9);
      steam.current.scale.set(s, 1 + 0.12 * Math.sin(t * 0.6), 1);
      steam.current.position.y = 0.16 + 0.01 * Math.sin(t * 0.7);
    }
    void progress;
  });
  const TW = 0.27;
  const TH = TW / 1.6;
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[3, 3]} />
        <meshStandardMaterial
          map={oak.map}
          normalMap={oak.normalMap}
          roughnessMap={oak.roughnessMap}
          color="#d8cfc0"
        />
      </mesh>

      {/* The evacuation map, folded open under the torch. */}
      <mesh position={[-0.2, 0.0008, 0.28]} rotation={[-Math.PI / 2, 0, 0.12]} receiveShadow>
        <planeGeometry args={[0.3, 0.225]} />
        <meshStandardMaterial map={paper.map} roughness={0.95} />
      </mesh>

      {/* The tablet with the plan open. */}
      <group position={[-0.02, 0, 0.02]} rotation={[0, 0.06, 0]}>
        <mesh position={[0, 0.0035, 0]} castShadow receiveShadow>
          <primitive object={rbox(TW + 0.018, 0.007, TH + 0.018, 0.012)} attach="geometry" />
          <meshStandardMaterial color="#2b2c30" metalness={0.6} roughness={0.35} />
        </mesh>
        <mesh position={[0, 0.0072, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[TW, TH]} />
          <ScreenMaterial map={plan} level={0.88} />
        </mesh>
        {/* A sticky note on its corner. */}
        <mesh position={[0.135, 0.0085, -0.085]} rotation={[0, 0.3, 0]} castShadow>
          <boxGeometry args={[0.065, 0.001, 0.065]} />
          <meshStandardMaterial color="#ffd75e" roughness={0.9} />
        </mesh>
      </group>

      {/* The checklist, open, with a pen across it. */}
      <group position={[0.03, 0, -0.29]} rotation={[0, -0.08, 0]}>
        <mesh position={[0, 0.003, 0]} castShadow receiveShadow>
          <primitive object={rbox(0.31, 0.006, 0.215, 0.005)} attach="geometry" />
          <meshStandardMaterial color="#23365c" roughness={0.8} />
        </mesh>
        <mesh position={[0, 0.0063, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
          <planeGeometry args={[0.298, 0.207]} />
          <meshStandardMaterial map={paper.checklist} roughness={0.95} />
        </mesh>
        <mesh position={[0.1, 0.012, 0.02]} rotation={[Math.PI / 2, 0, 0.6]} castShadow>
          <cylinderGeometry args={[0.0055, 0.0055, 0.14, 16]} />
          <meshStandardMaterial color="#1d1f24" metalness={0.5} roughness={0.3} />
        </mesh>
      </group>

      {/* The phone, with the warning on its lock screen. */}
      <group position={[0.14, 0, 0.27]} rotation={[0, -0.2, 0]}>
        <mesh position={[0, 0.004, 0]} castShadow receiveShadow>
          <primitive object={rbox(0.074, 0.008, 0.152, 0.01)} attach="geometry" />
          <meshStandardMaterial color="#1a1b1e" metalness={0.5} roughness={0.3} />
        </mesh>
        <mesh position={[0, 0.0082, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <planeGeometry args={[0.068, 0.146]} />
          <ScreenMaterial map={paper.alert} level={0.95} />
        </mesh>
      </group>

      <Helmet />
      <Radio />
      <Water />
      <FirstAid />
      <Torch />
      <Mug steam={steam} />

      {/* Early light through blinds, and a soft sky. */}
      <primitive object={aim} position={[0.02, 0, 0.02]} />
      <spotLight
        ref={sun}
        target={aim}
        position={[-1.5, 2.3, -1.1]}
        angle={0.4}
        penumbra={0.25}
        intensity={5.5}
        decay={0}
        color="#fff1dc"
        map={blinds}
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0002}
        shadow-normalBias={0.006}
        shadow-camera-near={1}
        shadow-camera-far={6}
      />
      <hemisphereLight args={["#dde6ff", "#5a5048", 0.5]} />
    </group>
  );
}
