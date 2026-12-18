/**
 * A venue's surroundings for the 3D replay, built from OpenStreetMap by
 * scripts/build-venue-scenery.ts and served from public/venue-scenery/<slug>.json. Coordinates
 * are the local metres of lib/courses/outlines.json (x east, y north), so they line up with
 * the venue's rails.
 */

export type ScenePoint = [number, number];

export type SceneryBuilding = {
  /** stand, stable, house, apartments, industrial, commercial, public, roof, shrine, generic */
  k: string;
  /** Height to the eaves (m); `b` is the underside for a raised part. */
  h: number;
  b?: number;
  n?: string;
  /** building:colour and roof:colour as tagged. */
  c?: string;
  r?: string;
  /** The roof's colour in the aerial photograph (build-venue-ground.ts), when `r` is not tagged. */
  q?: string;
  /** roof:shape when not flat. */
  s?: string;
  p: ScenePoint[];
  holes?: ScenePoint[][];
};

export type SceneryArea = {
  /** track-turf, track-dirt, paddock, water, park, grass, wood, parking, pitch, playground, pool, farmland, plaza */
  k: string;
  n?: string;
  p: ScenePoint[];
  holes?: ScenePoint[][];
};

export type SceneryLine = {
  /** rail, road, tree_row, river, stream */
  k: string;
  /** Road width (m). */
  w?: number;
  bridge?: 1;
  p: ScenePoint[];
};

/** tree, play:<equipment>, tower, light, flagpole, fountain, monument */
export type SceneryPoint = { k: string; x: number; y: number };

export type VenueScenery = {
  venue: string;
  attribution: string;
  buildings: SceneryBuilding[];
  areas: SceneryArea[];
  lines: SceneryLine[];
  points: SceneryPoint[];
  /**
   * The ground photographed from the air (<slug>.webp beside this file, 国土地理院): the local
   * metres its south-west and north-east corners lie at.
   */
  ground?: {
    min: ScenePoint;
    max: ScenePoint;
    /** The land's colour at the photograph's rim. */ rim?: string;
  };
  /**
   * The horizon round the venue from the elevation model (国土地理院), one value per degree of
   * the compass from north: how many degrees the nearer hills and the far ranges rise above
   * the eye, and the far ridge's own height in metres.
   */
  horizon?: { near: number[]; far: number[]; peak: number[] };
};

/** File names: ASCII, stable, one per venue. */
export const VENUE_SLUGS: Record<string, string> = {
  札幌: "sapporo",
  函館: "hakodate",
  福島: "fukushima",
  新潟: "niigata",
  東京: "tokyo",
  中山: "nakayama",
  中京: "chukyo",
  京都: "kyoto",
  阪神: "hanshin",
  小倉: "kokura",
  門別: "monbetsu",
  盛岡: "morioka",
  水沢: "mizusawa",
  浦和: "urawa",
  船橋: "funabashi",
  大井: "oi",
  川崎: "kawasaki",
  金沢: "kanazawa",
  笠松: "kasamatsu",
  名古屋: "nagoya",
  園田: "sonoda",
  姫路: "himeji",
  高知: "kochi",
  佐賀: "saga",
};

/** The venue's aerial photograph of the ground, when its scenery has one. */
export const venueGroundUrl = (venue: string) =>
  VENUE_SLUGS[venue] ? `/venue-scenery/${VENUE_SLUGS[venue]}.webp` : null;

export const venueSceneryUrl = (venue: string) =>
  VENUE_SLUGS[venue] ? `/venue-scenery/${VENUE_SLUGS[venue]}.json` : null;
