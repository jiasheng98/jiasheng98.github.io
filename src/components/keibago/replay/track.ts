import * as THREE from "three";
import { heightAt } from "./lib/courseElevation";
import type { CourseElevation, ScenarioCourse } from "./lib/types";

/**
 * The replay track, in metres, from the race's course geometry (lib/courseGeometry). An oval is
 * two straights joined by semicircles with u = 0 at the exit of the final turn and the finish
 * `homeStraight` metres later. It is built 左回り (inner rail on the horses' left, left-to-right
 * past the stands at +z); 右回り mirrors x. A straight course runs along +x. Lane 0 is the rail.
 *
 * When the venue's real rail is known (lib/courses/outlines.json, from OpenStreetMap), the track
 * follows it instead of the oval: the same u, the same lap, the real shape.
 *
 * Height follows the course's 高低断面図 (lib/courseElevation), exaggerated so a 2 m 坂 reads on
 * screen. The lowest point sits on the ground; the infield and an outer bank slope down from
 * the rails to it.
 */

export const LANE_WIDTH = 1.5;
export const TRACK_WIDTH = 12;

/** Real slopes are a few metres over hundreds; lift them a little so a 坂 still reads. */
const VERTICAL_SCALE = 1.8;
const MAX_LIFT = 8;
/** Width of the bank outside the outer rail, falling from the track to the ground. */
export const BANK_WIDTH = 30;

export type TrackPoint = { position: THREE.Vector3; heading: number };

/**
 * A start off the course (ポケット, 引き込み線, a 芝スタート chute): a straight run of `length`
 * metres that meets the course along its tangent at `joinU`, so the race keeps its official
 * distance.
 */
export type StartChute = { joinU: number; length: number };

/** Below this turn rate (radians per metre) the course counts as straight. */
const STRAIGHT_RATE = 1 / 700;

/** A real inner rail: points every `step` metres from the finish, in the race direction. */
export type CourseOutline = {
  direction: "右" | "左";
  step: number;
  points: Array<[number, number]>;
};

/** A closed ring smoothed with `passes` of a [1, 2, 1] filter: removes kinks in mapped rails. */
const smoothRing = (points: Array<[number, number]>, passes: number) => {
  let ring = points.map(([x, y]) => [x, y] as [number, number]);
  const n = ring.length;
  for (let pass = 0; pass < passes; pass += 1) {
    ring = ring.map((_, i) => {
      const [ax, ay] = ring[(i - 1 + n) % n];
      const [bx, by] = ring[i];
      const [cx, cy] = ring[(i + 1) % n];
      return [(ax + 2 * bx + cx) / 4, (ay + 2 * by + cy) / 4] as [number, number];
    });
  }
  return ring;
};

/** Unit tangent at each point of a closed ring, from its neighbours. */
const ringTangents = (ring: Array<[number, number]>) => {
  const n = ring.length;
  return ring.map((_, i) => {
    const [ax, ay] = ring[(i - 1 + n) % n];
    const [bx, by] = ring[(i + 1) % n];
    const length = Math.hypot(bx - ax, by - ay) || 1;
    return [(bx - ax) / length, (by - ay) / length] as [number, number];
  });
};

/**
 * The line a jump race runs (lib/courses/jumpRoutes.json, built by scripts/build-jump-routes.ts
 * from the traced jump courses): points every `step` metres from the start to the winning post
 * in map metres, each [x, y, side, shift, on, half]. Along the flat course the line is the inner rail;
 * down a strip of jump course it is the strip's middle. `side` 1 keeps the line on the horses'
 * right (the field spreads to its left), -1 on their left; `shift` is how far the line sits
 * from the rail-most horse; `on` is 0 on the race's flat course, 1 on a strip of jump course
 * (`half` its half-width) and 2 on another flat course.
 */
export type RaceRoute = {
  step: number;
  length: number;
  points: number[][];
  /** バンケット: the course climbs `height` metres and comes down again between two points. */
  banks: { from: number; to: number; height: number }[];
};

/** How far before and after a dip the embankment it is cut into rises and falls away. */
const DIP_APPROACH = 120;

/** A route's line counts as off the rail once it sits this far from the rail-most horse. */
const OFF_RAIL = 0.3;

/** A bank's height `t` of the way along it: up over the first 40%, level, down over the last. */
const bankProfile = (t: number) => {
  if (t <= 0 || t >= 1) return 0;
  const ramp = Math.min(1, Math.min(t, 1 - t) / 0.4);
  return ramp * ramp * (3 - 2 * ramp);
};

export class CourseTrack {
  readonly lapLength: number;
  readonly closed: boolean;
  /** Distance from the course centre to the inner rail along the turns, for the infield. */
  readonly radius: number;
  private readonly straight: number;
  private readonly finish: number;
  private readonly mirror: number;
  private readonly elevation: CourseElevation | null;
  private readonly lift: number;
  private readonly base: number;
  /** Real rail, in map metres (x east, y north), or null for the oval. */
  private readonly outline: CourseOutline | null;
  /** The outline's points lightly smoothed, and the unit tangent at each. */
  private railPoints: Array<[number, number]> = [];
  private railTangents: Array<[number, number]> = [];
  /** Rail to outer rail, metres: the official width when known. */
  readonly width: number;

  constructor(
    geometry: ScenarioCourse["geometry"],
    elevation: CourseElevation | null = null,
    outline: CourseOutline | null = null,
    width: number = TRACK_WIDTH,
  ) {
    this.width = width;
    if (geometry.kind === "straight") {
      this.closed = false;
      this.straight = geometry.length + 200;
      this.lapLength = this.straight;
      this.radius = 0;
      this.finish = geometry.length + 100;
      this.mirror = 1;
    } else {
      this.closed = true;
      this.straight = geometry.straight;
      this.radius = geometry.radius;
      this.lapLength = geometry.lap;
      this.finish = geometry.homeStraight;
      this.mirror = geometry.direction === "右" ? -1 : 1;
    }
    this.outline = this.closed && outline?.points.length ? outline : null;
    if (this.outline) {
      // The outline is scaled to the official lap; the narrowest half-width sizes the infield.
      this.lapLength = this.outline.points.length * this.outline.step;
      this.railPoints = smoothRing(this.outline.points, 3);
      this.railTangents = ringTangents(this.railPoints);
      this.radius = Math.min(...this.railPoints.map(([x, y]) => Math.hypot(x, y)));
    }

    this.elevation = elevation?.heights.length ? elevation : null;
    const heights = this.elevation?.heights ?? [0];
    const range = Math.max(...heights) - Math.min(...heights);
    this.lift = range > 0 ? Math.min(VERTICAL_SCALE, MAX_LIFT / range) : 0;
    this.base = Math.min(...heights);
  }

  /** Heights borrowed from another course (a venue's inner course follows the race's terrain). */
  private borrowed: number[] | null = null;
  private borrowedStep = 10;

  /** Takes each point's height from the nearest point of `other`, so both share the terrain. */
  followTerrainOf(other: CourseTrack) {
    if (!other.elevation) return;
    const step = this.borrowedStep;
    const count = Math.ceil(this.lapLength / step);
    const samples = Array.from({ length: Math.ceil(other.lapLength / 5) }, (_, i) => {
      const u = i * 5;
      return { u, position: other.flatAt(u, 0).position };
    });
    this.borrowed = Array.from({ length: count }, (_, i) => {
      const here = this.flatAt(i * step, 0).position;
      let best = samples[0];
      let bestDistance = Infinity;
      for (const sample of samples) {
        const distance = sample.position.distanceToSquared(here);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = sample;
        }
      }
      return other.heightAt(best.u);
    });
  }

  /** Scene height of the track surface at u. */
  heightAt(u: number): number {
    if (this.borrowed) {
      const n = this.borrowed.length;
      const f = (((u / this.borrowedStep) % n) + n) % n;
      const i = Math.floor(f);
      return this.borrowed[i] + (this.borrowed[(i + 1) % n] - this.borrowed[i]) * (f - i);
    }
    if (!this.elevation) return 0;
    return (heightAt(this.elevation, this.finish - u) - this.base) * this.lift;
  }

  /** Scene grade (rise over run, exaggerated) at u, for pitching the horses. */
  gradeAt(u: number): number {
    return (this.heightAt(u + 2) - this.heightAt(u - 2)) / 4;
  }

  /** Ground height `offset` metres out from the rail; the infield and the banks fall away. */
  groundAt(u: number, offset: number): number {
    const top = this.heightAt(u);
    if (offset > this.width) return top * Math.max(0, 1 - (offset - this.width) / BANK_WIDTH);
    if (offset < -1) return top * Math.max(0, 1 - (-offset - 1) / (BANK_WIDTH - 1));
    return top;
  }

  /** Rail points every 5 m, for finding the ground under any point of the scene. */
  private nearSamples: Array<{ u: number; x: number; z: number; ox: number; oz: number }> | null =
    null;

  /**
   * The ground under a scene point (x, z): the nearest point of the inner rail (u), how far
   * out from the rail the point is (negative in the infield), and the height there.
   */
  groundNear(x: number, z: number): { u: number; offset: number; y: number } {
    if (!this.nearSamples) {
      this.nearSamples = Array.from({ length: Math.ceil(this.lapLength / 5) }, (_, i) => {
        const u = i * 5;
        const { position } = this.flatAt(u, 0);
        const outward = this.outwardAt(u);
        return { u, x: position.x, z: position.z, ox: outward.x, oz: outward.z };
      });
    }
    const samples = this.nearSamples;
    const n = samples.length;
    const distance = (i: number) => (samples[i].x - x) ** 2 + (samples[i].z - z) ** 2;
    // Coarse pass every 40 m, then the 5 m samples either side of the best.
    let bestI = 0;
    let bestD = Infinity;
    for (let i = 0; i < n; i += 8) {
      const d = distance(i);
      if (d < bestD) {
        bestD = d;
        bestI = i;
      }
    }
    for (let k = -8; k <= 8; k += 1) {
      const i = this.closed ? (((bestI + k) % n) + n) % n : Math.min(n - 1, Math.max(0, bestI + k));
      const d = distance(i);
      if (d < bestD) {
        bestD = d;
        bestI = i;
      }
    }
    const best = samples[bestI];
    const offset = (x - best.x) * best.ox + (z - best.z) * best.oz;
    return { u: best.u, offset, y: this.groundAt(best.u, offset) };
  }

  /** Point and heading at u along the inner rail, pushed `offset` metres outwards. */
  at(u: number, offset = 0): TrackPoint {
    const flat = this.flatAt(u, offset);
    flat.position.y = this.groundAt(u, offset);
    return flat;
  }

  private flatAt(u: number, offset: number): TrackPoint {
    if (this.outline) return this.outlineAt(u, offset);
    if (!this.closed) {
      const x = Math.min(Math.max(u, 0), this.straight) - this.straight / 2;
      return { position: new THREE.Vector3(x, 0, offset), heading: Math.PI / 2 };
    }

    const half = this.straight / 2;
    const R = this.radius;
    let s = ((u % this.lapLength) + this.lapLength) % this.lapLength;
    let x: number;
    let z: number;
    let dx: number;
    let dz: number;

    if (s < this.straight) {
      x = -half + s;
      z = R + offset;
      dx = 1;
      dz = 0;
    } else if ((s -= this.straight) < Math.PI * R) {
      const theta = Math.PI / 2 - s / R;
      x = half + (R + offset) * Math.cos(theta);
      z = (R + offset) * Math.sin(theta);
      dx = Math.sin(theta);
      dz = -Math.cos(theta);
    } else if ((s -= Math.PI * R) < this.straight) {
      x = half - s;
      z = -(R + offset);
      dx = -1;
      dz = 0;
    } else {
      s -= this.straight;
      const theta = -Math.PI / 2 - s / R;
      x = -half + (R + offset) * Math.cos(theta);
      z = (R + offset) * Math.sin(theta);
      dx = Math.sin(theta);
      dz = -Math.cos(theta);
    }

    x *= this.mirror;
    dx *= this.mirror;
    return { position: new THREE.Vector3(x, 0, z), heading: Math.atan2(dx, dz) };
  }

  /**
   * On the real rail: s metres past the finish. Position on a Catmull-Rom curve through the
   * points and the tangent blended between points, so a runner in an outer lane moves smoothly
   * round a bend instead of stepping sideways every 10 m.
   */
  private outlineAt(u: number, offset: number): TrackPoint {
    const { step, direction } = this.outline!;
    const points = this.railPoints;
    const n = points.length;
    const s = ((((u - this.finish) % this.lapLength) + this.lapLength) % this.lapLength) / step;
    const i = Math.floor(s);
    const t = s - i;
    const at = (k: number) => points[((k % n) + n) % n];
    const tangentAt = (k: number) => this.railTangents[((k % n) + n) % n];
    const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    const curve = (a: number, b: number, c: number, d: number) =>
      0.5 *
      (2 * b +
        (-a + c) * t +
        (2 * a - 5 * b + 4 * c - d) * t * t +
        (-a + 3 * b - 3 * c + d) * t * t * t);
    const [ta, tb] = [tangentAt(i), tangentAt(i + 1)];
    let tx = ta[0] + (tb[0] - ta[0]) * t;
    let ty = ta[1] + (tb[1] - ta[1]) * t;
    const length = Math.hypot(tx, ty) || 1;
    tx /= length;
    ty /= length;
    // Outside is the runner's right on a 左回り (counter-clockwise) course, left on 右回り.
    const [nx, ny] = direction === "左" ? [ty, -tx] : [-ty, tx];
    const x = curve(p0[0], p1[0], p2[0], p3[0]) + nx * offset;
    const y = curve(p0[1], p1[1], p2[1], p3[1]) + ny * offset;
    // Map north is -z, so the course reads as on a map from above.
    return { position: new THREE.Vector3(x, 0, -y), heading: Math.atan2(tx, -ty) };
  }

  /** Direction from the rail towards the outside of the course at u. */
  outwardAt(u: number): THREE.Vector3 {
    const inner = this.flatAt(u, 0).position;
    const outer = this.flatAt(u, 1).position;
    return outer.sub(inner).normalize();
  }

  private chute: (StartChute & { raceDistance: number }) | null = null;

  /** A jump race's line; the race runs it instead of a lap of this course. */
  private route: RaceRoute | null = null;

  /** Runs races on this track along `route` (a jump race) instead of round the course. */
  followRoute(route: RaceRoute | null) {
    this.route = route?.points.length ? route : null;
  }

  hasRoute() {
    return this.route !== null;
  }

  /** How high a bank lifts the course `along` metres down the route (scene height). */
  private bankLift(along: number) {
    let lift = 0;
    // A dip (中山's 谷) cannot be dug: the scene's ground is one flat sheet. So the course
    // stands on a grass embankment as high as the dip is deep, rising over DIP_APPROACH metres
    // before it and falling away after, and the dip runs down into it and up again: the
    // down-and-up is the real one, at its real depth, the embankment stands in for the land.
    let embankment = 0;
    for (const bank of this.route?.banks ?? []) {
      const t = (along - bank.from) / (bank.to - bank.from);
      if (bank.height >= 0) {
        lift += bank.height * VERTICAL_SCALE * bankProfile(t);
        continue;
      }
      const depth = -bank.height;
      const rise = (metres: number) => {
        const k = Math.min(1, Math.max(0, metres / DIP_APPROACH));
        return k * k * (3 - 2 * k);
      };
      const around =
        t < 0 ? rise(along - (bank.from - DIP_APPROACH)) : t > 1 ? 1 - rise(along - bank.to) : 1;
      embankment = Math.max(embankment, depth * around);
      lift -= depth * bankProfile(t);
    }
    return lift + embankment;
  }

  /** The venue's other courses, which a jump route may run across. */
  private crossed: CourseTrack[] = [];

  /** Tells the track which other courses its route can cross, to ride over their surfaces. */
  crosses(others: CourseTrack[]) {
    this.crossed = others;
    this.routeHeights = null;
  }

  /**
   * The ground under a route point. On this course it is the course's own surface; across
   * another course (the dirt course inside the turf, on the way to a 襷) it is that course's
   * surface; anywhere else it is the land beside the courses, which falls away from the rails.
   */
  private routeGround(position: THREE.Vector3, near: { u: number; offset: number; y: number }) {
    if (near.offset >= -1.5 && near.offset <= this.width + 1.5) return this.heightAt(near.u);
    let ground = near.y;
    for (const other of this.crossed) {
      const there = other.groundNear(position.x, position.z);
      if (there.offset >= -1.5 && there.offset <= other.width + 1.5)
        ground = Math.max(ground, other.heightAt(there.u));
    }
    return ground;
  }

  /** Whether a scene point is on this course or one the route crosses, `margin` m either side. */
  private onACourse(position: THREE.Vector3, margin: number) {
    return [this, ...this.crossed].some((course) => {
      const { offset } = course.groundNear(position.x, position.z);
      return offset >= -margin && offset <= course.width + margin;
    });
  }

  /** The ground's height at each point of the route's line, off the rail (see routeHeight). */
  private routeHeights: number[] | null = null;

  /**
   * The ground the field runs on `along` metres down the route, where the line is off the
   * rail. Under the line it is a course's surface where the line crosses one and the lower
   * land beside the courses elsewhere, which would be a step down at every course's edge. So
   * the heights are first held up to the highest ground within 30 m either way (the field is
   * never under a course it is crossing), then smoothed into a ramp.
   */
  private routeHeight(along: number) {
    const { step, points } = this.route!;
    if (!this.routeHeights) {
      const raw = points.map((point) => {
        const position = new THREE.Vector3(point[0], 0, -point[1]);
        return this.routeGround(position, this.groundNear(position.x, position.z));
      });
      const off = points.map((point) => point[3] > OFF_RAIL);
      const reach = Math.round(30 / step);
      let heights = raw.map((height, i) =>
        off[i]
          ? Math.max(...raw.slice(Math.max(0, i - reach), Math.min(raw.length, i + reach + 1)))
          : height,
      );
      for (let pass = 0; pass < 24; pass += 1) {
        heights = heights.map((height, i) =>
          off[i] && i > 0 && i < heights.length - 1
            ? Math.max(raw[i], (heights[i - 1] + 2 * height + heights[i + 1]) / 4)
            : height,
        );
      }
      this.routeHeights = heights;
    }
    const heights = this.routeHeights;
    const f = Math.min(heights.length - 1.001, Math.max(0, along / step));
    const i = Math.floor(f);
    return heights[i] + (heights[i + 1] - heights[i]) * (f - i);
  }

  /** Scene points of the route where it is off the rail: joining or leaving a jump-course strip. */
  private offRail: { x: number; z: number }[] | null = null;

  /**
   * Whether a scene point is where the route crosses from one course to another, so the rails
   * there are left open for the field to run through.
   */
  routeOpening(x: number, z: number): boolean {
    if (!this.route) return false;
    if (!this.offRail) {
      // Where the field itself runs while the line is off the rail: the line's own point and
      // every lane out from it, a little before and after as well, since the outer lanes
      // leave a rail sooner and meet the next one later than the line does.
      const { step, points } = this.route;
      const lanes = [0.6, 3.6, 6.6, 9.6, 12.6, 15.6];
      const off = points.map((point) => point[3] > 0.05);
      const made: { x: number; z: number }[] = [];
      points.forEach((_, i) => {
        if (!off.slice(Math.max(0, i - 3), i + 4).some(Boolean)) return;
        const line = this.routeLine(i * step);
        for (const lane of lanes) {
          const across = line.side * (lane - line.shift);
          made.push({ x: line.x - line.ty * across, z: -(line.y + line.tx * across) });
        }
      });
      this.offRail = made;
    }
    return this.offRail.some((point) => (point.x - x) ** 2 + (point.z - z) ** 2 < 4.5 * 4.5);
  }

  /** The route's line `along` metres from the start: map point, tangent, side and shift. */
  private routeLine(along: number) {
    const { step, points } = this.route!;
    const f = Math.min(points.length - 1.001, Math.max(0, along / step));
    const i = Math.floor(f);
    const t = f - i;
    const [a, b] = [points[i], points[i + 1]];
    const tangent = (k: number) => {
      const before = points[Math.max(0, k - 1)];
      const after = points[Math.min(points.length - 1, k + 1)];
      const length = Math.hypot(after[0] - before[0], after[1] - before[1]) || 1;
      return [(after[0] - before[0]) / length, (after[1] - before[1]) / length];
    };
    const [ta, tb] = [tangent(i), tangent(i + 1)];
    let tx = ta[0] + (tb[0] - ta[0]) * t;
    let ty = ta[1] + (tb[1] - ta[1]) * t;
    const length = Math.hypot(tx, ty) || 1;
    tx /= length;
    ty /= length;
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      tx,
      ty,
      side: a[2] + (b[2] - a[2]) * t,
      shift: a[3] + (b[3] - a[3]) * t,
      on: t < 0.5 ? a[4] : b[4],
    };
  }

  /** A point on the route: `along` metres from its start, `offset` out from its rail side. */
  private routePoint(along: number, offset: number) {
    const line = this.routeLine(along);
    // The field spreads to the line's left when the line is on its right, and the other way.
    const across = line.side * (offset - line.shift);
    const x = line.x - line.ty * across;
    const y = line.y + line.tx * across;
    // Map north is -z. The surface is the flat course's terrain there, plus any bank.
    const position = new THREE.Vector3(x, 0, -y);
    const near = this.groundNear(position.x, position.z);
    // groundNear answers to the nearest 5 m of rail: place the point between its samples, or
    // the height (and the pitch of the horse on it) would step every 5 m of a slope.
    const rail = this.flatAt(near.u, 0);
    const past =
      (position.x - rail.position.x) * Math.sin(rail.heading) +
      (position.z - rail.position.z) * Math.cos(rail.heading);
    const u = near.u + Math.max(-5, Math.min(5, past));
    // On the rail the horse is on this course's own surface. Off it (crossing to a strip of
    // jump course, and down the strip) the ground is level across at the line's own height.
    // (Eased from one to the other as the line leaves the rail, so there is no step.)
    const off = Math.min(1, Math.max(0, (line.shift - 0.05) / 2.5));
    const surface = this.heightAt(u);
    const height =
      surface +
      (off > 0 ? (this.routeHeight(along) - surface) * off * off * (3 - 2 * off) : 0) +
      this.bankLift(along);
    position.y = height;
    return { position, heading: Math.atan2(line.tx, -line.ty), u, y: height, line };
  }

  /** Metres along the route for a runner `distance` into a race of `raceDistance`. */
  private routeAlong(distance: number, raceDistance: number) {
    return (distance / raceDistance) * this.route!.length;
  }

  /**
   * Which way is out from the rail for a runner `distance` metres into the race: on a jump
   * route that runs part of the way against the course, it changes sides with the rail.
   */
  raceOutward(distance: number, raceDistance: number, heading: number): THREE.Vector3 {
    if (!this.route || distance >= raceDistance) return this.outward(heading);
    const { side } = this.routeLine(this.routeAlong(distance, raceDistance));
    const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    // The horses' left in the scene (x east, z south) is (forward.z, 0, -forward.x).
    const left = new THREE.Vector3(forward.z, 0, -forward.x);
    return side >= 0 ? left : left.negate();
  }

  /**
   * The route's stretches on jump-course pieces (off the flat courses), as strips for the
   * scene to lay: each a run of cross-sections (left and right edge, on the ground there).
   */
  routeStrips(
    halfWidth: number,
  ): { left: THREE.Vector3; right: THREE.Vector3; onCourse: boolean }[][] {
    if (!this.route) return [];
    const { step, points } = this.route;
    type Section = { left: THREE.Vector3; right: THREE.Vector3; onCourse: boolean };
    const strips: Section[][] = [];
    let current: Section[] | null = null;
    // A race that goes round a loop twice lays its strip once: a point over ground laid more
    // than 100 m of running earlier is not laid again.
    const laid = new Map<string, number>();
    points.forEach((point, i) => {
      const cell = `${Math.round(point[0] / 4)},${Math.round(point[1] / 4)}`;
      const before = laid.get(cell);
      if (point[4] === 1 && before === undefined) laid.set(cell, i);
      if (point[4] !== 1 || (before !== undefined && i - before > 20)) {
        current = null;
        return;
      }
      if (!current) {
        current = [];
        strips.push(current);
      }
      const along = i * step;
      const line = this.routeLine(along);
      const middle = new THREE.Vector3(line.x, 0, -line.y);
      // Where the line is on a course it crosses, that course's surface is the ground: the
      // strip carries on just beneath it, so no gap opens where the two meet at an angle.
      const onCourse = this.onACourse(middle, 0);
      const level = this.routeHeight(along) + this.bankLift(along) - (onCourse ? 0.16 : 0);
      const half = point[5] || halfWidth;
      const edge = (across: number) =>
        new THREE.Vector3(line.x - line.ty * across, level, -(line.y + line.tx * across));
      current.push({ left: edge(half), right: edge(-half), onCourse });
    });
    return strips;
  }

  /** How fast the course turns at u, radians per metre over 30 m. */
  private turnRate(u: number) {
    const a = this.flatAt(u - 15, 0).heading;
    const b = this.flatAt(u + 15, 0).heading;
    return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a))) / 30;
  }

  /**
   * Where a race of `raceDistance` starts. On a straight, or near the end of a turn, it starts
   * on the course. Deep in a turn it starts in a pocket: a straight chute tangent to the course
   * further on. `covered` says whether a scene point lies on a mapped track area (the venue's
   * real pockets and chutes, venueScenery); the chute is the longest one the map covers, or the
   * full extension of the next straight when `pocket` (the official start description names a
   * ポケット or 芝スタート) and nothing is mapped.
   */
  planStart(
    raceDistance: number,
    {
      covered,
      pocket = false,
    }: { covered?: (x: number, z: number) => boolean; pocket?: boolean } = {},
  ): StartChute | null {
    this.chute = null;
    // A jump race runs its own line from the start: there is no chute to plan.
    if (!this.closed || this.route) return null;
    const startU = this.finish - raceDistance;
    if (this.turnRate(startU + 10) < STRAIGHT_RATE) return null;
    // The next point where the course runs straight.
    let straight = startU;
    for (let d = 0; d <= 700; d += 5) {
      const u = startU + d;
      if ([0, 20, 40].every((k) => this.turnRate(u + k) < STRAIGHT_RATE)) {
        straight = u;
        break;
      }
    }
    if (straight - startU < 40) return null;

    const coverage = (joinU: number) => {
      const length = joinU - startU;
      const centre = Math.min(this.width / 2, 8);
      let inside = 0;
      let total = 0;
      for (let d = 0; d <= length; d += 10) {
        const { position } = this.chuteAt(joinU, length, d, centre);
        total += 1;
        if (covered!(position.x, position.z)) inside += 1;
      }
      return total ? inside / total : 0;
    };
    let joinU: number | null = null;
    if (covered) {
      // The longest chute the map covers, from the full straight extension down.
      let best = { joinU: straight, score: -1 };
      for (let j = straight; j >= startU + 30; j -= 10) {
        const score = coverage(j);
        if (score >= 0.85) {
          best = { joinU: j, score };
          break;
        }
        if (score > best.score) best = { joinU: j, score };
      }
      if (best.score >= 0.6) joinU = best.joinU;
    }
    if (joinU === null && pocket) joinU = straight;
    if (joinU === null) return null;
    this.chute = { joinU, length: joinU - startU, raceDistance };
    return { joinU, length: joinU - startU };
  }

  /** The planned start's chute, if the race starts off the course. */
  startChute(raceDistance: number): StartChute | null {
    return this.chute?.raceDistance === raceDistance ? this.chute : null;
  }

  /** A point `along` metres down a chute from its start, `offset` out from its inner side. */
  private chuteAt(joinU: number, length: number, along: number, offset: number): TrackPoint {
    const join = this.flatAt(joinU, offset);
    const back = length - along;
    const position = join.position
      .clone()
      .add(new THREE.Vector3(-Math.sin(join.heading) * back, 0, -Math.cos(join.heading) * back));
    return { position, heading: join.heading };
  }

  /**
   * Surface height of a start chute at a scene point: the course height at the nearest point of
   * the inner rail (no bank fall-off), taken on the lap that holds `joinU` so it meets the
   * course exactly where the chute joins it.
   */
  private chuteHeight(joinU: number, position: THREE.Vector3): number {
    const near = this.groundNear(position.x, position.z);
    // Refine the 5 m sample along the rail's tangent, so the height is smooth between samples.
    const rail = this.flatAt(near.u, 0);
    const along =
      (position.x - rail.position.x) * Math.sin(rail.heading) +
      (position.z - rail.position.z) * Math.cos(rail.heading);
    let u = near.u + Math.max(-5, Math.min(5, along));
    if (this.closed) u += Math.round((joinU - u) / this.lapLength) * this.lapLength;
    return this.heightAt(u);
  }

  /**
   * Where a runner is `distance` metres into the race, `offset` out from the rail: down the
   * start chute first when there is one, then on the course. `u` is the course point it is at
   * or heading for; `y` the surface height.
   */
  racePoint(
    distance: number,
    raceDistance: number,
    offset: number,
  ): TrackPoint & { u: number; y: number; grade: number } {
    if (this.route && distance < raceDistance) {
      const along = this.routeAlong(distance, raceDistance);
      const point = this.routePoint(along, offset);
      const [behind, ahead] = [
        this.routePoint(Math.max(0, along - 2), offset),
        this.routePoint(Math.min(this.route.length, along + 2), offset),
      ];
      const run = ahead.position.distanceTo(behind.position) || 1;
      return {
        position: point.position,
        heading: point.heading,
        u: point.u,
        y: point.y,
        grade: (ahead.y - behind.y) / run,
      };
    }
    const chute = this.startChute(raceDistance);
    if (chute && distance < chute.length) {
      const point = this.chuteAt(chute.joinU, chute.length, distance, offset);
      // The chute lies on the terrain it crosses (the course's own surface where it overlaps
      // it, the venue's other courses, which take their heights from the nearest point of this
      // one), meeting the course at its height where it joins. Held level at the join's height,
      // it ran under any of them that sit higher and buried the field's legs.
      const y = this.chuteHeight(chute.joinU, point.position);
      const ahead = this.chuteAt(
        chute.joinU,
        chute.length,
        Math.min(distance + 2, chute.length),
        offset,
      );
      const behind = this.chuteAt(chute.joinU, chute.length, distance - 2, offset);
      const grade =
        (this.chuteHeight(chute.joinU, ahead.position) -
          this.chuteHeight(chute.joinU, behind.position)) /
        ahead.position.distanceTo(behind.position);
      point.position.y = y;
      return { ...point, u: chute.joinU, y, grade };
    }
    const u = this.raceU(distance, raceDistance);
    const point = this.at(u, offset);
    const y = this.heightAt(u);
    point.position.y = y;
    return { ...point, u, y, grade: this.gradeAt(u) };
  }

  /** Track u for a runner `distance` metres into a race of `raceDistance` metres. */
  raceU(distance: number, raceDistance: number): number {
    return this.finish - raceDistance + distance;
  }

  finishU(): number {
    return this.finish;
  }

  /** Direction from the rail towards the outside of the course at a heading. */
  outward(heading: number): THREE.Vector3 {
    const forward = new THREE.Vector3(Math.sin(heading), 0, Math.cos(heading));
    // 左回り keeps the infield on the left, so outside is the runner's right.
    const right = new THREE.Vector3(-forward.z, 0, forward.x);
    return this.closed && this.mirror === -1 ? right.negate() : right;
  }

  /**
   * A ribbon between two rail offsets, as a triangle strip following the ground. `from`/`to`
   * limit it to part of the lap (u), for overlays such as a 坂 on the track.
   */
  ribbon(
    inner: number,
    outer: number,
    { segments = 360, from = 0, to = this.lapLength, raise = 0, uvMetres = 20 } = {},
  ): THREE.BufferGeometry {
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i <= segments; i += 1) {
      const u = from + (i / segments) * (to - from);
      const a = this.at(u, inner).position;
      const b = this.at(u, outer).position;
      positions.push(a.x, a.y + raise, a.z, b.x, b.y + raise, b.z);
      // Texture runs along the course: one repeat every `uvMetres`, and across in metres too.
      uvs.push(u / uvMetres, inner / uvMetres, u / uvMetres, outer / uvMetres);
      if (i < segments) {
        const k = i * 2;
        indices.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute("uv", new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  /**
   * A rail along part of the lap (`from` to `to`, u), open at both ends: where a chute crosses
   * the course the rail has a gap.
   */
  railPiece(
    offset: number,
    height: number,
    from: number,
    to: number,
    radius = 0.08,
  ): THREE.BufferGeometry {
    const segments = Math.max(2, Math.ceil((to - from) / 2));
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i += 1) {
      const u = from + (i / segments) * (to - from);
      const p = this.flatAt(u, offset).position;
      points.push(new THREE.Vector3(p.x, this.heightAt(u) + height, p.z));
    }
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), segments, radius, 6, false);
  }

  /** A rail as a tube at one offset, `height` above the track. */
  rail(offset: number, height = 1, segments = 360): THREE.BufferGeometry {
    const points: THREE.Vector3[] = [];
    for (let i = 0; i <= segments; i += 1) {
      const u = (i / segments) * this.lapLength;
      const p = this.flatAt(u, offset).position;
      points.push(new THREE.Vector3(p.x, this.heightAt(u) + height, p.z));
    }
    return new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(points, this.closed),
      segments,
      0.08,
      6,
      this.closed,
    );
  }
}
