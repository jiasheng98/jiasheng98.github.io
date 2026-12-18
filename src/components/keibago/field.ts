/**
 * The field in the 3D scene: eight runners from the scenario bot's real run on 2026-11-01
 * Tokyo 7R (dirt 1600 m), the worked example on keibago.ai. Numbers, brackets, coats and the
 * two formations are from that run: `mid` is the story's back straight (600 m), `late` its last
 * furlong (1400 m). `gap` is lengths behind the leader, `lane` horses out from the rail.
 * The scene runs them on Tokyo's turf course, at the user's request, so the surface is not the
 * one that race was run on.
 */
export type Runner = {
  number: number;
  /** Seeds the horse's markings and silks; never shown. */
  name: string;
  bracket: number;
  coat: string;
  mid: { gap: number; lane: number };
  late: { gap: number; lane: number };
};

export const FIELD: Runner[] = [
  {
    number: 14,
    name: "ライフイズ",
    bracket: 8,
    coat: "黒鹿毛",
    mid: { gap: 0, lane: 1 },
    late: { gap: 5, lane: 1 },
  },
  {
    number: 12,
    name: "インテルメディオ",
    bracket: 7,
    coat: "栗毛",
    mid: { gap: 0.4, lane: 2.4 },
    late: { gap: 0, lane: 1 },
  },
  {
    number: 6,
    name: "コスモシェルベット",
    bracket: 4,
    coat: "栗毛",
    mid: { gap: 1.4, lane: 0 },
    late: { gap: 1, lane: 2.2 },
  },
  {
    number: 1,
    name: "シンギュラリティ",
    bracket: 1,
    coat: "青鹿毛",
    mid: { gap: 2.8, lane: 0.2 },
    late: { gap: 3.2, lane: 0 },
  },
  {
    number: 13,
    name: "コッレヴェッキオ",
    bracket: 7,
    coat: "鹿毛",
    mid: { gap: 3.1, lane: 3.6 },
    late: { gap: 2.2, lane: 3.4 },
  },
  {
    number: 4,
    name: "エドワードバローズ",
    bracket: 3,
    coat: "黒鹿毛",
    mid: { gap: 4.5, lane: 2 },
    late: { gap: 1.2, lane: 5 },
  },
  {
    number: 3,
    name: "キングクレオール",
    bracket: 2,
    coat: "鹿毛",
    mid: { gap: 5.6, lane: 0.2 },
    late: { gap: 7.5, lane: 2 },
  },
  {
    number: 5,
    name: "カルネヴァーレ",
    bracket: 3,
    coat: "黒鹿毛",
    mid: { gap: 7.3, lane: 1.4 },
    late: { gap: 5.5, lane: 6.2 },
  },
];
