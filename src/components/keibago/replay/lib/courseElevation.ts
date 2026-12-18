import type { CourseProfile } from "./courseProfiles";
import type { CourseElevation, RaceSlope } from "./types";

/**
 * Course height profiles. JRA publishes a 高低断面図 per layout; scripts/digitize-course-elevation
 * reads each into heights every ELEVATION_STEP metres before the finish (lib/courses/jra.json).
 * Races run backwards through that list: a runner `m` metres from the start of a `distance`
 * race is `distance - m` metres before the finish, wrapping round the lap on longer races.
 */

export const ELEVATION_STEP = 10;

/** A slope must gain or lose this much to be called one. */
const MIN_RISE = 0.5;
/** Grade bands (rise over run): below FLAT is level, from STEEP up is a 坂. */
const FLAT = 0.002;
const STEEP = 0.009;
/** Grades are read over ±GRADE_WINDOW samples; digitized heights step in 0.1 m. */
const GRADE_WINDOW = 3;
/** A band shorter than this many samples joins the one before it. */
const MIN_SAMPLES = 3;
/** A 10 m step at a slope's edge that changes this much still belongs to the slope. */
const EDGE_STEP = 0.05;

export const courseElevation = (profile: CourseProfile | null): CourseElevation | null => {
  const heights = profile?.elevation;
  if (!profile || !heights?.length) return null;
  return {
    heights,
    lap: profile.lapLength ?? (heights.length - 1) * ELEVATION_STEP,
    closed: profile.layout !== "直線" && profile.direction !== "直",
  };
};

/** Height (m, relative to the finish) `fromFinish` metres before the finish. */
export const heightAt = (elevation: CourseElevation, fromFinish: number): number => {
  const { heights, lap, closed } = elevation;
  const last = (heights.length - 1) * ELEVATION_STEP;
  const d = closed ? ((fromFinish % lap) + lap) % lap : Math.min(Math.max(fromFinish, 0), last);
  const i = Math.floor(d / ELEVATION_STEP);
  if (i >= heights.length - 1) {
    // Between the last sample and the lap's end, which is the finish again.
    if (!closed || lap <= last) return heights[heights.length - 1];
    return (
      heights[heights.length - 1] +
      ((d - last) / (lap - last)) * (heights[0] - heights[heights.length - 1])
    );
  }
  const local = (d - i * ELEVATION_STEP) / ELEVATION_STEP;
  return heights[i] + local * (heights[i + 1] - heights[i]);
};

/** Height `metre` metres into a race of `distance` metres. */
export const raceHeightAt = (elevation: CourseElevation, distance: number, metre: number) =>
  heightAt(elevation, distance - metre);

/** Grade (rise over run, not per cent) `metre` metres into the race, over ±10 m. */
export const raceGradeAt = (elevation: CourseElevation, distance: number, metre: number) =>
  (raceHeightAt(elevation, distance, metre + ELEVATION_STEP) -
    raceHeightAt(elevation, distance, metre - ELEVATION_STEP)) /
  (2 * ELEVATION_STEP);

/**
 * Climbs and descents on today's race, from the start to the finish. Each 10 m is banded by its
 * grade (level, gentle, steep; up or down), short bands join their neighbour, and every band
 * that gains or loses at least MIN_RISE metres is a slope. A gentle approach and a steep 坂 come
 * out as two slopes, so 東京's 残り460〜300m climb stands apart from the rise into the 4コーナー.
 */
export const raceSlopes = (elevation: CourseElevation, distance: number): RaceSlope[] => {
  const heights: number[] = [];
  for (let m = 0; m <= distance; m += ELEVATION_STEP) {
    heights.push(raceHeightAt(elevation, distance, m));
  }
  const last = heights.length - 1;
  const metreAt = (i: number) => Math.min(i * ELEVATION_STEP, distance);

  const band = (i: number) => {
    const a = Math.max(0, i - GRADE_WINDOW);
    const b = Math.min(last, i + GRADE_WINDOW);
    const grade = (heights[b] - heights[a]) / ((b - a) * ELEVATION_STEP);
    if (Math.abs(grade) < FLAT) return 0;
    return Math.sign(grade) * (Math.abs(grade) < STEEP ? 1 : 2);
  };

  // Runs of samples in one band: [band, first, last].
  let runs: [number, number, number][] = [];
  for (let i = 0; i < last; i += 1) {
    const value = band(i);
    const run = runs[runs.length - 1];
    if (run && run[0] === value) run[2] = i + 1;
    else runs.push([value, i, i + 1]);
  }
  runs = runs.reduce<[number, number, number][]>((merged, run) => {
    const previous = merged[merged.length - 1];
    if (previous && (run[2] - run[1] < MIN_SAMPLES || previous[0] === run[0])) {
      previous[2] = run[2];
    } else {
      merged.push([...run]);
    }
    return merged;
  }, []);

  // The grade window blurs a slope's ends into its neighbours. Take back each sample at the
  // edges that still climbs (or falls) with it, from a neighbour in a gentler band.
  const steps = (i: number) => heights[i + 1] - heights[i];
  runs.forEach((run, k) => {
    const sign = Math.sign(run[0]);
    if (!sign) return;
    const before = runs[k - 1];
    const after = runs[k + 1];
    for (let n = 0; n < GRADE_WINDOW; n += 1) {
      if (!before || Math.abs(before[0]) >= Math.abs(run[0]) || before[2] - before[1] <= 1) break;
      if (steps(run[1] - 1) * sign < EDGE_STEP) break;
      run[1] -= 1;
      before[2] -= 1;
    }
    for (let n = 0; n < GRADE_WINDOW; n += 1) {
      if (!after || Math.abs(after[0]) >= Math.abs(run[0]) || after[2] - after[1] <= 1) break;
      if (steps(run[2]) * sign < EDGE_STEP) break;
      run[2] += 1;
      after[1] += 1;
    }
  });

  return runs.flatMap(([value, from, to]) => {
    const rise = heights[to] - heights[from];
    const run = metreAt(to) - metreAt(from);
    if (value === 0 || Math.abs(rise) < MIN_RISE || run <= 0) return [];
    return [
      {
        fromMetre: metreAt(from),
        toMetre: metreAt(to),
        rise: Math.round(rise * 10) / 10,
        grade: Math.round((rise / run) * 1000) / 10,
      },
    ];
  });
};
