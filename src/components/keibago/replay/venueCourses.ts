import * as THREE from "three";
import { COURSE_PROFILES } from "./lib/courseProfiles";
import { venueSceneryUrl, type VenueScenery } from "./lib/courses/venueScenery";
import type { RaceRoute } from "./track";

/** Jump races are not carried here: no route is ever loaded. */
type JumpRoute = RaceRoute & { flat: { surface: "turf" | "dirt"; layout: string } };
const loadJumpRoute = async (
  venue: string,
  distance: number,
  surface: string,
): Promise<JumpRoute | null> => (venue && distance && surface ? null : null);
import type { ScenarioCourse } from "./lib/types";
import { CourseTrack, type CourseOutline } from "./track";
import { trackCoverage } from "./venueScenery";
import type { SiblingCourse } from "./venueScene";

/**
 * Loading a venue for a 3D scene, shared by the scenario replay and the コース tab's course
 * view: the race's real rail and the venue's other courses (lib/courses/outlines.json), the
 * venue's scenery, and the tracks built from them.
 */

export type VenueOutline = CourseOutline & {
  venue: string;
  surface: "turf" | "dirt";
  layout: string;
  width: number | null;
};

export type VenueCourses = {
  main: VenueOutline | null;
  siblings: VenueOutline[];
  scenery: VenueScenery | null;
  /** A jump race's line and fences, when the race is one and its route is built. */
  route: JumpRoute | null;
};

export const NO_VENUE: VenueCourses = { main: null, siblings: [], scenery: null, route: null };

/** Default course widths when the profile has none: turf courses run wider than dirt. */
export const DEFAULT_WIDTH = { turf: 28, dirt: 24 } as const;

/**
 * Where today's distance starts, from the official course page: whether it names a pocket
 * (ポケット, 引き込み線) and whether the start is on turf (a dirt race's 芝スタート).
 */
const startNote = (outlineKey: string | null | undefined, distance: number) => {
  const profile = COURSE_PROFILES.find(
    (item) => [item.venue, item.surface, item.layout, item.direction].join("|") === outlineKey,
  );
  const note = profile?.starts[String(distance)] ?? "";
  return { pocket: /ポケット|引き込み|芝スタート/.test(note), turfStart: /芝スタート/.test(note) };
};

/**
 * Plans the start on a track: in the venue's real pocket or chute when it starts off the
 * course (CourseTrack.planStart), checked against the mapped track areas when there are any.
 */
export const planStart = (
  track: CourseTrack,
  distance: number,
  outlineKey: string | null | undefined,
  scenery: VenueScenery | null,
) => {
  const { pocket, turfStart } = startNote(outlineKey, distance);
  const chute = track.planStart(distance, {
    covered: scenery ? trackCoverage(scenery) : undefined,
    pocket,
  });
  return { chute, turfStart };
};

/** Venue scenery by URL, fetched once per page load and shared by every scene. */
const sceneryCache = new Map<string, Promise<VenueScenery | null>>();
const loadScenery = (url: string) => {
  let pending = sceneryCache.get(url);
  if (!pending) {
    pending = fetch(url)
      .then((response) => (response.ok ? (response.json() as Promise<VenueScenery>) : null))
      .catch(() => null);
    sceneryCache.set(url, pending);
  }
  return pending;
};

/** The race's course and the venue's others by outline key, with the venue's scenery. */
export const loadVenueCourses = async (
  key: string | null | undefined,
  /** A jump race's distance, to load its route as well. */
  jumpDistance?: number | null,
): Promise<VenueCourses> => {
  if (!key) return NO_VENUE;
  const loaded = await import("./lib/courses/outlines.json");
  const outlines = (loaded.default ?? loaded) as unknown as VenueOutline[];
  const keyOf = (item: VenueOutline) =>
    [item.venue, item.surface, item.layout, item.direction].join("|");
  const carded = outlines.find((item) => keyOf(item) === key) ?? null;
  const route =
    carded && jumpDistance ? await loadJumpRoute(carded.venue, jumpDistance, carded.surface) : null;
  // A jump race stands on the course it finishes on, whatever surface the card was read as.
  const main =
    (route &&
      outlines.find(
        (item) =>
          item.venue === carded?.venue &&
          item.surface === route.flat.surface &&
          item.layout === route.flat.layout,
      )) ||
    carded;
  const siblings = main
    ? outlines.filter((item) => item.venue === main.venue && item !== main)
    : [];
  // The venue's stands, buildings, ponds and playgrounds, when built for it.
  const url = main ? venueSceneryUrl(main.venue) : null;
  const scenery = url ? await loadScenery(url) : null;
  return { main, siblings, scenery, route };
};

/** The race's track on its real rail (or the profile's oval), and the venue's other courses. */
export const buildVenueTracks = (
  course: ScenarioCourse,
  surface: "turf" | "dirt",
  venueCourses: VenueCourses,
) => {
  const outline = venueCourses.main;
  const track = new CourseTrack(
    course.geometry,
    course.elevation ?? null,
    outline,
    outline?.width ?? DEFAULT_WIDTH[surface],
  );
  // A jump race runs its route's line, not a lap of the flat course.
  if (outline && venueCourses.route) track.followRoute(venueCourses.route);
  // The venue's other courses on the same map, flat (their slopes are not loaded here).
  const siblings: SiblingCourse[] = venueCourses.siblings.map((item) => ({
    surface: item.surface,
    track: new CourseTrack(
      {
        kind: "oval",
        direction: item.direction,
        lap: item.points.length * item.step,
        straight: 100,
        radius: 50,
        homeStraight: 0,
      },
      null,
      item,
      item.width ?? DEFAULT_WIDTH[item.surface],
    ),
  }));
  if (track.hasRoute()) track.crosses(siblings.map((sibling) => sibling.track));
  return { track, siblings };
};

/** Frees every mesh and sprite in a scene, with their materials and textures. */
export const disposeScene = (scene: THREE.Scene) => {
  scene.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials as Array<
        THREE.Material & { map?: THREE.Texture; emissiveMap?: THREE.Texture }
      >) {
        material.map?.dispose();
        material.emissiveMap?.dispose();
        material.dispose();
      }
    } else if (object instanceof THREE.Sprite) {
      object.material.map?.dispose();
      object.material.dispose();
    }
  });
};
