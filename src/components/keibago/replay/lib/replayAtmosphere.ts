/** Where each venue is, for the sun's position. Only Tokyo is carried here. */
const JRA_VENUE_COORDINATES = { "05": { lat: 35.6637, lon: 139.4855, label: "東京" } };
const NAR_VENUE_COORDINATES: Record<string, { lat: number; lon: number; label: string }> = {};

/**
 * What the replay's sky looks like for a race: where the sun is at post time over the venue, and
 * what the card's 天候 and 馬場 do to the light. Pure numbers; the replay turns them into colours.
 */

export type ReplayConditions = {
  /** Race date as on the card: "2026/11/1", "2026-11-01" or "20261101". */
  raceDate?: string | null;
  /** "15:40" from the card or the day's schedule. */
  postTime?: string | null;
  raceNumber?: number | null;
  circuit: "JRA" | "NAR";
  venueName?: string | null;
  /** The race's name and grade, for the boards at the finish. */
  raceName?: string | null;
  grade?: string | null;
  /** 晴, 曇, 小雨, 雨, 小雪, 雪. */
  weather?: string | null;
  /** 良, 稍重, 重, 不良. */
  going?: string | null;
};

export type ReplayAtmosphere = {
  /** Sun height above the horizon and compass bearing (0 = north, 90 = east), degrees. */
  sunElevation: number;
  sunAzimuth: number;
  /** 0 clear to 1 fully overcast. */
  cloud: number;
  precipitation: "rain" | "snow" | null;
  /** 0 none, 0.5 light (小雨・小雪), 1 steady. */
  precipitationStrength: number;
  /** 0 dry (良) to 1 waterlogged (不良). */
  wetness: number;
  /** After dark: a ナイター under floodlights. */
  night: boolean;
};

/** Mid-Honshu, for a venue we have no coordinates for. */
const DEFAULT_GEO = { lat: 35.5, lon: 137 };

const venueGeo = (venueName: string | null | undefined) => {
  const name = venueName?.trim();
  if (!name) return DEFAULT_GEO;
  const match = [
    ...Object.values(JRA_VENUE_COORDINATES),
    ...Object.values(NAR_VENUE_COORDINATES),
  ].find((item) => name.includes(item.label) || item.label.includes(name));
  return match ?? DEFAULT_GEO;
};

const parseDate = (
  value: string | null | undefined,
): { year: number; month: number; day: number } | null => {
  const match = /(\d{4})\D?(\d{1,2})\D?(\d{1,2})/.exec(value ?? "");
  if (!match) return null;
  return { year: Number(match[1]), month: Number(match[2]), day: Number(match[3]) };
};

/** Minutes after midnight, Japan time: the card's post time, else a guess from the race number. */
export const postMinutes = (
  conditions: Pick<ReplayConditions, "postTime" | "raceNumber" | "circuit">,
) => {
  const match = /(\d{1,2}):(\d{2})/.exec(conditions.postTime ?? "");
  if (match) return Number(match[1]) * 60 + Number(match[2]);
  const race = conditions.raceNumber && conditions.raceNumber > 0 ? conditions.raceNumber : 11;
  // JRA posts 1R about 10:05 and each race about 34 minutes later (11R ≈ 15:45). NAR days vary
  // too much to guess, so it gets a mid-afternoon sun.
  return conditions.circuit === "JRA" ? 605 + (race - 1) * 34 : 15 * 60;
};

/**
 * Sun position from the usual low-precision formulas (declination and equation of time by day
 * of year), good to about a degree: plenty for light and shadows.
 */
export const sunPosition = (
  date: { year: number; month: number; day: number },
  minutesJst: number,
  lat: number,
  lon: number,
) => {
  const dayOfYear = Math.round(
    (Date.UTC(date.year, date.month - 1, date.day) - Date.UTC(date.year, 0, 0)) / 86_400_000,
  );
  const rad = Math.PI / 180;
  const declination = 23.44 * rad * Math.sin((2 * Math.PI * (284 + dayOfYear)) / 365);
  const b = (2 * Math.PI * (dayOfYear - 81)) / 364;
  const equationOfTime = 9.87 * Math.sin(2 * b) - 7.53 * Math.cos(b) - 1.5 * Math.sin(b);
  // JST is the mean time of 135°E; every degree east puts the sun 4 minutes ahead.
  const solarMinutes = minutesJst + 4 * (lon - 135) + equationOfTime;
  const hourAngle = (solarMinutes / 60 - 12) * 15 * rad;
  const phi = lat * rad;
  const sinElevation =
    Math.sin(phi) * Math.sin(declination) +
    Math.cos(phi) * Math.cos(declination) * Math.cos(hourAngle);
  const elevation = Math.asin(Math.max(-1, Math.min(1, sinElevation)));
  const azimuth =
    Math.atan2(
      Math.sin(hourAngle),
      Math.cos(hourAngle) * Math.sin(phi) - Math.tan(declination) * Math.cos(phi),
    ) + Math.PI;
  return { elevation: elevation / rad, azimuth: (((azimuth / rad) % 360) + 360) % 360 };
};

const WEATHER: Array<{
  match: RegExp;
  cloud: number;
  precipitation: ReplayAtmosphere["precipitation"];
  strength: number;
}> = [
  { match: /小雨/, cloud: 0.85, precipitation: "rain", strength: 0.5 },
  { match: /雨/, cloud: 1, precipitation: "rain", strength: 1 },
  { match: /小雪/, cloud: 0.85, precipitation: "snow", strength: 0.5 },
  { match: /雪/, cloud: 0.95, precipitation: "snow", strength: 1 },
  { match: /曇/, cloud: 0.7, precipitation: null, strength: 0 },
  { match: /晴/, cloud: 0, precipitation: null, strength: 0 },
];

const GOING: Array<[RegExp, number]> = [
  [/不良/, 1],
  [/稍重/, 0.35],
  [/重/, 0.7],
];

export const replayAtmosphere = (conditions: ReplayConditions): ReplayAtmosphere => {
  const date = parseDate(conditions.raceDate) ?? { year: 2026, month: 10, day: 1 };
  const { lat, lon } = venueGeo(conditions.venueName);
  const sun = sunPosition(date, postMinutes(conditions), lat, lon);
  const weather = WEATHER.find((item) => item.match.test(conditions.weather ?? ""));
  const going = GOING.find(([pattern]) => pattern.test(conditions.going ?? ""));
  return {
    sunElevation: sun.elevation,
    sunAzimuth: sun.azimuth,
    // An unknown sky stays a fair one, with a little haze.
    cloud: weather?.cloud ?? 0.15,
    precipitation: weather?.precipitation ?? null,
    precipitationStrength: weather?.strength ?? 0,
    // Rain with no going on the card still wets the track a little.
    wetness: going?.[1] ?? (weather?.precipitation === "rain" ? 0.35 : 0),
    night: sun.elevation < -4,
  };
};
