import * as THREE from "three";
import { mergeStaticMeshes } from "./mergeStatic";
import type { CourseTrack } from "./track";

/**
 * The finish as it stands at the real tracks, modelled from photographs (Wikimedia Commons,
 * listed with each venue below), not from imagination:
 *
 * - The ゴール板 proper is the same everywhere: a slim dark-green cabinet with a mirror down the
 *   face the stand sees, on a block base just inside the inner rail at the line, and a
 *   floodlight mast behind it that lights the line for the photo-finish camera.
 * - Round it each venue has its own flat, cut-out frame standing on the ground: an arch, a
 *   horseshoe, a gantry. The ones we have a photograph of are built from it; the rest share one
 *   plain arch per circuit (DEFAULT_FRAME) until their photographs are found.
 * - The inner rail either side of the post is wrapped in a printed band: the year and venue on
 *   one side, the race on the other.
 * - Flower planters at the foot and a clipped hedge behind, where the photographs show them.
 *
 * JRA's graded races get a board painted for that race alone (ホープフルステークス, チャンピオンズ
 * カップ); that artwork is not reproduced. The race is named on the rail band, as it is on course.
 */

export type FinishCard = {
  venue?: string | null;
  raceName?: string | null;
  grade?: string | null;
  /** "2026/11/1", "2026-11-01" or "20261101". */
  raceDate?: string | null;
  /** After dark: the mast's lamps are lit. */
  night?: boolean;
  /** The race's course: where turf and dirt have their own posts, the right one is built. */
  surface?: "turf" | "dirt";
};

const ROMAJI: Record<string, string> = {
  札幌: "SAPPORO",
  函館: "HAKODATE",
  福島: "FUKUSHIMA",
  新潟: "NIIGATA",
  東京: "TOKYO",
  中山: "NAKAYAMA",
  中京: "CHUKYO",
  京都: "KYOTO",
  阪神: "HANSHIN",
  小倉: "KOKURA",
  門別: "MONBETSU",
  盛岡: "MORIOKA",
  水沢: "MIZUSAWA",
  浦和: "URAWA",
  船橋: "FUNABASHI",
  大井: "OI",
  川崎: "KAWASAKI",
  金沢: "KANAZAWA",
  笠松: "KASAMATSU",
  名古屋: "NAGOYA",
  園田: "SONODA",
  姫路: "HIMEJI",
  高知: "KOCHI",
  佐賀: "SAGA",
};

const FONT = '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif';
const SANS = '"Space Grotesk", "Helvetica Neue", "Noto Sans JP", sans-serif';

const venueKey = (venue: string | null | undefined) =>
  Object.keys(ROMAJI).find((name) => (venue ?? "").includes(name)) ?? null;

const dateParts = (raceDate: string | null | undefined) => {
  const match = /(\d{4})\D?(\d{1,2})\D?(\d{1,2})/.exec(raceDate ?? "");
  return match ? { year: match[1], month: Number(match[2]), day: Number(match[3]) } : null;
};

const texture = (canvas: HTMLCanvasElement) => {
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  return map;
};

const canvas = (w: number, h: number) => {
  const element = document.createElement("canvas");
  element.width = w;
  element.height = h;
  return [element, element.getContext("2d")!] as const;
};

// ---------------------------------------------------------------------------------------------
// Frames: flat boards cut to an arch, standing on the ground and facing the stand.

/**
 * An arch board. `legs` true is an inverted U (a half circle on two straight legs down to the
 * ground); false is a ring open at the bottom by `open` radians either side of straight down
 * (a horseshoe; a ring cut off by the ground when `open` is where it meets it).
 */
type Arch = {
  /** Outer radius, width of the band, height of the arc's centre above the ground: metres. */
  radius: number;
  band: number;
  centre: number;
  legs: boolean;
  open?: number;
};

const archShape = ({ radius, band, centre, legs, open = 0 }: Arch) => {
  const shape = new THREE.Shape();
  const inner = radius - band;
  if (legs) {
    shape.moveTo(radius, 0);
    shape.lineTo(radius, centre);
    shape.absarc(0, centre, radius, 0, Math.PI, false);
    shape.lineTo(-radius, 0);
    shape.lineTo(-inner, 0);
    shape.lineTo(-inner, centre);
    shape.absarc(0, centre, inner, Math.PI, 0, true);
    shape.lineTo(inner, 0);
  } else {
    const start = -Math.PI / 2 + open;
    const end = (3 * Math.PI) / 2 - open;
    shape.absarc(0, centre, radius, start, end, false);
    shape.absarc(0, centre, inner, end, start, true);
  }
  shape.closePath();
  return shape;
};

/** What is painted on an arch: called with a canvas whose pixels map to the board's metres. */
type Painter = (
  ctx: CanvasRenderingContext2D,
  tools: {
    /** Canvas pixel of a point on the board (x across from the middle, y up from the ground). */
    px: (x: number) => number;
    py: (y: number) => number;
    metre: number;
    /** Text following the band over the top, reading left to right, centred on `at` degrees
     *  from the top (negative to the left). */
    arcText: (text: string, size: number, at?: number, spacing?: number) => void;
    /** Lettering turned on its side, centred at (x, y): reading down, or up with `up`. */
    sideways: (
      text: string,
      x: number,
      y: number,
      size: number,
      up?: boolean,
      font?: string,
    ) => void;
    /** Upright characters down a leg or side, from `top` metres above the ground. */
    column: (text: string, x: number, top: number, size: number, font?: string) => void;
  },
) => void;

const archBoard = (arch: Arch, paint: Painter, depth = 0.14) => {
  const width = arch.radius * 2;
  const height = arch.centre + arch.radius;
  const metre = 1024 / Math.max(width, height);
  const [element, ctx] = canvas(Math.ceil(width * metre), Math.ceil(height * metre));
  const px = (x: number) => (x + arch.radius) * metre;
  const py = (y: number) => (height - y) * metre;
  const middle = arch.radius - arch.band / 2;
  paint(ctx, {
    px,
    py,
    metre,
    arcText: (text, size, at = 0, spacing = 1.05) => {
      const chars = [...text];
      ctx.font = `bold ${Math.round(size * metre)}px ${SANS}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const widths = chars.map((char) => (ctx.measureText(char).width / metre) * spacing);
      const total = widths.reduce((sum, w) => sum + w, 0);
      let along = -total / 2;
      chars.forEach((char, i) => {
        // Angle from the top of the arc, clockwise.
        const angle = THREE.MathUtils.degToRad(at) + (along + widths[i] / 2) / middle;
        along += widths[i];
        ctx.save();
        ctx.translate(px(middle * Math.sin(angle)), py(arch.centre + middle * Math.cos(angle)));
        ctx.rotate(angle);
        ctx.fillText(char, 0, 0);
        ctx.restore();
      });
    },
    sideways: (text, x, y, size, up = false, font = SANS) => {
      ctx.font = `bold ${Math.round(size * metre)}px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.save();
      ctx.translate(px(x), py(y));
      ctx.rotate(up ? -Math.PI / 2 : Math.PI / 2);
      ctx.fillText(text, 0, 0);
      ctx.restore();
    },
    column: (text, x, top, size, font = FONT) => {
      ctx.font = `bold ${Math.round(size * metre)}px ${font}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      [...text].forEach((char, i) => ctx.fillText(char, px(x), py(top - size * (i + 0.5) * 1.08)));
    },
  });
  const map = texture(element);
  // Cap UVs are the shape's own metres.
  map.repeat.set(1 / (element.width / metre), 1 / (element.height / metre));
  map.offset.set(arch.radius / (element.width / metre), 0);
  const edge = new THREE.MeshStandardMaterial({ color: "#d9dadb", roughness: 0.6 });
  const board = new THREE.Mesh(
    new THREE.ExtrudeGeometry(archShape(arch), { depth, bevelEnabled: false, curveSegments: 48 }),
    [new THREE.MeshStandardMaterial({ map, roughness: 0.45 }), edge],
  );
  board.position.z = -depth / 2;
  return board;
};

/** Longest text that fits `room` metres at `size` a character: shrinks the size to fit. */
const fit = (text: string, room: number, size: number) =>
  Math.min(size, room / Math.max(1, [...text].length) / 1.08);

type Card = {
  raceName: string;
  date: string;
  year: string;
  romaji: string;
  surface: "turf" | "dirt";
};

/**
 * Each venue's frame, from its photograph. Returns the frame's parts in the post's own space:
 * x along the course, y up, z towards the stand.
 */
const FRAMES: Record<string, (card: Card) => THREE.Object3D[]> = {
  // File:大井競馬場右周りのゴール板。.jpg — a red arch on straight legs, TOKYO CITY KEIBA in white
  // over the top, the race down the left leg and the date down the right, gold sweeps of ribbon.
  大井: ({ raceName, date }) => {
    const arch: Arch = { radius: 1.65, band: 0.78, centre: 3.3, legs: true };
    return [
      archBoard(arch, (ctx, { px, py, metre, arcText, column }) => {
        ctx.fillStyle = "#c4202b";
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        // The ribbon: gold and silver sweeps across each leg.
        for (const [x, y, colour] of [
          [-1.26, 3.6, "#d9b25a"],
          [1.26, 1.5, "#cfd3d8"],
        ] as const) {
          ctx.save();
          ctx.translate(px(x), py(y));
          ctx.rotate(-0.5);
          const sweep = ctx.createLinearGradient(0, -0.5 * metre, 0, 0.5 * metre);
          sweep.addColorStop(0, "rgba(255,255,255,0)");
          sweep.addColorStop(0.5, colour);
          sweep.addColorStop(1, "rgba(255,255,255,0)");
          ctx.fillStyle = sweep;
          ctx.fillRect(-1.2 * metre, -0.5 * metre, 2.4 * metre, 1 * metre);
          ctx.restore();
        }
        ctx.fillStyle = "#ffffff";
        arcText("TOKYO CITY KEIBA", 0.36);
        column(raceName, -1.26, 3.05, fit(raceName, 2.6, 0.42));
        column(date, 1.26, 3.05, fit(date, 1.5, 0.34), SANS);
        ctx.font = `bold ${Math.round(0.3 * metre)}px ${SANS}`;
        ctx.fillText("TCK", px(1.26), py(0.45));
      }),
    ];
  },
  // File:門別競馬場のゴール板（2015年6月）.JPG — a wide blue ring standing in the ground, a navy
  // band inside it with yellow stars, MOMBETSU up the left and RACE COURSE down the right in
  // white, and a navy plate across the top: GRAND CHARIOT NIGHTER.
  門別: () => {
    const arch: Arch = { radius: 3.5, band: 1.05, centre: 2.2, legs: false, open: 0.89 };
    const ring = archBoard(arch, (ctx, { px, py, metre, arcText }) => {
      ctx.fillStyle = "#2f55c8";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.strokeStyle = "#16255e";
      ctx.lineWidth = 0.5 * metre;
      ctx.beginPath();
      ctx.arc(px(0), py(arch.centre), (arch.radius - arch.band / 2) * metre, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      arcText("MOMBETSU", 0.34, -62);
      arcText("RACE COURSE", 0.34, 58);
      ctx.fillStyle = "#f4d23c";
      arcText("★ ● ★ ● ★", 0.36, 0, 1.25);
      arcText("★ ● ★", 0.3, -122, 1.3);
      arcText("★ ● ★", 0.3, 122, 1.3);
    });
    const [element, ctx] = canvas(1024, 160);
    ctx.fillStyle = "#16255e";
    ctx.fillRect(0, 0, 1024, 160);
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, 996, 132);
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold 62px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("GRAND CHARIOT NIGHTER", 512, 84, 940);
    const plate = new THREE.Mesh(
      new THREE.BoxGeometry(4.6, 0.72, 0.1),
      new THREE.MeshStandardMaterial({ map: texture(element), roughness: 0.5 }),
    );
    plate.position.set(0, arch.centre + arch.radius + 0.1, 0.14);
    return [ring, plate];
  },
  // File:Himeji Racecourse Finishing post.jpg — a small white horseshoe held up on brackets
  // either side of the cabinet, HIMEJI RACE COURSE round it in green.
  姫路: () => {
    const arch: Arch = { radius: 1.15, band: 0.34, centre: 3.1, legs: false, open: 0.55 };
    const shoe = archBoard(arch, (ctx, { arcText }) => {
      ctx.fillStyle = "#f4f4f0";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.fillStyle = "#2f9a4f";
      arcText("HIMEJI RACE COURSE", 0.2, 0, 1.12);
    });
    const white = new THREE.MeshStandardMaterial({ color: "#f1f1ee", roughness: 0.6 });
    const brackets = [-1, 1].map((side) => {
      const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.5, 0.3), white);
      bracket.position.set(side * 0.85, 1.75, 0);
      return bracket;
    });
    const posts = [-1, 1].map((side) => {
      const support = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.5, 0.1), white);
      support.position.set(side * 0.85, 0.75, 0);
      return support;
    });
    return [shoe, ...brackets, ...posts];
  },
  // File:Kyoto Racecourse 2023 5.jpg (right half, after the 2023 reopening) — three horseshoes
  // one inside the other on straight legs: green, white with KYOTO down its right leg, green.
  京都: ({ surface }) => {
    const plain =
      (colour: string): Painter =>
      (ctx) => {
        ctx.fillStyle = colour;
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      };
    if (surface === "dirt") {
      // File:Kyoto Racecourse 2023 4.jpg (right half) — the dirt course's: one broad red-orange
      // horseshoe with KYOTO in white down its right leg, a slim blue one inside it.
      const red = archBoard(
        { radius: 1.9, band: 0.5, centre: 3.5, legs: true },
        (ctx, { sideways }) => {
          ctx.fillStyle = "#c8452c";
          ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.fillStyle = "#ffffff";
          sideways("KYOTO", 1.65, 2.3, 0.36, false, FONT);
        },
      );
      const blue = archBoard(
        { radius: 0.95, band: 0.16, centre: 2.9, legs: true },
        plain("#2440b0"),
      );
      blue.position.z += 0.45;
      return [red, blue];
    }
    const green = "#2f8a4c";
    const outer = archBoard({ radius: 1.9, band: 0.42, centre: 3.6, legs: true }, plain(green));
    const white = archBoard(
      { radius: 1.42, band: 0.42, centre: 3.2, legs: true },
      (ctx, { sideways }) => {
        ctx.fillStyle = "#f2f1ec";
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.fillStyle = green;
        sideways("KYOTO", 1.21, 2.2, 0.32, false, FONT);
      },
    );
    const inner = archBoard({ radius: 0.94, band: 0.36, centre: 2.8, legs: true }, plain(green));
    // Stepped towards the stand, as the three stand one in front of the other.
    outer.position.z -= 0.5;
    inner.position.z += 0.5;
    return [outer, white, inner];
  },
  // File:中山競馬場のゴール板（第49回ステイヤーズステークス、2015年12月5日）.JPG — a blue steel
  // gantry: two square posts with a braced frame between their heads, and a group of red
  // galloping horses and riders cut from sheet standing on top.
  中山: () => {
    const blue = new THREE.MeshStandardMaterial({
      color: "#2f6fd0",
      roughness: 0.45,
      metalness: 0.2,
    });
    const parts: THREE.Object3D[] = [];
    const beam = (w: number, h: number, x: number, y: number, turn = 0) => {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.16), blue);
      mesh.position.set(x, y, 0);
      mesh.rotation.z = turn;
      parts.push(mesh);
    };
    for (const side of [-1, 1]) beam(0.2, 6.2, side * 1.15, 3.1);
    beam(2.5, 0.16, 0, 6.12);
    beam(2.5, 0.16, 0, 4.7);
    // Cross-bracing in the head of the frame.
    beam(2.7, 0.12, 0, 5.41, Math.atan2(1.42, 2.3));
    beam(2.7, 0.12, 0, 5.41, -Math.atan2(1.42, 2.3));
    const [element, ctx] = canvas(512, 384);
    // Two horses and riders at the gallop, overlapping, as flat red shapes.
    const horse = (dx: number, dy: number, colour: string) => {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.fillStyle = colour;
      ctx.beginPath();
      // Body, neck and head.
      ctx.ellipse(210, 210, 120, 52, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(110, 190);
      ctx.lineTo(48, 108);
      ctx.lineTo(18, 132);
      ctx.lineTo(30, 152);
      ctx.lineTo(58, 150);
      ctx.lineTo(120, 236);
      ctx.fill();
      // Legs flung out fore and aft.
      ctx.lineWidth = 20;
      ctx.lineCap = "round";
      ctx.strokeStyle = colour;
      for (const [x1, y1, x2, y2, x3, y3] of [
        [130, 240, 70, 290, 20, 270],
        [150, 250, 110, 320, 60, 330],
        [300, 240, 370, 280, 420, 330],
        [290, 245, 340, 310, 390, 360],
      ]) {
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.lineTo(x3, y3);
        ctx.stroke();
      }
      // Tail streaming, and the rider crouched over the withers.
      ctx.beginPath();
      ctx.moveTo(325, 190);
      ctx.quadraticCurveTo(400, 170, 440, 210);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(170, 132, 62, 30, -0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(118, 92, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };
    horse(60, -20, "#d8432f");
    horse(0, 10, "#e02a3c");
    const figures = new THREE.Mesh(
      new THREE.PlaneGeometry(2.9, 2.2),
      new THREE.MeshStandardMaterial({
        map: texture(element),
        alphaTest: 0.5,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.5,
      }),
    );
    figures.position.set(-0.35, 6.9, 0.1);
    parts.push(figures);
    return parts;
  },
  // File:Winning posts of Kokura Racecourse 260712.jpg (the turf post, nearer the stand) — two
  // green uprights studded with yellow stars, bowed apart like a lyre, carrying a green-edged
  // triangle with a pink face over the name KOKURA in white on green.
  小倉: () => {
    const arch: Arch = { radius: 1.25, band: 0.3, centre: 3.1, legs: false, open: 0.62 };
    const lyre = archBoard(arch, (ctx, { arcText }) => {
      ctx.fillStyle = "#2f8a4c";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.fillStyle = "#f4d23c";
      arcText("★ ★ ★ ★ ★ ★ ★ ★ ★ ★ ★ ★ ★ ★", 0.2, 0, 1.2);
    });
    const [element, ctx] = canvas(512, 512);
    ctx.fillStyle = "#2f8a4c";
    ctx.beginPath();
    ctx.moveTo(256, 10);
    ctx.lineTo(500, 500);
    ctx.lineTo(12, 500);
    ctx.fill();
    ctx.fillStyle = "#e0568c";
    ctx.beginPath();
    ctx.moveTo(256, 110);
    ctx.lineTo(386, 384);
    ctx.lineTo(126, 384);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold 82px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("KOKURA", 256, 446, 400);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(2.6, 2.6),
      new THREE.MeshStandardMaterial({
        map: texture(element),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.5,
      }),
    );
    sign.position.set(0, 5.75, 0.12);
    return [lyre, sign];
  },
};

/** A raised horseshoe (open end down) on a green post frame, lettered round the curve. */
const raisedShoe = (
  colour: string,
  ink: string,
  left: string,
  right: string,
  { radius = 1.25, band = 0.5, centre = 3.3 } = {},
): THREE.Object3D[] => {
  const shoe = archBoard({ radius, band, centre, legs: false, open: 0.5 }, (ctx, { arcText }) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.fillStyle = ink;
    if (right) {
      arcText(left, band * 0.5, -62, 1.1);
      arcText(right, band * 0.5, 62, 1.1);
    } else arcText(left, band * 0.5, 0, 1.1);
  });
  const green = new THREE.MeshStandardMaterial({ color: "#3f9a5c", roughness: 0.6 });
  const supports = [-1, 1].map((side) => {
    const support = new THREE.Mesh(new THREE.BoxGeometry(0.08, centre, 0.08), green);
    support.position.set(side * 0.42, centre / 2, -0.1);
    return support;
  });
  return [shoe, ...supports];
};

// Frames found by the venue research, each from the Commons photograph named.
Object.assign(FRAMES, {
  // File:Kawasaki Racecourse 001.jpg (c. 2010) — a tall blue ladder tower of two posts, a round
  // dark-green sign with a gold rim on top. Its emblem is not legible in the photograph, so the
  // disc carries the rim alone.
  川崎: () => {
    const blue = new THREE.MeshStandardMaterial({
      color: "#2a62c8",
      roughness: 0.45,
      metalness: 0.2,
    });
    const parts: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const upright = new THREE.Mesh(new THREE.BoxGeometry(0.2, 7.4, 0.2), blue);
      upright.position.set(side * 0.55, 3.7, 0);
      parts.push(upright);
    }
    for (let y = 2.6; y < 7.2; y += 0.75) {
      const rung = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.1), blue);
      rung.position.set(0, y, 0);
      parts.push(rung);
    }
    const [element, ctx] = canvas(256, 256);
    ctx.fillStyle = "#1d4a36";
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = "#d9b25a";
    ctx.lineWidth = 16;
    ctx.beginPath();
    ctx.arc(128, 128, 104, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(128, 128, 78, 0, Math.PI * 2);
    ctx.stroke();
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.05, 0.24, 40),
      new THREE.MeshStandardMaterial({ color: "#1d4a36", roughness: 0.5 }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 8.2, 0);
    const face = new THREE.Mesh(
      new THREE.CircleGeometry(1.0, 40),
      new THREE.MeshStandardMaterial({ map: texture(element), roughness: 0.45 }),
    );
    face.position.set(0, 8.2, 0.13);
    parts.push(rim, face);
    return parts;
  },
  // File:ショウナンナデシコ.jpg (2022) — a pale blue-white horseshoe on a green frame,
  // "Funabashi Racecourse" round the curve.
  船橋: () =>
    raisedShoe("#dfeaf6", "#7f97c4", "Funabashi Racecourse", "", {
      radius: 1.5,
      band: 0.5,
      centre: 3.6,
    }),
  // File:Mizusawa Racecourse Goal 20080824.JPG — a blue horseshoe edged in white on a green
  // post, "Mizusawa" up the left and "Race Track" down the right.
  水沢: () => raisedShoe("#2f6fd0", "#ffffff", "Mizusawa", "Race Track"),
  // File:Urawa kinen day at Urawa racecourse (37892525164).jpg (2017) — a blue arch on broad
  // legs with white scrollwork at the shoulders, URAWA down the left leg and RACE COURSE down
  // the right, an oval emblem on top over 浦和競馬.
  浦和: () => {
    const arch: Arch = { radius: 1.7, band: 0.7, centre: 3.0, legs: true };
    const board = archBoard(arch, (ctx, { px, py, metre, sideways }) => {
      ctx.fillStyle = "#2a62c8";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.fillStyle = "#ffffff";
      sideways("URAWA", -1.35, 1.7, 0.46, true);
      sideways("RACE COURSE", 1.35, 1.7, 0.36);
      ctx.font = `bold ${Math.round(0.26 * metre)}px ${FONT}`;
      ctx.fillText("浦和競馬", px(0), py(4.36));
      // Scrollwork at each shoulder.
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 0.035 * metre;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(px(side * 0.95), py(3.95), 0.16 * metre, 0, Math.PI * 1.5);
        ctx.stroke();
      }
    });
    const [element, ctx] = canvas(256, 160);
    ctx.fillStyle = "#16307a";
    ctx.beginPath();
    ctx.ellipse(128, 80, 124, 76, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.ellipse(128, 80, 112, 64, 0, 0, Math.PI * 2);
    ctx.stroke();
    const emblem = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.06),
      new THREE.MeshStandardMaterial({
        map: texture(element),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
      }),
    );
    emblem.position.set(0, 5.3, 0.1);
    return [board, emblem];
  },
  // File:Kozukata Sho 2024.jpg — a royal-blue arch on straight legs inside a silver-white laurel
  // wreath, ORO at the top.
  盛岡: () => {
    const arch: Arch = { radius: 1.5, band: 0.62, centre: 3.3, legs: true };
    const board = archBoard(arch, (ctx, { arcText }) => {
      ctx.fillStyle = "#2f6fd0";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.fillStyle = "#ffffff";
      arcText("ORO", 0.36, 0, 1.2);
    });
    // The wreath: two sprays of leaves rising either side and meeting short of the top.
    const [element, ctx] = canvas(512, 512);
    ctx.fillStyle = "#e4e7ea";
    for (const side of [-1, 1]) {
      for (let i = 0; i < 15; i += 1) {
        const angle = 0.5 + (i / 14) * 2.3;
        const x = 256 + side * Math.sin(angle) * 215;
        const y = 285 + Math.cos(angle) * 215;
        for (const lean of [-0.7, 0.7]) {
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate(side * (Math.PI / 2 - angle) + lean * 0.6);
          ctx.beginPath();
          ctx.ellipse(0, -22, 10, 26, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }
    const wreath = new THREE.Mesh(
      new THREE.PlaneGeometry(4.4, 4.4),
      new THREE.MeshStandardMaterial({
        map: texture(element),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.5,
      }),
    );
    wreath.position.set(0, 3.2, 0.12);
    return [board, wreath];
  },
});

/** A flat upright board with lettering turned on its side, for pillar-type posts. */
const pillarBoard = (
  width: number,
  height: number,
  colour: string,
  ink: string,
  text: string,
  { up = false, edge = "" }: { up?: boolean; edge?: string } = {},
) => {
  const [element, ctx] = canvas(Math.round((width / height) * 1024), 1024);
  ctx.fillStyle = colour;
  ctx.fillRect(0, 0, element.width, 1024);
  if (edge) {
    ctx.fillStyle = edge;
    ctx.fillRect(0, 0, element.width * 0.12, 1024);
    ctx.fillRect(element.width * 0.88, 0, element.width * 0.12, 1024);
  }
  if (text) {
    ctx.fillStyle = ink;
    ctx.font = `bold ${Math.round(element.width * 0.6)}px ${SANS}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.save();
    ctx.translate(element.width / 2, 512);
    ctx.rotate(up ? -Math.PI / 2 : Math.PI / 2);
    ctx.fillText(text, 0, 0, 900);
    ctx.restore();
  }
  const side = new THREE.MeshStandardMaterial({ color: colour, roughness: 0.55 });
  const face = new THREE.MeshStandardMaterial({ map: texture(element), roughness: 0.5 });
  const board = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.14), [
    side,
    side,
    side,
    side,
    face,
    side,
  ]);
  board.position.y = height / 2;
  return board;
};

Object.assign(FRAMES, {
  // File:Guide Horses of Tokyo Racecourse 2021.jpg — two white legs edged in mint green leaning
  // in towards each other, TOKYO in red down each, mint shoulders, and a blue diamond between
  // their heads with 東京 in white.
  東京: () => {
    const parts: THREE.Object3D[] = [];
    for (const side of [-1, 1]) {
      const leg = pillarBoard(0.62, 5.4, "#f3f4f0", "#d8303a", "TOKYO", { edge: "#8fd6c2" });
      const holder = new THREE.Group();
      holder.add(leg);
      holder.position.x = side * 1.25;
      holder.rotation.z = side * 0.12;
      parts.push(holder);
      const shoulder = new THREE.Mesh(
        new THREE.BoxGeometry(1.5, 0.5, 0.14),
        new THREE.MeshStandardMaterial({ color: "#8fd6c2", roughness: 0.55 }),
      );
      shoulder.position.set(side * 0.95, 5.45, 0);
      parts.push(shoulder);
    }
    const [element, ctx] = canvas(256, 256);
    ctx.translate(128, 128);
    ctx.rotate(Math.PI / 4);
    ctx.fillStyle = "#2f9ad0";
    ctx.fillRect(-88, -88, 176, 176);
    ctx.rotate(-Math.PI / 4);
    ctx.fillStyle = "#ffffff";
    ctx.font = `bold 54px ${FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("東京", 0, 22);
    const diamond = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.9),
      new THREE.MeshStandardMaterial({
        map: texture(element),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.5,
      }),
    );
    diamond.position.set(0, 5.6, 0.12);
    parts.push(diamond);
    return parts;
  },
  // File:Hanshin Racecourse-20150307-11R-TulipSyo(GIII)-Goal.JPG — twin tall slim white pillars
  // joined by a crossbar, HANSHIN down one of them; red on the turf course's post, blue on the
  // dirt course's (the second post in the same photograph).
  阪神: ({ surface }: Card) => {
    const ink = surface === "dirt" ? "#2449a8" : "#d8303a";
    const left = pillarBoard(0.5, 7.4, "#f3f4f0", ink, "HANSHIN", { edge: ink });
    const right = pillarBoard(0.5, 7.4, "#f3f4f0", ink, "", { edge: ink });
    left.position.x = -0.75;
    right.position.x = 0.75;
    const bar = new THREE.Mesh(
      new THREE.BoxGeometry(1.5, 0.22, 0.16),
      new THREE.MeshStandardMaterial({ color: ink, roughness: 0.5 }),
    );
    bar.position.set(0, 5.6, 0);
    return [left, right, bar];
  },
  // File:新潟競馬場20231028-P1032764.jpg — two tall narrow cream-and-orange pillars and a crested
  // ibis (トキ), white with red, on top. The pillars' lettering is not legible in the photograph
  // and is left off.
  新潟: () => {
    const parts: THREE.Object3D[] = [-1, 1].map((side) => {
      const pillar = pillarBoard(0.5, 5.2, "#f6ead2", "#000000", "", { edge: "#ee8b3a" });
      pillar.position.x = side * 0.8;
      return pillar;
    });
    const [element, ctx] = canvas(256, 256);
    // The ibis, wings half raised.
    ctx.fillStyle = "#f7f4ee";
    ctx.beginPath();
    ctx.ellipse(128, 160, 70, 38, -0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(110, 150);
    ctx.quadraticCurveTo(150, 40, 215, 60);
    ctx.quadraticCurveTo(190, 120, 160, 160);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(70, 110, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#e8452c";
    ctx.beginPath();
    ctx.arc(62, 108, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(110, 150);
    ctx.quadraticCurveTo(160, 90, 205, 78);
    ctx.quadraticCurveTo(180, 130, 160, 160);
    ctx.fillStyle = "#f29a7a";
    ctx.fill();
    ctx.strokeStyle = "#2a2a2a";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(52, 118);
    ctx.quadraticCurveTo(24, 140, 14, 178);
    ctx.stroke();
    const ibis = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshStandardMaterial({
        map: texture(element),
        alphaTest: 0.5,
        side: THREE.DoubleSide,
        roughness: 0.6,
      }),
    );
    ibis.position.set(0, 5.6, 0.1);
    parts.push(ibis);
    return parts;
  },
  // File:2026 Fukushima TV Sho.jpg — the tall arch the circuit's common frame is taken from.
  福島: ({ romaji }: Card) => [tallArch("#2449a8", "#ffffff", romaji, "RACECOURSE")],
});

// Frames reported by the venue research from the photographs and official pages named; these
// were read by the researcher, not checked against the picture a second time here.
Object.assign(FRAMES, {
  // File:第37回白山大賞典で優勝馬インカンテーションがゴールした瞬間（2017年10月3日）.jpg — a cream
  // horseshoe lettered KANAZAWA RACE COURSE in dark green. (Repainted for the 2021 JBC; the
  // colour since is not known.)
  金沢: () =>
    raisedShoe("#f1ecc8", "#1f5a3a", "KANAZAWA RACE COURSE", "", {
      radius: 1.5,
      band: 0.5,
      centre: 3.6,
    }),
  // File:Jingi and Centurion 201001.jpg — a dark green horseshoe, SONODA RACE COURSE in cream.
  園田: () =>
    raisedShoe("#1f5a3a", "#f4efd8", "SONODA RACE COURSE", "", {
      radius: 1.5,
      band: 0.5,
      centre: 3.6,
    }),
  // File:Saga race cource plate.jpg — a mid-green horseshoe edged in white, SAGA HORSE RACE.
  佐賀: () =>
    raisedShoe("#3f9a5c", "#ffffff", "SAGA HORSE RACE", "", {
      radius: 1.5,
      band: 0.5,
      centre: 3.6,
    }),
  // kasamatsu-keiba.com/courseinfo (the new colours) — a tall round-topped arch in sky blue,
  // KASAMATSU HORSE RACE and stars in orange up the left leg, over the top and down the right.
  笠松: () => [
    archBoard(
      { radius: 1.5, band: 0.56, centre: 4.4, legs: true },
      (ctx, { arcText, sideways }) => {
        ctx.fillStyle = "#a9d8f2";
        ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
        ctx.fillStyle = "#f08a2c";
        sideways("KASAMATSU", -1.22, 2.5, 0.36, true);
        arcText("HORSE", 0.34, 0, 1.15);
        sideways("RACE ★★★", 1.22, 2.5, 0.36);
      },
    ),
  ],
  // File:Nagoya race cource goalline.jpg (弥富) — a tall orange-yellow arch, 金シャチ けいば brushed
  // on it in black. (The mascot at its head is not drawn.)
  名古屋: () => [
    archBoard({ radius: 1.5, band: 0.6, centre: 4.4, legs: true }, (ctx, { column }) => {
      ctx.fillStyle = "#f2a528";
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.fillStyle = "#17130f";
      column("金シャチ", -1.2, 4.2, 0.46);
      column("けいば", 1.2, 4.2, 0.46);
    }),
  ],
});

const JRA_VENUES = ["札幌", "函館", "福島", "新潟", "東京", "中山", "中京", "京都", "阪神", "小倉"];

/**
 * Where we have no photograph of a venue's own current frame (札幌, 函館, 中京 among JRA's),
 * every JRA course gets the same one and every NAR course the same one, so the finish never
 * stands bare: the tall arch 福島 uses, lettered with the course's own name, blue for JRA and
 * green for the local tracks.
 */
const tallArch = (colour: string, ink: string, left: string, right: string) =>
  archBoard({ radius: 1.5, band: 0.56, centre: 4.4, legs: true }, (ctx, { sideways }) => {
    ctx.fillStyle = colour;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.fillStyle = ink;
    sideways(left, -1.22, 2.5, 0.36, true);
    sideways(right, 1.22, 2.5, 0.36);
  });

const DEFAULT_FRAME = {
  // The form 福島 dresses its post in (File:2026 Fukushima TV Sho.jpg): a tall round-topped arch,
  // the course's name up the left leg and RACECOURSE down the right.
  JRA: ({ romaji }: Card): THREE.Object3D[] => [
    tallArch("#2449a8", "#ffffff", romaji || "JRA", "RACECOURSE"),
  ],
  NAR: ({ romaji }: Card): THREE.Object3D[] => [
    tallArch("#1f7a52", "#ffffff", romaji || "KEIBA", "RACE COURSE"),
  ],
};

/** Venues whose photographs show planters of flowers at the post, and a clipped hedge behind. */
const FLOWERS = ["中山", "中京", "京都", "小倉"];
const HEDGE = ["中山", "中京", "大井", "姫路"];

/** The printed band round the inner rail: white on a deep colour, a red cap at the post end. */
const wrapFace = (text: string, background: string, colour: string) => {
  const [element, ctx] = canvas(1024, 64);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 1024, 64);
  ctx.fillStyle = colour;
  ctx.font = `italic bold 44px ${SANS}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 512, 34, 980);
  return texture(element);
};

/** Flowers seen from the side and above: dense blooms in two colours over leaves. */
const flowerTexture = (seed: number) => {
  const [element, ctx] = canvas(256, 128);
  ctx.fillStyle = "#2f5a2a";
  ctx.fillRect(0, 0, 256, 128);
  let s = seed;
  const rand = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const palettes = [
    ["#3c4fb8", "#f2c230", "#ffffff"],
    ["#d8432f", "#f2c230", "#ffffff"],
    ["#8a3fb0", "#f4f1e8", "#f2c230"],
  ];
  const colours = palettes[seed % palettes.length];
  // Blooms big and dense enough to keep their colour from the broadcast camera.
  for (let i = 0; i < 700; i += 1) {
    ctx.fillStyle = colours[Math.floor(rand() * colours.length)];
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 128, 5 + rand() * 5, 0, Math.PI * 2);
    ctx.fill();
  }
  const map = texture(element);
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  return map;
};

/** Local frame at the finish: +z out across the course (towards the stand), +x along it. */
const frameAt = (track: CourseTrack, u: number, offset: number) => {
  const { position } = track.at(u, offset);
  const out = track.outwardAt(u).setY(0).normalize();
  const up = new THREE.Vector3(0, 1, 0);
  const x = new THREE.Vector3().crossVectors(up, out).normalize();
  const quaternion = new THREE.Quaternion().setFromRotationMatrix(
    new THREE.Matrix4().makeBasis(x, up, out),
  );
  return { position: new THREE.Vector3(position.x, track.heightAt(u), position.z), quaternion };
};

export const addFinishDressing = (scene: THREE.Scene, track: CourseTrack, card: FinishCard) => {
  if (!track.closed) return;
  const finish = track.finishU();
  const group = new THREE.Group();
  const venue = venueKey(card.venue);
  const venueName = venue ? `${venue}競馬場` : "競馬場";
  // The name goes without its grade's bracket (まほろばステークス(L)); the grade follows it.
  const bare =
    card.raceName
      ?.replace(/[（(](?:L|OP|リステッド|J?G[1-3ⅠⅡⅢ]|Jpn[1-3ⅠⅡⅢ])[)）]\s*$/, "")
      .trim() || "";
  const grade = /^(?:J?G[1-3ⅠⅡⅢ]|Jpn[1-3ⅠⅡⅢ]|L)$/i.test(
    card.grade?.replace(/[()（）]/g, "").trim() ?? "",
  )
    ? card.grade!.replace(/[()（）]/g, "").trim()
    : "";
  const date = dateParts(card.raceDate);
  const romaji = venue ? ROMAJI[venue] : "";

  // The post: 2 m inside the inner rail on the line, facing the stand.
  const frame = frameAt(track, finish, -2.8);
  const post = new THREE.Group();
  post.position.copy(frame.position);
  post.quaternion.copy(frame.quaternion);

  // The cabinet: dark green, the mirror a narrow strip down its face, on a block base.
  const green = new THREE.MeshStandardMaterial({ color: "#1f4a3a", roughness: 0.5 });
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 1.15, 0.85),
    new THREE.MeshStandardMaterial({ color: "#b9c8b4", roughness: 0.85 }),
  );
  base.position.y = 0.575;
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.5, 3.3, 0.36), green);
  cabinet.position.y = 1.15 + 1.65;
  const mirror = new THREE.Mesh(
    new THREE.PlaneGeometry(0.2, 3.0),
    new THREE.MeshStandardMaterial({ color: "#e4ecf0", roughness: 0.03, metalness: 1 }),
  );
  mirror.position.set(0, 1.15 + 1.65, 0.185);
  post.add(base, cabinet, mirror);

  // The mast behind it: lamps in pairs turned on the line.
  const steel = new THREE.MeshStandardMaterial({
    color: "#a9adb0",
    roughness: 0.5,
    metalness: 0.5,
  });
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 9.6, 10), steel);
  mast.position.set(0.1, 4.8, -1.3);
  post.add(mast);
  const lamp = new THREE.MeshStandardMaterial({
    color: "#eef1f3",
    emissive: "#fff4dc",
    emissiveIntensity: card.night ? 2.4 : 0.04,
    roughness: 0.3,
  });
  for (const y of [7.6, 8.5, 9.4]) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 0.07), steel);
    arm.position.set(0.1, y, -1.3);
    post.add(arm);
    for (const side of [-1, 1]) {
      const head = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.15, 0.34, 14), steel);
      head.rotation.x = Math.PI / 2 - 0.35;
      head.position.set(0.1 + side * 0.36, y, -1.12);
      const lens = new THREE.Mesh(new THREE.CircleGeometry(0.17, 16), lamp);
      lens.rotation.x = -0.35;
      lens.position.set(0.1 + side * 0.36, y - 0.06, -0.95);
      post.add(head, lens);
    }
  }

  // The venue's own frame where we have its photograph; its circuit's common one otherwise.
  {
    const build =
      (venue && FRAMES[venue]) ||
      DEFAULT_FRAME[JRA_VENUES.some((name) => (card.venue ?? "").includes(name)) ? "JRA" : "NAR"];
    const parts = build({
      raceName: bare || venueName,
      date: date ? `${date.month}/${date.day}` : "",
      year: date?.year ?? "",
      romaji,
      surface: card.surface ?? "turf",
    });
    const frameGroup = new THREE.Group();
    // Just behind the cabinet, so the mirror stands clear in front of the board.
    frameGroup.position.z = -0.45;
    frameGroup.add(...parts);
    post.add(frameGroup);
  }
  group.add(post);

  // The band round the inner rail either side of the post.
  const railAt = -0.8;
  const wrapLength = 8;
  [
    {
      text: [date?.year, romaji].filter(Boolean).join(" ") || venueName,
      along: -(1.2 + wrapLength / 2),
    },
    { text: [bare, grade].filter(Boolean).join(" ") || venueName, along: 1.2 + wrapLength / 2 },
  ].forEach(({ text, along }, index) => {
    const at = frameAt(track, finish + along, railAt);
    const wrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.105, 0.105, wrapLength, 14, 1, true),
      new THREE.MeshStandardMaterial({
        map: (() => {
          const map = wrapFace(
            text,
            index === 0 ? "#1c2a4a" : "#20306a",
            index === 0 ? "#ffffff" : "#ffe27a",
          );
          // Round the rail once, the lettering on the stand's side.
          map.wrapS = THREE.RepeatWrapping;
          map.repeat.set(2, 1);
          map.center.set(0.5, 0.5);
          map.rotation = Math.PI / 2;
          return map;
        })(),
        roughness: 0.5,
      }),
    );
    wrap.position.copy(at.position).add(new THREE.Vector3(0, 1.05, 0));
    wrap.quaternion
      .copy(at.quaternion)
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.PI / 2));
    group.add(wrap);
    // The red cap at the end nearest the post.
    const capAt = frameAt(track, finish + Math.sign(along) * 1.05, railAt);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.115, 0.3, 14),
      new THREE.MeshStandardMaterial({ color: "#d8262c", roughness: 0.5 }),
    );
    cap.position.copy(capAt.position).add(new THREE.Vector3(0, 1.05, 0));
    cap.quaternion.copy(wrap.quaternion);
    group.add(cap);
  });

  // Planters of flowers at the foot of the rail, and the hedge behind, where the venue has them.
  if (venue && FLOWERS.includes(venue)) {
    const beds: THREE.Material[] = [0, 1, 2].map(
      (seed) => new THREE.MeshStandardMaterial({ map: flowerTexture(seed + 3), roughness: 0.9 }),
    );
    const bed = new THREE.BoxGeometry(2.2, 0.5, 0.9);
    for (let along = -13, i = 0; along <= 13; along += 2.6, i += 1) {
      if (Math.abs(along) < 1.6) continue;
      const at = frameAt(track, finish + along, -1.7);
      const mesh = new THREE.Mesh(bed, beds[Math.floor(i / 3) % beds.length]);
      mesh.position.copy(at.position).add(new THREE.Vector3(0, 0.25, 0));
      mesh.quaternion.copy(at.quaternion);
      group.add(mesh);
    }
  }
  if (venue && HEDGE.includes(venue)) {
    const leaf = new THREE.MeshStandardMaterial({ color: "#2f5429", roughness: 0.95 });
    for (const [from, to] of [
      [-40, -2.2],
      [2.2, 26],
    ]) {
      const front = new THREE.Mesh(new THREE.BoxGeometry(to - from, 1.3, 1), leaf);
      const mid = frameAt(track, finish + (from + to) / 2, -4.9);
      front.position.copy(mid.position).add(new THREE.Vector3(0, 0.65, 0));
      front.quaternion.copy(mid.quaternion);
      group.add(front);
    }
  }

  group.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = true;
      child.receiveShadow = true;
    }
  });
  mergeStaticMeshes(group);
  scene.add(group);
};
