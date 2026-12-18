import jraCourses from "./courses/jra.json";
import narCourses from "./courses/nar.json";

/**
 * Course facts per venue layout, kept in this repo (lib/courses/*.json) and sourced from the
 * official course pages (jra.go.jp, nankankeiba.com, each NAR track's site). Every profile
 * records its source URL. Nothing here is loaded from GCS.
 */

/** One slope as the official page states it. A null field is one the page does not give. */
export interface CourseSlope {
  /** Metres before the finish where the slope starts. */
  fromFinish: number | null;
  /** Metres before the finish where it ends. */
  toFinish: number | null;
  /** Metres gained; negative is downhill. */
  rise: number | null;
  /** The page's own wording, which places the slope when the metres are not given. */
  note: string;
}

export interface CourseProfile {
  venue: string;
  surface: "turf" | "dirt";
  layout: "内回り" | "外回り" | "直線" | "";
  direction: "右" | "左" | "直";
  lapLength: number | null;
  homeStraight: number | null;
  width: number | null;
  elevationDifference: number | null;
  slopes: CourseSlope[];
  /** Every distance run on this layout (m, as a string); the page's start description, if any. */
  starts: Record<string, string | null>;
  notes: string[];
  source: string;
  /**
   * Heights (m, relative to the finish) every 10 m before the finish, digitized from the page's
   * 高低断面図 by scripts/digitize-course-elevation.ts. JRA only; see lib/courseElevation.
   */
  elevation?: number[];
}

export const COURSE_PROFILES = [...jraCourses, ...narCourses] as unknown as CourseProfile[];

const layoutFromText = (text: string): CourseProfile["layout"] | null => {
  if (/直線/.test(text)) return "直線";
  if (/外回り|外コース|（外/.test(text)) return "外回り";
  if (/内回り|内コース|（内/.test(text)) return "内回り";
  return null;
};

/**
 * The layouts today's race may run on. Venue and surface must match. The layout comes from the
 * card text when it names 内/外/直線 (NAR cards do), else from which layouts run this distance.
 * JRA cards never name the layout, so a distance run on both (京都 芝1600) returns both.
 */
export const findCourseProfiles = ({
  venueName,
  surface,
  direction,
  distance,
  raceText,
}: {
  venueName: string;
  surface: "turf" | "dirt" | null;
  /** Today's turn direction; picks 大井's left-handed outer course over the right-handed ones. */
  direction?: "右" | "左" | "直" | null;
  distance: number | null;
  raceText: string;
}): CourseProfile[] => {
  const atVenue = COURSE_PROFILES.filter(
    (profile) => venueName.includes(profile.venue) && (!surface || profile.surface === surface),
  );
  const sameWay = atVenue.filter((profile) => profile.direction === direction);
  const candidates = direction && sameWay.length ? sameWay : atVenue;
  if (candidates.length <= 1) return candidates;

  const layout = layoutFromText(raceText);
  const byLayout = layout ? candidates.filter((profile) => profile.layout === layout) : [];
  if (byLayout.length) return byLayout;

  const byDistance = distance
    ? candidates.filter((profile) => String(distance) in profile.starts)
    : [];
  return byDistance.length ? byDistance : candidates;
};

/** Plain facts for Call A: dimensions, slopes, and where today's distance starts. */
export const describeCourseForPrompt = (
  profile: CourseProfile,
  distance: number | null,
): Record<string, unknown> => ({
  course: [profile.venue, profile.surface === "turf" ? "芝" : "ダート", profile.layout]
    .filter(Boolean)
    .join(" "),
  direction: profile.direction,
  lap_m: profile.lapLength,
  home_straight_m: profile.homeStraight,
  width_m: profile.width,
  elevation_difference_m: profile.elevationDifference,
  slopes: profile.slopes.map((slope) => ({
    from_finish_m: slope.fromFinish,
    to_finish_m: slope.toFinish,
    rise_m: slope.rise,
    note: slope.note,
  })),
  todays_start: distance ? (profile.starts[String(distance)] ?? null) : null,
  notes: profile.notes,
});
