"use client";

import type { MotionValue } from "motion/react";
import { useEffect, useRef } from "react";
import * as THREE from "three";

import { FIELD } from "./field";
import { SKY_FILL, applyAtmosphere, sceneLight } from "./replay/atmosphere";
import { HorseFigure } from "./replay/horseModel";
import { courseElevation } from "./replay/lib/courseElevation";
import { COURSE_PROFILES } from "./replay/lib/courseProfiles";
import { replayAtmosphere } from "./replay/lib/replayAtmosphere";
import type { ScenarioCourse } from "./replay/lib/types";
import { ReplayPost } from "./replay/postFx";
import { SurfaceEffects } from "./replay/surfaceEffects";
import { LANE_WIDTH } from "./replay/track";
import { buildVenueTracks, disposeScene, loadVenueCourses } from "./replay/venueCourses";
import { buildVenue } from "./replay/venueScene";
import { STOPS } from "./story";

/*
 * Tokyo Racecourse's turf course, drawn by KeibaGo's own replay engine (./replay): the venue's
 * real rails, stands and surroundings, the product's light and sky, its horses and jockeys. This
 * file only directs it. The field gallops round the course without end, in the formation the
 * story gave it, and the page's scroll chooses where the camera stands.
 */

/* The race ------------------------------------------------------------------------------- */

const VENUE = "東京";
/** The card the scene is lit for: a clear early-November afternoon, as on keibago.ai's homepage. */
const CONDITIONS = {
  circuit: "JRA",
  venueName: VENUE,
  raceDate: "2026-11-01",
  postTime: "13:20",
  weather: "晴",
  going: "良",
} as const;

const profile =
  COURSE_PROFILES.find((item) => item.venue === VENUE && item.surface === "turf") ?? null;
const LAP = profile?.lapLength ?? 2083.1;
const HOME = profile?.homeStraight ?? 525.9;

/** Tokyo's turf course. The real rail comes from its outline; the oval is only the fallback. */
const COURSE: ScenarioCourse = {
  distance: 2400,
  surface: "turf",
  geometry: {
    kind: "oval",
    direction: "左",
    lap: LAP,
    straight: HOME,
    radius: (LAP - 2 * HOME) / (2 * Math.PI),
    homeStraight: HOME,
  },
  elevation: courseElevation(profile),
  outlineKey: [VENUE, "turf", "", "左"].join("|"),
};

const LENGTH = 2.4; // one length (馬身)
const PACE = 16.6; // m/s, the product's turf pace

const smooth = (t: number) => t * t * (3 - 2 * t);
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/* Camera --------------------------------------------------------------------------------- */

/**
 * A camera position for one stop. `track` shots ride with the field: metres ahead of its middle,
 * out from the inner rail and above the turf, looking at a point given the same way. The `loop`
 * shot stands still, high over the whole course.
 */
type Shot =
  | {
      kind: "track";
      on: number;
      out: number;
      up: number;
      lookOn: number;
      lookOut: number;
      lookUp: number;
      fov: number;
    }
  | { kind: "loop"; fov: number };

const SHOTS: Record<(typeof STOPS)[number]["shot"], Shot> = {
  // Wide from the infield side: the field, the rails and the stand beyond.
  wide: { kind: "track", on: 22, out: -22, up: 5.4, lookOn: -3, lookOut: 10, lookUp: 3.4, fov: 26 },
  // The broadcast pan: a long lens from the stand side, over the outer rail.
  side: { kind: "track", on: 3, out: 46, up: 5, lookOn: -1, lookOut: 6, lookUp: 1.6, fov: 19 },
  // In close on the leaders, from ahead and a little outside.
  close: {
    kind: "track",
    on: 13,
    out: 11,
    up: 1.9,
    lookOn: -2.5,
    lookOut: 3,
    lookUp: 1.6,
    fov: 22,
  },
  // Above and behind, looking down the field: every runner in view.
  high: { kind: "track", on: -26, out: 5, up: 17, lookOn: 0, lookOut: 4.5, lookUp: 0.5, fov: 28 },
  // Head-on down a long lens, as they come to the line.
  headon: { kind: "track", on: 92, out: 6, up: 3.2, lookOn: -4, lookOut: 5, lookUp: 1.5, fov: 6.2 },
  // Low from inside the rail, the field going by.
  infield: {
    kind: "track",
    on: 17,
    out: -14,
    up: 2.8,
    lookOn: -2,
    lookOut: 5,
    lookUp: 1.9,
    fov: 30,
  },
  // The whole course from the air.
  loop: { kind: "loop", fov: 40 },
};

/** The aerial shot's trail: how many segments, and how far back round the course it reaches. */
const TRAIL = 70;
const TRAIL_LENGTH = 420;

type SceneProps = {
  /**
   * 0–1 through the story (see STOPS); the camera eases from one stop's shot to the next.
   * 0 to −1 pushes in on the opening shot instead (the homepage tile's hover).
   */
  progress: MotionValue<number>;
  running: boolean;
  /** Loading progress, 0–100. */
  onProgress?: (percent: number) => void;
  /** Built, compiled and drawn: safe to reveal. */
  onReady?: () => void;
};

export default function RaceScene({ progress, running, onProgress, onReady }: SceneProps) {
  const mountRef = useRef<HTMLDivElement>(null);
  // What the frame loop reads each frame, kept current without rebuilding the scene.
  const live = useRef({ progress, running, onProgress, onReady });
  useEffect(() => {
    live.current = { progress, running, onProgress, onReady };
  }, [progress, running, onProgress, onReady]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return undefined;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      live.current.onProgress?.(6);
      // The venue's rails and surroundings (public/venue-scenery/tokyo.json), then a breath so
      // the loading screen paints before the build blocks.
      const venueCourses = await loadVenueCourses(COURSE.outlineKey);
      if (disposed) return;
      live.current.onProgress?.(30);
      await nextFrame();
      await nextFrame();
      if (disposed) return;

      // A phone gets the plain picture: no effects pass, a smaller photograph of the ground.
      const lite = window.matchMedia("(pointer: coarse)").matches;
      const atmosphere = replayAtmosphere(CONDITIONS);
      const light = sceneLight(atmosphere);

      const renderer = new THREE.WebGLRenderer({ antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, lite ? 1.5 : 2));
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = light.exposure;
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.domElement.style.display = "block";
      mount.appendChild(renderer.domElement);

      const scene = new THREE.Scene();
      const fog = new THREE.Fog(light.horizon, light.fogNear, light.fogFar);
      scene.fog = fog;
      scene.add(
        new THREE.HemisphereLight(
          light.hemiSky,
          light.hemiGround,
          light.hemiIntensity * (lite ? 1 : SKY_FILL.hemisphere),
        ),
      );
      const sun = new THREE.DirectionalLight(light.sunColor, light.sunIntensity);
      const sunOffset = light.lightDirection.clone().multiplyScalar(180);
      sun.castShadow = true;
      sun.shadow.intensity = light.shadowIntensity;
      sun.shadow.mapSize.set(lite ? 1024 : 2048, lite ? 1024 : 2048);
      sun.shadow.bias = -0.0004;
      sun.shadow.normalBias = 0.02;
      Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, far: 400 });
      scene.add(sun, sun.target);

      const { track, siblings } = buildVenueTracks(COURSE, "turf", venueCourses);
      const venue = buildVenue(scene, track, "turf", siblings, {
        venue: VENUE,
        card: null,
        wetness: atmosphere.wetness,
        scenery: venueCourses.scenery,
        night: atmosphere.night,
        photo: true,
        photoSide: lite ? 2048 : undefined,
      });
      const skyLight = applyAtmosphere(renderer, scene, venue.sky, light, atmosphere, !lite);
      // Kickback from every hoof, and the grass grown round the field.
      const effects = new SurfaceEffects(
        scene,
        track,
        "turf",
        venue.courseMap ?? undefined,
        atmosphere.wetness,
        siblings.map((sibling) => sibling.track),
        venue.scenery?.bare ?? null,
        venue.sand,
        venue.photo,
      );
      effects.setLight(
        new THREE.Color(1, 1, 1)
          .lerp(light.sunColor, 0.35)
          .multiplyScalar(1 - 0.22 * atmosphere.cloud),
      );
      live.current.onProgress?.(55);

      // The horses, one a task, so the loading screen keeps moving.
      const figures: HorseFigure[] = [];
      for (const runner of FIELD) {
        await nextFrame();
        if (disposed) break;
        const figure = new HorseFigure({
          horseNumber: runner.number,
          horseName: runner.name,
          bracket: runner.bracket,
          coatColor: runner.coat,
        });
        figure.root.rotation.order = "YXZ";
        scene.add(figure.root);
        figures.push(figure);
        live.current.onProgress?.(55 + (38 * figures.length) / FIELD.length);
      }

      const camera = new THREE.PerspectiveCamera(26, 1, 0.5, 9000);
      const post = new ReplayPost(renderer, scene, camera, {
        night: atmosphere.night,
        lite,
        onEase: (ratio) => {
          renderer.setPixelRatio(ratio);
          resize();
        },
      });

      // Turf Vision shows the race live, as it does on course: a long-lens shot of the leaders
      // from the stand side, drawn small every few frames.
      const screen = venue.screen;
      const feed =
        screen && !lite
          ? (() => {
              const { width, height } = screen.geometry.parameters;
              const target = new THREE.WebGLRenderTarget(
                512,
                Math.max(48, Math.round((512 * height) / width)),
                { type: THREE.HalfFloatType },
              );
              const idle = screen.material.map;
              screen.material.map = target.texture;
              screen.material.needsUpdate = true;
              return {
                target,
                idle,
                lens: new THREE.PerspectiveCamera(7, width / height, 1, 4000),
              };
            })()
          : null;

      // The aerial shot's trail: a ribbon on the turf behind the field, fading back.
      const trail = (() => {
        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute(
          "position",
          new THREE.BufferAttribute(new Float32Array((TRAIL + 1) * 2 * 3), 3),
        );
        const fade = new Float32Array((TRAIL + 1) * 2 * 3);
        const index: number[] = [];
        for (let i = 0; i <= TRAIL; i++) {
          fade.fill((1 - i / TRAIL) ** 2, i * 6, i * 6 + 6);
          if (i < TRAIL) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
        }
        geometry.setAttribute("color", new THREE.BufferAttribute(fade, 3));
        geometry.setIndex(index);
        const material = new THREE.MeshBasicMaterial({
          color: "#ffffff",
          vertexColors: true,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          fog: false,
          blending: THREE.AdditiveBlending,
          side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.frustumCulled = false;
        mesh.visible = false;
        mesh.renderOrder = 5;
        scene.add(mesh);
        return { geometry, material, mesh };
      })();

      // The course from the air: where its middle is, how far it reaches, which way it lies.
      const aerial = (() => {
        const points = Array.from(
          { length: 120 },
          (_, i) => track.at((i / 120) * track.lapLength, track.width / 2).position,
        );
        const centre = points
          .reduce((sum, p) => sum.add(p), new THREE.Vector3())
          .multiplyScalar(1 / points.length);
        let [xx, zz, xz] = [0, 0, 0];
        for (const p of points) {
          xx += (p.x - centre.x) ** 2;
          zz += (p.z - centre.z) ** 2;
          xz += (p.x - centre.x) * (p.z - centre.z);
        }
        const angle = 0.5 * Math.atan2(2 * xz, xx - zz);
        const along = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
        const across = new THREE.Vector3(-along.z, 0, along.x);
        const reach = Math.max(...points.map((p) => Math.abs(p.clone().sub(centre).dot(along))));
        // Look from the stand's side of the course, so the home straight is nearest.
        const home = track.racePoint(COURSE.distance - HOME / 2, COURSE.distance, 0).position;
        if (home.sub(centre).dot(across) < 0) across.negate();
        return { centre, along, across, reach };
      })();

      function resize() {
        const width = mount!.clientWidth;
        const height = mount!.clientHeight;
        renderer.setSize(width, height);
        post.setSize(width, height);
        camera.aspect = width / Math.max(1, height);
        camera.updateProjectionMatrix();
      }
      resize();
      const observer = new ResizeObserver(resize);
      observer.observe(mount);

      /* The frame loop --------------------------------------------------------------------- */

      const state = {
        // The leader, metres round the course: on the home straight, in front of the stand.
        u: track.racePoint(COURSE.distance - HOME * 0.62, COURSE.distance, 0).u,
        t: 0,
        position: new THREE.Vector3(),
        look: new THREE.Vector3(),
        started: false,
        frames: 0,
      };
      const clock = new THREE.Clock();
      const UP = new THREE.Vector3(0, 1, 0);
      const scratch = {
        a: new THREE.Vector3(),
        b: new THREE.Vector3(),
        c: new THREE.Vector3(),
        d: new THREE.Vector3(),
      };
      const forward = new THREE.Vector3();
      const field: THREE.Vector3[] = [];
      let frameId = 0;

      /** A point at u, `out` metres from the inner rail and `up` above the turf there. */
      const place = (u: number, out: number, up: number, target: THREE.Vector3) => {
        // On the course the track gives the true surface; off it, step out from the rail.
        const onCourse = out >= 0 && out <= track.width;
        const base = track.at(u, onCourse ? out : 0);
        target.copy(base.position);
        if (!onCourse) target.addScaledVector(track.outward(base.heading), out);
        target.y = base.position.y + up;
      };

      const tick = () => {
        frameId = requestAnimationFrame(tick);
        const elapsed = clock.getDelta();
        // Off screen: draw nothing and let no race time pass. (Until it has been revealed once
        // it draws regardless, so a tile below the fold still reports that it is ready.)
        if (!live.current.running && state.frames >= 4) return;
        const dt = Math.min(elapsed, 0.05);
        state.t += dt;
        state.u = (state.u + PACE * dt) % track.lapLength;
        const raw = live.current.progress.get();
        const p = clamp01(raw);
        // Below zero is the homepage tile's hover: the same wide shot, eased a little closer.
        const push = smooth(clamp01(-raw));

        // The story's back-straight formation until the tickets, then the order at the line.
        const position = p * (STOPS.length - 1);
        const late = smooth(clamp01(position - 3));

        /* Horses ---------------------------------------------------------------------------- */
        field.length = 0;
        let middle = 0;
        let leadHeading = 0;
        FIELD.forEach((runner, i) => {
          const figure = figures[i];
          // Each runner drifts a little in its place, so the field breathes.
          const sway = Math.sin(state.t * (0.21 + i * 0.037) + i * 1.7);
          const drift = Math.sin(state.t * (0.13 + i * 0.021) + i * 0.9);
          const gap =
            (runner.mid.gap + (runner.late.gap - runner.mid.gap) * late) * LENGTH + sway * 0.7;
          const lane =
            0.6 +
            (runner.mid.lane + (runner.late.lane - runner.mid.lane) * late) * LANE_WIDTH +
            drift * 0.25;
          const u = state.u - gap;
          middle += gap / FIELD.length;
          const here = track.at(u, lane);
          const ahead = track.at(u + 6, lane);
          figure.root.position.copy(here.position);
          // Nose up on a climb; leant into the bend by what balances it at racing speed.
          figure.root.rotation.set(
            -Math.atan((ahead.position.y - here.position.y) / 6),
            here.heading,
            0,
          );
          const turn = Math.atan2(
            Math.sin(ahead.heading - here.heading),
            Math.cos(ahead.heading - here.heading),
          );
          figure.bank(
            THREE.MathUtils.clamp(Math.atan((PACE * PACE * (turn / 6)) / 9.8), -0.3, 0.3),
            dt,
          );
          // The leaders are driven once they turn for home; the rest sit.
          const ride = late > 0.5 ? (runner.late.gap < 3.5 ? "whip" : "push") : "sit";
          const stride = 1 + (late > 0.5 ? 0.04 : 0) + sway * 0.015;
          figure.update(dt, stride, ride);
          for (const hoof of figure.takeStrikes()) effects.strike(hoof, here.heading, stride);
          field.push(figure.root.position);
          if (i === 0) leadHeading = here.heading;
        });
        const centreU = state.u - middle;

        /* Camera ---------------------------------------------------------------------------- */
        const aspect = camera.aspect;
        // A narrower frame still has to fit the field's width: stand a little further back, and
        // open the lens for the rest (standing far back would put the camera in the stand).
        const need = Math.max(1, 1.55 / aspect);
        const reach = Math.min(1.25, need);
        const widen = (fov: number) =>
          Math.min(
            64,
            THREE.MathUtils.radToDeg(
              2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(fov) / 2) * (need / reach)),
            ),
          );
        const pose = (shot: Shot, eye: THREE.Vector3, look: THREE.Vector3) => {
          if (shot.kind === "loop") {
            // Across the course on a wide frame; along it on an upright one, so it runs up the
            // screen. High enough either way to hold the whole lap.
            const upright = aspect < 0.9;
            look.copy(aerial.centre);
            eye
              .copy(aerial.centre)
              .addScaledVector(
                upright ? aerial.along : aerial.across,
                aerial.reach * (upright ? 1.7 : 1.45),
              )
              .addScaledVector(UP, aerial.reach * (upright ? 1.3 : 1.5));
            return upright ? 50 : widen(shot.fov);
          }
          place(centreU + shot.lookOn, shot.lookOut, shot.lookUp, look);
          place(centreU + shot.on, shot.out, shot.up, eye);
          // Scale the stand-off from the look point, keeping the angle.
          eye.sub(look).multiplyScalar(reach).add(look);
          return widen(shot.fov);
        };
        const index = Math.min(STOPS.length - 2, Math.floor(position));
        const blend = smooth(smooth(position - index));
        const fovA = pose(SHOTS[STOPS[index].shot], scratch.a, scratch.b);
        const fovB = pose(SHOTS[STOPS[index + 1].shot], scratch.c, scratch.d);
        scratch.a.lerp(scratch.c, blend);
        scratch.b.lerp(scratch.d, blend);
        if (push > 0) {
          // Move in along the line of sight and settle slightly lower: no change of side or angle.
          scratch.a
            .sub(scratch.b)
            .multiplyScalar(1 - 0.3 * push)
            .add(scratch.b);
          scratch.a.y -= 0.9 * push;
        }
        // A little weight on the camera head, so it never snaps.
        const ease = state.started ? 1 - Math.exp(-dt * 7) : 1;
        state.position.lerp(scratch.a, ease);
        state.look.lerp(scratch.b, ease);
        state.started = true;
        camera.position.copy(state.position);
        camera.lookAt(state.look);
        const fov = fovA + (fovB - fovA) * blend;
        if (Math.abs(camera.fov - fov) > 0.01) {
          camera.fov = fov;
          camera.updateProjectionMatrix();
        }
        venue.updateOcclusion(camera.position, state.look);

        // From the air the haze is pushed back, so the whole course reads.
        const lift = smooth(clamp01((camera.position.y - state.look.y - 60) / 300));
        fog.near = light.fogNear + 1400 * lift;
        fog.far = light.fogFar + 4000 * lift;
        // Numbers float over the runners, except in close, where the saddle cloths carry them.
        for (const figure of figures) {
          figure.showLabel(figure.root.position.distanceTo(camera.position) > 21);
        }
        // And from the air, the turf the field has just covered is lit behind it.
        trail.material.opacity = 0.6 * lift;
        trail.mesh.visible = lift > 0.01;
        if (trail.mesh.visible) {
          const positions = trail.geometry.attributes.position as THREE.BufferAttribute;
          for (let i = 0; i <= TRAIL; i++) {
            const u = state.u + 4 - i * (TRAIL_LENGTH / TRAIL);
            const inner = track.at(u, 2).position;
            positions.setXYZ(i * 2, inner.x, inner.y + 0.12, inner.z);
            const outer = track.at(u, track.width - 2).position;
            positions.setXYZ(i * 2 + 1, outer.x, outer.y + 0.12, outer.z);
          }
          positions.needsUpdate = true;
        }

        /* Light, effects, the big screen ------------------------------------------------------ */
        const centre = track.at(centreU, track.width / 4).position;
        sun.position.copy(centre).add(sunOffset);
        sun.target.position.copy(centre);
        const pixelsPerMetre =
          renderer.domElement.height / (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2));
        effects.update(dt, pixelsPerMetre, state.u, field, clock.elapsedTime);
        venue.sky.dome.uniforms.time.value = clock.elapsedTime;

        state.frames += 1;
        if (screen && feed && post.affordable && state.frames % 6 === 0) {
          forward.set(Math.sin(leadHeading), 0, Math.cos(leadHeading));
          feed.lens.position
            .copy(centre)
            .addScaledVector(track.outward(leadHeading), 46)
            .addScaledVector(forward, 10)
            .setY(centre.y + 4.5);
          feed.lens.lookAt(centre.x + forward.x * 3, centre.y + 1.3, centre.z + forward.z * 3);
          // The screen cannot show itself, and the shadows are already drawn for this frame.
          screen.visible = false;
          renderer.shadowMap.autoUpdate = false;
          renderer.setRenderTarget(feed.target);
          renderer.render(scene, feed.lens);
          renderer.setRenderTarget(null);
          renderer.shadowMap.autoUpdate = true;
          screen.visible = true;
        }

        post.render(elapsed);
        // Shaders compile on the first frames: reveal once a few have drawn.
        if (state.frames === 4) {
          live.current.onProgress?.(100);
          live.current.onReady?.();
        }
      };

      cleanup = () => {
        cancelAnimationFrame(frameId);
        observer.disconnect();
        figures.forEach((figure) => figure.dispose());
        effects.dispose();
        post.dispose();
        feed?.target.dispose();
        feed?.idle?.dispose();
        trail.geometry.dispose();
        trail.material.dispose();
        skyLight.dispose();
        disposeScene(scene);
        renderer.dispose();
        renderer.forceContextLoss();
        renderer.domElement.remove();
      };
      if (disposed) {
        cleanup();
        return;
      }
      clock.getDelta();
      tick();
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  return <div ref={mountRef} className="h-full w-full" aria-hidden="true" />;
}
