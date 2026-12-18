/**
 * What each venue has that OpenStreetMap does not map: the big screen's size and where it
 * stands, and floodlight towers at the night-racing tracks. Venues not listed get a generic
 * screen across the infield and no towers.
 *
 * Sources:
 * - 東京 ターフビジョン 66.4 × 11.2 m in the infield across from the finish:
 *   travel.co.jp/guide/article/10536/
 * - 京都 main screen 64.0 × 10.8 m on the goal side: watch.impress.co.jp/docs/news/1192638.html
 * - 川崎 ドリームビジョン 72 × 16 m behind the back straight, the only one in Japan placed
 *   there: kawasaki-keiba.jp beginners guide, oddspark.com/keiba/racetrack/34/
 * - Night racing: 大井 (トゥインクル), 川崎, 船橋, 門別 (42 light towers), 高知, 園田:
 *   ja.wikipedia.org pages of each racecourse. 大井 has 52 poles (Panasonic's case study), 金沢 22
 *   (2023). 盛岡 (2018), 佐賀 (2018), 名古屋 (2022) and 浦和 and 水沢 (2023, twilight) are lit too
 *   but publish no count: they get LIT_UNCOUNTED towers, a stand-in, not a figure.
 * - The skyline is an impression, not a survey: how hilly and how built-up the horizon is around
 *   each venue, from its setting (the Kanto plain round 東京 and 中山, 六甲 behind 阪神, 吾妻 behind
 *   福島). 富士山 stands west-south-west of 東京競馬場 and shows from its stand on a clear day.
 */

/** Mirrors venueScenery's StandStyle (kept here so this file stays free of three.js). */
type Stand = {
  body: string;
  glass: string;
  roof: string;
  soffit: string;
  seats: string;
  pitch: number;
};

const FLAT = 0.05;
const PITCHED = 0.16;
const PLAIN: Stand = {
  body: "#dfe1e0",
  glass: "#7f97aa",
  roof: "#eceae4",
  soffit: "#d9d6cf",
  seats: "#b3afa6",
  pitch: FLAT,
};

/**
 * Each venue's main stand as photographed from the course (Wikimedia Commons; the file is named
 * with each). Only what the photographs show: colours and whether the roof is a flat cantilever
 * or a single pitch rising to the course. Sizes come from the mapped footprint, not from here.
 */
const STANDS: Record<string, Partial<Stand>> = {
  // Tokyo Racecourse 220605j.jpg — beige-grey open tiers under a very deep roof on steel trusses.
  東京: { body: "#d8d2c4", glass: "#7f8f98", roof: "#c9cdd0", soffit: "#b9bdc0" },
  // 中山競馬場スタンド20260124-P1079041.jpg — white body, one tall blue-green glass band.
  中山: { body: "#f1f1ee", glass: "#5fa8a0", roof: "#e9e9e6", soffit: "#d6d6d2" },
  // 札幌競馬場 新スタンド.jpg — a white box under a sloping cantilever roof.
  札幌: { body: "#f2f2f0", glass: "#8fa2ad", roof: "#e8e8e5", soffit: "#d8d8d4", pitch: 0.1 },
  // Hakodate Racecourse Main Stand 20100725C1.JPG — thin flat roof with a terracotta timber-look
  // underside, red-brown louvres.
  函館: { body: "#ead9cc", glass: "#8c9aa3", roof: "#e6e2dc", soffit: "#b06a4a" },
  // 福島競馬場（スタンド）20250629-P1069928.jpg — bands of blue-green glass between beige
  // spandrels, a tan roof.
  福島: { body: "#d9d0bd", glass: "#5b9d9a", roof: "#c9b592", soffit: "#c9b592" },
  // 新潟競馬場NiLS21スタンド20261017-IMG 7309.jpg — white panels, glass bands, pale soffit, blue seats.
  新潟: { body: "#f2f2f0", glass: "#7d99ad", roof: "#ecebe7", soffit: "#e6e4de", seats: "#5f86c2" },
  // Chukyo Racecourse Main-Stand PEGASUS, Toyoake 2018.jpg — one huge single-pitch membrane roof,
  // cream between white ribs; orange, green and yellow seats.
  中京: {
    body: "#e6e7e6",
    glass: "#8fa0aa",
    roof: "#f1ecd9",
    soffit: "#f1ecd9",
    seats: "#d9a24a",
    pitch: PITCHED,
  },
  // Kyoto Racecourse 2023 3.jpg — white and light-grey bands, a dark-blue glazed band, a deep flat
  // roof with a brown timber-look underside.
  京都: { body: "#ecece8", glass: "#35507a", roof: "#e2e0da", soffit: "#8a6a4a", seats: "#dfe6dc" },
  // Hanshin race course stand.jpg — five green-tinted glazed tiers, pale grey-green cladding.
  阪神: { body: "#cfd8cf", glass: "#5f9c86", roof: "#dfe2de", soffit: "#cfd2cf" },
  // Kokura Racecourse Main Stand 20080817.jpg — grey wedge roof, glazed upper tiers, beige podium.
  小倉: { body: "#d9cdb6", glass: "#5f9c8c", roof: "#b9bcbd", soffit: "#a9acad", pitch: 0.1 },
  // 大井競馬場.jpg (L-WING) — white-grey with green-tinted glazing, orange seats.
  大井: { body: "#e9eae8", glass: "#6fa594", roof: "#e2e3e0", soffit: "#d2d3d0", seats: "#e08a3a" },
  // 川崎競馬場スタンド.jpg — white stands, blue-green glazing, orange-red seats.
  川崎: { body: "#f1f1ee", glass: "#5f9fa6", roof: "#e9e9e6", soffit: "#d9d9d6", seats: "#d9603a" },
  // 船橋競馬場（スタンド）20240429-P1041905.jpg — dark charcoal-brown with cream slabs, full glazing.
  船橋: { body: "#5a504a", glass: "#6f8088", roof: "#e9e2d0", soffit: "#e9e2d0" },
  // Urawa horse racecourse.jpg — white-grey, blue-tinted glazing, dark flat roof, red and blue seats.
  浦和: { body: "#e6e6e4", glass: "#5f84b0", roof: "#55585c", soffit: "#6a6d70", seats: "#c2504a" },
  // Mombetsu Racecourse Stand 20090813.jpg — low beige-cream buildings (before the 2020 works).
  門別: { body: "#e6dcc6", glass: "#8fa0a8", roof: "#d9d2c2", soffit: "#cfc8b8" },
  // Morioka racecourse grandstand.JPG — light grey panels, glazed bands, green seats.
  盛岡: { body: "#d9dbdc", glass: "#7f95a2", roof: "#cfd1d2", soffit: "#c2c4c5", seats: "#4f9a5f" },
  // Kanazawa racecourse stand.jpg — off-white concrete under a single-pitch cantilever roof.
  金沢: { body: "#e6e0d2", glass: "#8496a0", roof: "#d6d2c8", soffit: "#c9c5bb", pitch: PITCHED },
  // Kasamatsu Race Course02.jpg — off-white concrete, flat roof, pale blue and yellow seats.
  笠松: { body: "#e9e6dc", glass: "#8fa0aa", roof: "#dedbd2", soffit: "#d0cdc4", seats: "#a9c6dc" },
  // Nagoya race course newstand.jpg — grey metal panels, a gold band at the roof edge, dark glazing.
  名古屋: { body: "#9a9d9f", glass: "#3f4a52", roof: "#c9a54a", soffit: "#8a8d8f", pitch: PITCHED },
  // Sonoda-Racecourse-2.jpg — white-grey with green trim under a single-pitch roof.
  園田: { body: "#e6e7e4", glass: "#7f9c90", roof: "#dfe2de", soffit: "#cdd2cc", pitch: PITCHED },
  // Himeji-Racecourse-2.jpg (2010) — grey-white concrete, pale green-grey roof, red seats.
  姫路: {
    body: "#dcdcd8",
    glass: "#8496a0",
    roof: "#c2cfc6",
    soffit: "#b6c2ba",
    seats: "#c2504a",
    pitch: PITCHED,
  },
  // Kochi Racecouse 20080720.jpg — white panels under a very deep dark-brown single-pitch roof.
  高知: { body: "#f1f1ee", glass: "#7f95a2", roof: "#4a3a30", soffit: "#4a3a30", pitch: PITCHED },
  // Saga Racecourse. 20080815.jpg (from the car park) — a long red-brick-coloured building.
  佐賀: { body: "#b8684a", glass: "#7f8f98", roof: "#d9d2c8", soffit: "#c9c2b8" },
  // Obihiro Racecourse.jpg — a forward-rising shed roof on steel trusses, teal end walls.
  帯広: { body: "#5fa69c", glass: "#8fa0a8", roof: "#8f9cab", soffit: "#a9adb0", pitch: PITCHED },
};

/**
 * Turf: 札幌 and 函館 are all 洋芝 and 盛岡 a western mix, a deeper, bluer green; 新潟 is 野芝 alone,
 * which is still coming through in May and fading by late October; the rest are 野芝 overseeded
 * with ryegrass and green all year (jra.go.jp 馬場概要 for each meeting).
 */
const TURF: Record<string, "western" | "noshiba"> = {
  札幌: "western",
  函館: "western",
  盛岡: "western",
  新潟: "noshiba",
};

/** The turf's colour as a multiplier on the mown green, for the venue and the month raced. */
export const turfTint = (venue: string | null | undefined, month: number | null) => {
  const key = Object.keys(TURF).find((item) => (venue ?? "").includes(item));
  const kind = key ? TURF[key] : "overseeded";
  if (kind === "western") return [0.88, 1.02, 0.9] as const;
  if (kind === "noshiba" && month !== null) {
    if (month <= 5 || month >= 11) return [1.14, 1.0, 0.72] as const;
    if (month === 10) return [1.07, 1.0, 0.84] as const;
  }
  return [1, 1, 1] as const;
};

export type VenueLandmarks = {
  /** The main stand's colours and roof. */
  stand: Stand;
  screen: {
    width: number;
    height: number;
    /** infield: across the home straight facing the stand; backside: outside the back straight. */
    place: "infield" | "backside";
    /**
     * Where it stands (map metres, x east, y north, as lib/courses/outlines.json), read off the
     * venue's aerial photograph; and the compass bearing its picture faces, when that is not
     * simply the nearest stretch of the course.
     */
    at?: [number, number];
    heading?: number;
  };
  /** Light towers round the course, or 0. */
  floodlights: number;
  /**
   * How pale the dirt course's sand is, 0 (dark, many black grains) to 1 (white silica), from
   * what each track lays: see SAND below.
   */
  sand: number;
  /** Rail posts: JRA's rails are a white beam on green posts, the local tracks' all white. */
  railPosts: string;
  /** The horizon: 0 flat to 1 mountains all round; 0 open country to 1 a city skyline. */
  backdrop: {
    relief: number;
    urban: number;
    /** Compass bearing to 富士山, when it shows. */ fuji?: number;
  };
};

/** Sand paleness for a track whose sand we have not sourced. */
const DEFAULT_SAND = 0.3;

/** Towers for a lit course that publishes no count. */
const LIT_UNCOUNTED = 20;

const GENERIC: Record<"JRA" | "NAR", VenueLandmarks> = {
  JRA: {
    screen: { width: 60, height: 12, place: "infield" },
    floodlights: 0,
    backdrop: { relief: 0.3, urban: 0.4 },
    sand: DEFAULT_SAND,
    railPosts: "#2f7d5b",
    stand: PLAIN,
  },
  NAR: {
    screen: { width: 36, height: 9, place: "infield" },
    floodlights: 0,
    backdrop: { relief: 0.3, urban: 0.4 },
    sand: DEFAULT_SAND,
    railPosts: "#f5f5f2",
    stand: PLAIN,
  },
};

const VENUES: Record<string, Partial<VenueLandmarks>> = {
  東京: {
    screen: { width: 66.4, height: 11.2, place: "infield" },
    backdrop: { relief: 0.16, urban: 0.7, fuji: 248 },
  },
  京都: {
    screen: { width: 64, height: 10.8, place: "infield" },
    backdrop: { relief: 0.45, urban: 0.3 },
  },
  川崎: {
    screen: { width: 72, height: 16, place: "backside" },
    floodlights: 24,
    backdrop: { relief: 0.05, urban: 1 },
  },
  大井: { floodlights: 52, backdrop: { relief: 0.04, urban: 1 } },
  船橋: { floodlights: 26, backdrop: { relief: 0.04, urban: 0.9 } },
  門別: { floodlights: 42, backdrop: { relief: 0.3, urban: 0 } },
  高知: { floodlights: 22, backdrop: { relief: 0.6, urban: 0.3 } },
  園田: { floodlights: 22, backdrop: { relief: 0.3, urban: 0.7 } },
  // 中山 and 阪神 screens: jra.go.jp facilities pages (40.8 × 9.6 m; 46.4 × 11.2 m).
  中山: {
    screen: { width: 40.8, height: 9.6, place: "infield" },
    backdrop: { relief: 0.08, urban: 0.7 },
  },
  阪神: {
    screen: { width: 46.4, height: 11.2, place: "infield" },
    backdrop: { relief: 0.6, urban: 0.5 },
  },
  中京: { backdrop: { relief: 0.2, urban: 0.4 } },
  新潟: { backdrop: { relief: 0.2, urban: 0.2 } },
  福島: { backdrop: { relief: 0.6, urban: 0.4 } },
  小倉: { backdrop: { relief: 0.55, urban: 0.5 } },
  札幌: { backdrop: { relief: 0.45, urban: 0.6 } },
  函館: { backdrop: { relief: 0.4, urban: 0.3 } },
  浦和: { floodlights: LIT_UNCOUNTED, backdrop: { relief: 0.04, urban: 0.8 } },
  盛岡: { floodlights: LIT_UNCOUNTED, backdrop: { relief: 0.7, urban: 0.1 } },
  水沢: { floodlights: LIT_UNCOUNTED, backdrop: { relief: 0.4, urban: 0.2 } },
  金沢: { floodlights: 22, backdrop: { relief: 0.45, urban: 0.2 } },
  笠松: { backdrop: { relief: 0.15, urban: 0.3 } },
  名古屋: { floodlights: LIT_UNCOUNTED, backdrop: { relief: 0.1, urban: 0.3 } },
  姫路: { backdrop: { relief: 0.4, urban: 0.4 } },
  佐賀: { floodlights: LIT_UNCOUNTED, backdrop: { relief: 0.35, urban: 0.2 } },
  帯広: { backdrop: { relief: 0.3, urban: 0.2 } },
};

/**
 * The sand on each dirt course. JRA publishes the blend (jra.go.jp/keiba/baba/dirt, August
 * 2026): 青森 sand everywhere, dark with many black grains, cut with paler sand from 愛知
 * (greyish white), 福島 (brownish white) or Albany in Western Australia (white). The figure is
 * the pale share of the blend. Local tracks: 大井 (2023), 船橋 (2022), 門別 (2023), 園田 (2020),
 * 姫路 and 名古屋 (2025) run on white Albany silica; 金沢 and 笠松 on pale 瀬戸 hill sand; 川崎,
 * 浦和, 盛岡 and 水沢 on darker domestic sand (each track's ja.wikipedia page and notices).
 * Tracks not listed keep the middle value.
 */
const SAND: Record<string, number> = {
  札幌: 0,
  函館: 0.1,
  福島: 0.3,
  新潟: 0,
  東京: 0.2,
  中山: 0.2,
  中京: 0.45,
  京都: 0.2,
  阪神: 0.4,
  小倉: 0.3,
  大井: 1,
  船橋: 1,
  門別: 1,
  園田: 1,
  姫路: 1,
  名古屋: 1,
  金沢: 0.5,
  笠松: 0.5,
  川崎: 0.1,
  浦和: 0.1,
  盛岡: 0.1,
  水沢: 0.1,
};

/**
 * Where each venue's big screen stands, read off its aerial photograph (国土地理院, the venue's
 * public/venue-scenery/<slug>.webp): a long narrow structure by the inner rail casting a tall
 * shadow, opposite the stand. Map metres (x east, y north); `heading` is the compass bearing
 * the picture faces, square to the structure as photographed. 東京's is also mapped in
 * OpenStreetMap, 67 m long, which agrees. Venues not listed (the photograph did not settle
 * which structure is the screen) keep the usual place across the home straight.
 */
const SCREEN_AT: Record<string, { at: [number, number]; heading?: number }> = {
  東京: { at: [-124, 74], heading: 350 },
  中山: { at: [-83, 193], heading: 289 },
  京都: { at: [-3, 97], heading: 327 },
  阪神: { at: [-125, -68], heading: 202 },
  中京: { at: [-150, -24], heading: 330 },
  新潟: { at: [-135, -1], heading: 339 },
  福島: { at: [-57, 25], heading: 284 },
  小倉: { at: [64, 36], heading: 69 },
  船橋: { at: [-39, 43], heading: 0 },
  佐賀: { at: [-52, 30] },
  高知: { at: [19, 112] },
};

const JRA_VENUES = ["札幌", "函館", "福島", "新潟", "東京", "中山", "中京", "京都", "阪神", "小倉"];

export const venueLandmarks = (venue: string | null | undefined): VenueLandmarks => {
  const name = venue ?? "";
  const key = Object.keys(VENUES).find((item) => name.includes(item));
  const base = GENERIC[JRA_VENUES.some((item) => name.includes(item)) ? "JRA" : "NAR"];
  const sandKey = Object.keys(SAND).find((item) => name.includes(item));
  const screenKey = Object.keys(SCREEN_AT).find((item) => name.includes(item));
  const merged = { ...base, ...(key ? VENUES[key] : {}) };
  return {
    ...merged,
    screen: { ...merged.screen, ...(screenKey ? SCREEN_AT[screenKey] : {}) },
    sand: sandKey ? SAND[sandKey] : DEFAULT_SAND,
    stand: {
      ...PLAIN,
      ...(STANDS[Object.keys(STANDS).find((item) => name.includes(item)) ?? ""] ?? {}),
    },
  };
};
