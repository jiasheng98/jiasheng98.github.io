/*
 * The few types the replay shares with the rest of the product (gptsport schema/RaceScenario.ts),
 * copied here so the replay modules stand alone.
 */

export type RideAction = "sit" | "push" | "whip" | "ease";

/** A course's height profile (lib/courseElevation), digitized from the official 高低断面図. */
export interface CourseElevation {
  /** Metres relative to the finish, every ELEVATION_STEP metres before it (index 0 = finish). */
  heights: number[];
  lap: number;
  /** A lap wraps round to the finish; a straight course does not. */
  closed: boolean;
}

/** A climb or descent on today's race, in metres from the start. */
export interface RaceSlope {
  fromMetre: number;
  toMetre: number;
  /** Metres gained; negative is downhill. */
  rise: number;
  /** Average grade in per cent. */
  grade: number;
}

/** The course a scenario runs on, as the replay sees it. */
export interface ScenarioCourse {
  distance: number;
  surface: "turf" | "dirt" | null;
  geometry:
    | {
        kind: "oval";
        direction: "右" | "左";
        lap: number;
        straight: number;
        radius: number;
        homeStraight: number;
      }
    | { kind: "straight"; length: number };
  elevation?: CourseElevation | null;
  /** venue|surface|layout|direction of the course profile, to find its real outline. */
  outlineKey?: string | null;
}
