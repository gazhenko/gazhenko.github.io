// Every world as one cloud of points. The space always has the same number of points; scrolling from
// one world to the next flies each point from its place in one formation to its place in the other.
//
// A formation stores where each point rests, its color and opacity, its size (in world units, before
// perspective) and its kind. The kind tells the shader how that point moves in its world: rain falls,
// pulses run down the circuit, seeds fly from the sower's hand. See shaders.ts.
//
// The camera sits at z = 14 looking at the origin, with a 40 degree field of view, so the screen spans
// about y = ±5 and x = ±9 at z = 0 on a wide window. Text sits on the left, so most worlds are
// composed to the right of center.

export interface Formation {
  /** x, y, z per point. */
  pos: Float32Array;
  /** r, g, b, a per point. */
  col: Float32Array;
  /** size, kind per point. */
  sk: Float32Array;
}

/** The shader's number for each world. Must match the branches in shaders.ts. */
export const worldIndex: Record<string, number> = {
  scatter: -1,
  home: 0,
  pad: 0,
  haze: 1,
  'ink-drift-tokyo': 2,
  'saltmoss-harbor': 3,
  'slop-shop': 4,
  'game-dev-library': 5,
  handheld: 6,
  sower: 7,
  betterdollar: 8,
  prosody: 9,
  experience: 10,
  education: 11,
};

/** How a world blends its points: 0 paints them like ink on paper, 1 adds them like light. */
export const additive: Record<string, number> = {
  scatter: 0.5,
  home: 0,
  pad: 0,
  haze: 0.8,
  'ink-drift-tokyo': 0,
  'saltmoss-harbor': 0.35,
  'slop-shop': 0.85,
  'game-dev-library': 0.9,
  handheld: 0.8,
  sower: 0,
  betterdollar: 0,
  prosody: 0.75,
  experience: 0.5,
  education: 0.3,
};

/** How quickly a world's points fade with distance. */
export const fog: Record<string, number> = {
  scatter: 0.0004,
  home: 0.0007,
  pad: 0.0007,
  haze: 0.0016,
  'ink-drift-tokyo': 0.0003,
  'saltmoss-harbor': 0.0007,
  'slop-shop': 0.0004,
  'game-dev-library': 0.0006,
  handheld: 0.0006,
  sower: 0.0008,
  betterdollar: 0,
  prosody: 0.0005,
  experience: 0.0005,
  education: 0.0004,
};

type RGB = readonly [number, number, number];
type Put = (x: number, y: number, z: number, c: RGB, a: number, size: number, kind: number) => void;
type Rand = () => number;
/** Places one point. Called once per point in its share of the formation. */
type Gen = (put: Put, r: Rand, i: number, count: number) => void;

const hex = (h: string): RGB => {
  const n = parseInt(h.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** A small seeded generator, so a world is the same cloud on every visit. */
const seeded = (seed: number): Rand => {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const range = (r: Rand, a: number, b: number) => a + (b - a) * r();
/** Roughly normal, mean 0, spread about 1. */
const gauss = (r: Rand) => (r() + r() + r() + r() - 2) * 1.2;
const pick = <T>(r: Rand, list: readonly T[]) => list[Math.floor(r() * list.length)];
const TAU = Math.PI * 2;

type Seg = readonly [number, number, number, number, number, number];

/** Picks segments in proportion to their length, so lines come out evenly dotted. */
function sampler(segs: Seg[]) {
  const lens = segs.map(([ax, ay, az, bx, by, bz]) => Math.hypot(bx - ax, by - ay, bz - az));
  const total = lens.reduce((a, b) => a + b, 0);
  const cum: number[] = [];
  let acc = 0;
  for (const l of lens) cum.push((acc += l / total));
  return (r: Rand): [number, number, number] => {
    const u = r();
    let lo = 0;
    let hi = cum.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (cum[mid] < u) lo = mid + 1;
      else hi = mid;
    }
    const [ax, ay, az, bx, by, bz] = segs[lo];
    const t = r();
    return [lerp(ax, bx, t), lerp(ay, by, t), lerp(az, bz, t)];
  };
}

/** The twelve edges of a box, turned by `rot` around the vertical axis through its center. */
function boxEdges(cx: number, cy: number, cz: number, w: number, h: number, d: number, rot = 0): Seg[] {
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const v = (x: number, y: number, z: number) => [cx + x * c - z * s, cy + y, cz + x * s + z * c] as const;
  const corners = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => v((x * w) / 2, (y * h) / 2, (z * d) / 2))));
  const edges: Seg[] = [];
  for (let a = 0; a < 8; a++)
    for (let b = a + 1; b < 8; b++) {
      const diff = a ^ b;
      if (diff === 1 || diff === 2 || diff === 4) edges.push([...corners[a], ...corners[b]] as unknown as Seg);
    }
  return edges;
}

/** Builds a formation of `n` points from parts, each taking a share of them. */
function compose(n: number, seed: number, parts: [share: number, gen: Gen][]): Formation {
  const pos = new Float32Array(n * 3);
  const col = new Float32Array(n * 4);
  const sk = new Float32Array(n * 2);
  const r = seeded(seed);
  let at = 0;
  const put: Put = (x, y, z, c, a, size, kind) => {
    pos[at * 3] = x;
    pos[at * 3 + 1] = y;
    pos[at * 3 + 2] = z;
    col[at * 4] = c[0];
    col[at * 4 + 1] = c[1];
    col[at * 4 + 2] = c[2];
    col[at * 4 + 3] = a;
    sk[at * 2] = size;
    sk[at * 2 + 1] = kind;
  };
  let used = 0;
  parts.forEach(([share, gen], p) => {
    const count = p === parts.length - 1 ? n - used : Math.min(n - used, Math.round(n * share));
    for (let i = 0; i < count; i++) {
      at = used + i;
      gen(put, r, i, count);
    }
    used += count;
  });
  return { pos, col, sk };
}

/* ---------- Home: the engineering pad, and the dining table drawn in ballpoint ---------- */

function home(n: number, dark: boolean, withTable = true): Formation {
  const ink = hex(dark ? '#e2e9da' : '#1c2620');
  const pen = hex(dark ? '#9cb1ff' : '#2443b3');
  const floor = -3.4;
  // The table, turning slowly on the page. Its center is at x 4.2, z -1.5 (shaders.ts turns it there).
  const rot = 0.5;
  const legs: Seg[] = [];
  for (const sx of [-1, 1])
    for (const sz of [-1, 1]) {
      const lx = sx * 2.05;
      const lz = sz * 0.95;
      legs.push(...boxEdges(4.2 + lx * Math.cos(rot) - lz * Math.sin(rot), floor + 1.25, -1.5 + lx * Math.sin(rot) + lz * Math.cos(rot), 0.2, 2.5, 0.2, rot));
    }
  const table = sampler([
    ...boxEdges(4.2, floor + 2.6, -1.5, 4.7, 0.2, 2.4, rot),
    ...boxEdges(4.2, floor + 2.33, -1.5, 4.0, 0.3, 1.8, rot),
    ...legs,
  ]);
  return compose(n, 11, [
    [
      withTable ? 0.74 : 1,
      (put, r) => {
        // Dots along the grid lines of the pad, every fifth line darker.
        const across = r() < 0.5;
        const line = Math.round(across ? range(r, -40, 8) : range(r, -16, 18));
        const along = across ? range(r, -16, 18) : range(r, -40, 8);
        const major = line % 5 === 0;
        const [x, z] = across ? [along, line] : [line, along];
        put(x, floor, z, ink, major ? (dark ? 0.32 : 0.5) : dark ? 0.14 : 0.22, major ? 0.055 : 0.042, 0);
      },
    ],
    [
      0.26,
      (put, r) => {
        const [x, y, z] = table(r);
        put(x, y, z, pen, 0.85, 0.05, 1);
      },
    ],
  ]);
}

/** The pad alone, for pages and sections where words run the full width and the table would sit on them. */
const pad = (n: number, dark: boolean) => home(n, dark, false);

/* ---------- Haze: a gaslit street in the fog, and the rain ---------- */

function haze(n: number): Formation {
  const amber = hex('#f3bb6b');
  const street = 2.4;
  const ground = -2.7;
  const lamps = [3, -6, -15, -24, -33].flatMap((z) => [-1, 1].map((side) => [street + side * 3.1, z] as const));
  const posts = sampler(
    lamps.flatMap(([x, z]): Seg[] => [
      [x, ground, z, x, 1.15, z],
      [x, 1.15, z, x + (street - x) * 0.12, 1.25, z],
    ]),
  );
  const hr = seeded(7);
  const houseSegs: Seg[] = [];
  const windows: [number, number, number, number][] = [];
  for (const side of [-1, 1])
    for (let z = 2; z > -40; z -= 6.5) {
      const w = 3.2;
      const d = 5.2;
      const h = 2.6 + hr() * 1.6;
      const x = street + side * (6.4 + hr() * 0.6);
      houseSegs.push(...boxEdges(x, ground + h / 2, z, w, h, d));
      const top = ground + h;
      const ridge = top + 1.3;
      for (const dz of [-d / 2, d / 2]) {
        houseSegs.push([x - w / 2, top, z + dz, x, ridge, z + dz], [x + w / 2, top, z + dz, x, ridge, z + dz]);
      }
      houseSegs.push([x, ridge, z - d / 2, x, ridge, z + d / 2]);
      const face = x - (side * w) / 2;
      for (const wz of [z - 1.3, z + 1.3]) if (hr() < 0.55) windows.push([face, ground + 0.9 + hr() * 0.4, wz, side]);
    }
  if (!windows.length) windows.push([street + 4.8, ground + 1, -4, 1]);
  const houses = sampler(houseSegs);
  return compose(n, 21, [
    [
      0.3,
      (put, r) => put(range(r, -12, 14), range(r, -8, 8), range(r, -26, 9), hex('#a9bccb'), 0.3, 0.13, 0),
    ],
    [
      0.015,
      (put, r) => put(range(r, -12, 16), range(r, -3.2, 1.5), range(r, -34, 2), hex('#6b7f8f'), 0.07, 2.2, 2),
    ],
    [
      0.09,
      (put, r) => {
        const [x, z] = pick(r, lamps);
        const core = r() < 0.6;
        const s = core ? 0.16 : 0.7;
        put(x + gauss(r) * s, 1.3 + gauss(r) * s, z + gauss(r) * s, amber, core ? 0.8 : 0.16, core ? 0.08 : 0.22, 1);
      },
    ],
    [
      0.06,
      (put, r) => {
        const [x, y, z] = posts(r);
        put(x, y, z, hex('#5a6773'), 0.55, 0.045, 3);
      },
    ],
    [
      0.07,
      (put, r) => {
        // Lamplight on the wet cobbles, smeared toward you.
        const [x, z] = pick(r, lamps);
        const run = r();
        put(lerp(x, street, 0.15) + gauss(r) * 0.12, ground + 0.02, z + run * 4, amber, 0.24 * (1 - run), 0.06, 1);
      },
    ],
    [
      0.155,
      (put, r) => put(range(r, street - 5.5, street + 5.5), ground, range(r, -40, 9), hex('#4b5866'), 0.35, 0.045, 3),
    ],
    [
      0.26,
      (put, r) => {
        const [x, y, z] = houses(r);
        put(x, y, z, hex('#55626f'), 0.5, 0.04, 3);
      },
    ],
    [
      0.11,
      (put, r) => {
        const [x, y, z, side] = pick(r, windows);
        put(x - side * 0.02, y + range(r, -0.3, 0.3), z + range(r, -0.25, 0.25), amber, 0.5, 0.05, 1);
      },
    ],
  ]);
}

/* ---------- INK DRIFT: TOKYO: speed lines, a drift line in magenta, screentone ---------- */

function ink(n: number): Formation {
  const black = hex('#000000');
  const magenta = hex('#d6006f');
  // Speed lines radiate from the vanishing point at (1.9, 0.5). shaders.ts streams dots outward along them.
  const lr = seeded(5);
  const lines = Array.from({ length: 84 }, (_, k) => (k / 84) * TAU + (lr() - 0.5) * 0.05);
  const road = (z: number) => 1.9 + 2.4 * Math.sin(z * 0.11 + 0.6);
  return compose(n, 31, [
    [
      0.52,
      (put, r) => {
        const a = pick(r, lines);
        const d = 1.7 + r() * 13;
        const x = 1.9 + Math.cos(a) * d;
        put(x, 0.5 + Math.sin(a) * d, -1, black, x < -2 ? 0.4 : 0.8, 0.04, 0);
      },
    ],
    [
      0.14,
      (put, r) => {
        // Two tire marks through the bend.
        const z = 9 - r() * 40;
        const side = r() < 0.5 ? -0.32 : 0.32;
        put(road(z) + side + gauss(r) * 0.02, -2.9, z, magenta, 0.85, 0.07, 1);
      },
    ],
    [
      0.14,
      (put, r) => {
        // The road's edges, dashed.
        const z = Math.floor(range(r, -31, 9) / 2.5) * 2.5 + r() * 1.25;
        const side = r() < 0.5 ? -2.6 : 2.6;
        put(road(z) + side, -2.9, z, black, 0.7, 0.05, 3);
      },
    ],
    [
      0.12,
      (put, _r, i, count) => {
        // Screentone in the lower right corner, dots growing toward the corner.
        const w = 8;
        const h = 4.8;
        const step = Math.sqrt((w * h) / count);
        const cols = Math.ceil(w / step);
        const row = Math.floor(i / cols);
        const x = 2.5 + (i % cols) * step + (row % 2) * step * 0.5;
        const y = -6 + row * step;
        const near = Math.max(0, 1 - Math.hypot(x - 10.5, y + 6) / 7.5);
        const size = 0.012 + 0.12 * near ** 1.4;
        put(x, y, 1.5, black, size < 0.02 ? 0 : 0.9, size, 2);
      },
    ],
    [
      0.08,
      (put, r) => put(range(r, -10, 12), range(r, -6, 6), range(r, -6, 4), magenta, 0.5, 0.035, 0),
    ],
  ]);
}

/* ---------- Saltmoss Harbor: a stop-motion sea, a striped lighthouse, a little red boat ---------- */

function saltmoss(n: number): Formation {
  const cream = hex('#fff5dc');
  const red = hex('#cf4129');
  const yellow = hex('#ffd66b');
  const L = [6, -10] as const;
  return compose(n, 41, [
    [
      0.58,
      (put, r, i, count) => {
        const w = 38;
        const d = 46;
        const step = Math.sqrt((w * d) / count);
        const cols = Math.ceil(w / step);
        const x = -18 + (i % cols) * step + gauss(r) * step * 0.15;
        const z = 8 - Math.floor(i / cols) * step + gauss(r) * step * 0.15;
        put(x, -2.3, z, hex('#66a9cf'), 0.45, 0.06, 0);
      },
    ],
    [0.09, (put, r) => put(range(r, -18, 20), -2.25, range(r, -38, 8), cream, 0.9, 0.07, 1)],
    [
      0.09,
      (put, r) => {
        const u = r();
        if (u < 0.25) {
          // The rock.
          put(L[0] + gauss(r) * 0.7, -2.1 + Math.abs(gauss(r)) * 0.25, L[1] + gauss(r) * 0.7, hex('#6e6a5e'), 0.6, 0.07, 3);
        } else if (u < 0.85) {
          // The tower, in red and cream bands.
          const y = range(r, -1.9, 2.4);
          const rad = 0.55 - (y + 1.9) * 0.05;
          const a = r() * TAU;
          const band = Math.floor((y + 1.9) / 0.72) % 2 === 0;
          put(L[0] + Math.cos(a) * rad, y, L[1] + Math.sin(a) * rad, band ? red : cream, 0.9, 0.06, 3);
        } else {
          put(L[0] + gauss(r) * 0.18, 2.65 + gauss(r) * 0.14, L[1] + gauss(r) * 0.18, yellow, 1, 0.08, 3);
        }
      },
    ],
    [
      0.1,
      (put, r) => {
        // The beam, swung around the lamp by shaders.ts.
        const u = r() ** 0.7 * 12;
        put(L[0] + u, 2.65 + gauss(r) * u * 0.05, L[1] + gauss(r) * u * 0.08, yellow, 0.35 * (1 - u / 12), 0.09 + u * 0.02, 2);
      },
    ],
    [
      0.08,
      (put, r) => {
        // The boat, bobbing.
        const u = r();
        if (u < 0.7) {
          const t = range(r, -1, 1);
          const a = range(r, 0, Math.PI);
          const half = 0.45 * Math.sqrt(1 - t * t);
          put(1.2 + t * 1.2, -2.05 - Math.sin(a) * 0.4 * Math.sqrt(1 - t * t), -3 + Math.cos(a) * half, red, 0.9, 0.06, 4);
        } else {
          put(1 + range(r, -0.35, 0.35), -1.75 + range(r, 0, 0.6), -3 + range(r, -0.3, 0.3), cream, 0.9, 0.06, 4);
        }
      },
    ],
    [
      0.06,
      (put, r) => {
        // Clay clouds drifting across.
        const c = Math.floor(r() * 6);
        put(-15 + c * 6 + gauss(r) * 0.9, 4 + (c % 3) * 0.5 + gauss(r) * 0.35, -18 + gauss(r) * 0.5, hex('#f4f1e6'), 0.5, 0.25, 5);
      },
    ],
  ]);
}

/* ---------- Slop Shop: a pixel office tower at night, burning tokens into the sky ---------- */

function slop(n: number): Formation {
  const gold = hex('#ffc93c');
  const C = [3.6, -0.7, -3] as const;
  const W = 4.4;
  const H = 6.4;
  const D = 2.8;
  const rot = -0.45;
  const c = Math.cos(rot);
  const s = Math.sin(rot);
  const place = (x: number, y: number, z: number) => [C[0] + x * c - z * s, C[1] + y, C[2] + x * s + z * c] as const;
  const snap = (v: number) => Math.round(v / 0.1) * 0.1;
  // A point on one of the four walls or the roof, in the tower's own frame, with the face it's on.
  const faces = [
    { area: W * H, at: (u: number, v: number) => [(u - 0.5) * W, (v - 0.5) * H, D / 2] as const, wide: W },
    { area: W * H, at: (u: number, v: number) => [(u - 0.5) * W, (v - 0.5) * H, -D / 2] as const, wide: W },
    { area: D * H, at: (u: number, v: number) => [W / 2, (v - 0.5) * H, (u - 0.5) * D] as const, wide: D },
    { area: D * H, at: (u: number, v: number) => [-W / 2, (v - 0.5) * H, (u - 0.5) * D] as const, wide: D },
  ];
  const wall = (r: Rand) => {
    const f = r() < 0.62 ? faces[r() < 0.5 ? 0 : 1] : faces[r() < 0.5 ? 2 : 3];
    return { f, u: r(), v: r() };
  };
  const inWindow = (wide: number, u: number, v: number) => {
    const cx = (u * wide) % 0.55;
    const cy = (v * H) % 0.62;
    return v * H > 0.5 && v < 0.96 && cx > 0.12 && cx < 0.43 && cy > 0.14 && cy < 0.48;
  };
  const lit = (wide: number, u: number, v: number) => {
    const k = Math.floor((u * wide) / 0.55) * 31 + Math.floor((v * H) / 0.62) * 7 + wide * 13;
    return Math.abs(Math.sin(k * 12.9898) * 43758.5453) % 1 > 0.32;
  };
  return compose(n, 51, [
    [
      0.3,
      (put, r) => {
        let p = wall(r);
        for (let k = 0; k < 6 && inWindow(p.f.wide, p.u, p.v); k++) p = wall(r);
        const [x, y, z] = p.f.at(p.u, p.v);
        const [px, py, pz] = place(snap(x), snap(y), z);
        put(px, py, pz, hex('#3a4a9a'), 0.7, 0.075, 3);
      },
    ],
    [
      0.22,
      (put, r) => {
        let p = wall(r);
        for (let k = 0; k < 12 && !inWindow(p.f.wide, p.u, p.v); k++) p = wall(r);
        const [x, y, z] = p.f.at(p.u, p.v);
        const [px, py, pz] = place(snap(x), snap(y), z);
        const on = lit(p.f.wide, p.u, p.v);
        put(px, py, pz, on ? gold : hex('#26306b'), on ? 0.95 : 0.8, 0.075, 1);
      },
    ],
    [
      0.3,
      (put, r) => {
        // Tokens rising off the roof (y 2.5); shaders.ts carries them up and wraps them round.
        const [x, , z] = place(gauss(r) * 0.8, 0, gauss(r) * 0.5);
        put(x, 2.5 + r() * 9, z, gold, 0.95, 0.085, 0);
      },
    ],
    [0.06, (put, r) => put(snap(range(r, -8, 14)), -3.95, snap(range(r, -7, 1)), hex('#5be38c'), 0.55, 0.07, 3)],
    [0.12, (put, r) => put(range(r, -16, 18), range(r, -1, 9), range(r, -34, -12), hex('#e9edff'), 0.5, 0.06, 2)],
  ]);
}

/* ---------- Game Dev Library: the circuit board, its main bus, and the tower at the end of it ---------- */

function library(n: number): Formation {
  const orange = hex('#ff7a2e');
  const copper = hex('#e8a13a');
  const board = -2.7;
  const bus = 2.6;
  const busLines = Array.from({ length: 8 }, (_, j) => bus + (j - 3.5) * 0.42);
  const tr = seeded(9);
  const traceSegs: Seg[] = [];
  const vias: [number, number][] = [];
  for (let k = 0; k < 70; k++) {
    const side = tr() < 0.5 ? -1 : 1;
    let x = bus + side * 1.7;
    let z = -40 + tr() * 46;
    const out = 1 + tr() * 5;
    traceSegs.push([x, board, z, x + side * out, board, z]);
    x += side * out;
    const turn = (tr() < 0.5 ? -1 : 1) * (0.5 + tr() * 3.5);
    const diag = tr() < 0.4;
    traceSegs.push([x, board, z, x + (diag ? side * Math.abs(turn) : 0), board, z + turn]);
    x += diag ? side * Math.abs(turn) : 0;
    z += turn;
    const more = tr() * 3;
    traceSegs.push([x, board, z, x + side * more, board, z]);
    vias.push([x + side * more, z]);
  }
  const traces = sampler(traceSegs);
  const city: Seg[] = [...boxEdges(bus, board + 5.5, -44, 2.2, 11, 2.2)];
  for (let k = 0; k < 14; k++) {
    const side = k % 2 ? -1 : 1;
    const h = 1.5 + tr() * 4.5;
    city.push(...boxEdges(bus + side * (2.5 + tr() * 8), board + h / 2, -38 - tr() * 10, 1.2 + tr() * 1.5, h, 1.5));
  }
  const skyline = sampler(city);
  return compose(n, 61, [
    [0.16, (put, r) => put(pick(r, busLines), board, range(r, -46, 9), orange, 0.55, 0.05, 3)],
    [0.12, (put, r) => put(pick(r, busLines), board + 0.02, range(r, -46, 9), hex('#ffc27a'), 1, 0.12, 0)],
    [
      0.26,
      (put, r) => {
        const [x, y, z] = traces(r);
        put(x, y, z, copper, 0.35, 0.04, 3);
      },
    ],
    [
      0.04,
      (put, r) => {
        const [x, z] = pick(r, vias);
        const a = r() * TAU;
        put(x + Math.cos(a) * 0.12, board, z + Math.sin(a) * 0.12, copper, 0.7, 0.04, 1);
      },
    ],
    [
      0.14,
      (put, r) => put(Math.round(range(r, -16, 20) / 0.6) * 0.6, board, Math.round(range(r, -46, 9) / 0.6) * 0.6, hex('#2f6a5f'), 0.5, 0.04, 3),
    ],
    [
      0.22,
      (put, r) => {
        if (r() < 0.06) {
          put(bus + gauss(r) * 0.15, board + 11.2 + gauss(r) * 0.15, -44, hex('#ffffff'), 1, 0.16, 1);
          return;
        }
        const [x, y, z] = skyline(r);
        put(x, y, z, hex('#9ff0da'), 0.5, 0.07, 3);
      },
    ],
    [0.06, (put, r) => put(range(r, -14, 18), range(r, -2, 7), range(r, -30, 4), hex('#7fe3c8'), 0.25, 0.05, 2)],
  ]);
}

/* ---------- Handheld: a Retroid Pocket drawing a frame tile by tile, and the frame-time line ---------- */

// The device is built flat in its own frame, screen facing +z, and shaders.ts tilts and places it.
// Its screen is 4.4 by 2.5 units, centered on the device.
function handheld(n: number): Formation {
  const body = hex('#c8c6d0');
  const purple = hex('#7b68d6');
  const lavender = hex('#b9adff');
  const outline = (r: Rand) => {
    // A rounded rectangle 7.8 by 3.7, corner radius 1.1.
    const hw = 3.9;
    const hh = 1.85;
    const rad = 1.1;
    const straightW = (hw - rad) * 2;
    const straightH = (hh - rad) * 2;
    const arc = (Math.PI / 2) * rad;
    const total = 2 * straightW + 2 * straightH + 4 * arc;
    let u = r() * total;
    for (const [len, at] of [
      [straightW, (t: number) => [-hw + rad + t, hh]],
      [arc, (t: number) => [hw - rad + Math.sin(t / rad) * rad, hh - rad + Math.cos(t / rad) * rad]],
      [straightH, (t: number) => [hw, hh - rad - t]],
      [arc, (t: number) => [hw - rad + Math.cos(t / rad) * rad, -hh + rad - Math.sin(t / rad) * rad]],
      [straightW, (t: number) => [hw - rad - t, -hh]],
      [arc, (t: number) => [-hw + rad - Math.sin(t / rad) * rad, -hh + rad - Math.cos(t / rad) * rad]],
      [straightH, (t: number) => [-hw, -hh + rad + t]],
      [arc, (t: number) => [-hw + rad - Math.cos(t / rad) * rad, hh - rad + Math.sin(t / rad) * rad]],
    ] as const) {
      if (u <= len) return at(u) as [number, number];
      u -= len;
    }
    return [-hw, 0] as [number, number];
  };
  const ring = (r: Rand, cx: number, cy: number, rad: number): [number, number] => {
    const a = r() * TAU;
    return [cx + Math.cos(a) * rad, cy + Math.sin(a) * rad];
  };
  return compose(n, 71, [
    [
      0.16,
      (put, r) => {
        // The shell: front and back outlines, the screen's bezel.
        const u = r();
        if (u < 0.72) {
          const [x, y] = outline(r);
          put(x, y, u < 0.45 ? 0.25 : -0.25, body, 0.6, 0.045, 3);
        } else {
          const t = r() * 2 * (4.6 + 2.7);
          const [x, y] = t < 4.6 ? [-2.3 + t, 1.35] : t < 7.3 ? [2.3, 1.35 - (t - 4.6)] : t < 11.9 ? [2.3 - (t - 7.3), -1.35] : [-2.3, -1.35 + (t - 11.9)];
          put(x, y, 0.26, body, 0.4, 0.035, 3);
        }
      },
    ],
    [
      0.08,
      (put, r) => {
        // Controls: a d-pad and stick on the left, four face buttons and a stick on the right.
        const u = r();
        if (u < 0.3) {
          const arm = r() < 0.5;
          const t = range(r, -0.42, 0.42);
          const w = range(r, -0.13, 0.13);
          put(-3.05 + (arm ? t : w), 0.35 + (arm ? w : t), 0.3, body, 0.85, 0.045, 3);
        } else if (u < 0.5) {
          const [x, y] = ring(r, -3.05, -0.85, 0.42 * Math.sqrt(r()));
          put(x, y, 0.3, purple, 0.7, 0.045, 3);
        } else if (u < 0.8) {
          const [bx, by] = pick(r, [
            [3.05, 0.72],
            [3.05, -0.02],
            [2.68, 0.35],
            [3.42, 0.35],
          ] as const);
          const [x, y] = ring(r, bx, by, 0.17 * Math.sqrt(r()));
          put(x, y, 0.3, r() < 0.5 ? purple : lavender, 0.95, 0.05, 3);
        } else {
          const [x, y] = ring(r, 3.05, -0.85, 0.42 * Math.sqrt(r()));
          put(x, y, 0.3, purple, 0.7, 0.045, 3);
        }
      },
    ],
    [
      0.38,
      (put, _r, i, count) => {
        // The screen, a grid of points; shaders.ts lights it tile by tile in raster order.
        const cols = Math.round(Math.sqrt((count * 4.4) / 2.5));
        const rows = Math.ceil(count / cols);
        const x = -2.2 + ((i % cols) + 0.5) * (4.4 / cols);
        const y = 1.25 - (Math.floor(i / cols) + 0.5) * (2.5 / rows);
        put(x, y, 0.27, hex('#3a3550'), 0.55, 0.05, 1);
      },
    ],
    [
      0.16,
      (put, r) => {
        // The frame-time trace above the device, held near the 16.7 ms line. It starts right of where
        // long titles end.
        put(range(r, 1, 10), 3.9, -2, lavender, 0.9, 0.05, 2);
      },
    ],
    [
      0.06,
      (put, r) => {
        // The 16.7 ms line, dashed.
        const x = Math.floor(range(r, 1, 10) / 0.3) * 0.3 + r() * 0.16;
        put(x, 3.9, -2, hex('#8fd8ff'), 0.45, 0.035, 5);
      },
    ],
    [
      0.1,
      (put, r) => {
        // The Mali-G77 MC9: nine shader cores on the die, each pulsing with its own work.
        const core = Math.floor(r() * 9);
        const cx = 8.2 + (core % 3) * 0.75;
        const cy = -3.3 + Math.floor(core / 3) * 0.75;
        const edge = r() < 0.5;
        const t = range(r, -0.3, 0.3);
        const [x, y] = edge ? (r() < 0.5 ? [cx + t, cy + (r() < 0.5 ? -0.3 : 0.3)] : [cx + (r() < 0.5 ? -0.3 : 0.3), cy + t]) : [cx + range(r, -0.24, 0.24), cy + range(r, -0.24, 0.24)];
        put(x, y, -1.5, edge ? lavender : purple, edge ? 0.6 : 0.3, 0.04, 4);
      },
    ],
    [0.06, (put, r) => put(range(r, -14, 18), range(r, -6, 7), range(r, -30, -4), hex('#8a84a8'), 0.22, 0.045, 5)],
  ]);
}

/* ---------- Sower: a field in two riso inks, the sun in halftone, seeds in flight ---------- */

function sower(n: number): Formation {
  const violet = hex('#5a2ef5');
  const coral = hex('#ff5a47');
  const ground = (x: number, z: number) => -2.6 + 0.55 * Math.sin(x * 0.22 + 0.8) + 0.35 * Math.cos(z * 0.18);
  const furrow = (r: Rand, x0: number, x1: number, z0: number, z1: number) => {
    const row = Math.round(range(r, z0, z1) / 0.95) * 0.95;
    const x = range(r, x0, x1);
    const z = row + 0.35 * Math.sin(x * 0.32 + row * 0.5);
    return [x, ground(x, z), z] as const;
  };
  // The sun in halftone: grid cells inside a circle, the dots shrinking toward its edge.
  const R = 3.4;
  let cells: [number, number][] | null = null;
  let step = 0;
  return compose(n, 81, [
    [
      0.52,
      (put, r) => {
        const [x, y, z] = furrow(r, -14, 18, -34, 7);
        put(x, y, z, violet, 0.6, 0.055, 3);
      },
    ],
    [
      0.17,
      (put, r) => {
        // The coral pass, a little off register.
        const [x, y, z] = furrow(r, -14, 18, -34, 7);
        put(x + 0.08, y - 0.06, z, coral, 0.5, 0.055, 3);
      },
    ],
    [
      0.03,
      (put, _r, i, count) => {
        if (!cells) {
          step = R * Math.sqrt(Math.PI / count);
          cells = [];
          for (let y = -R + step / 2; y < R; y += step)
            for (let x = -R + step / 2; x < R; x += step) if (Math.hypot(x, y) <= R) cells.push([x, y]);
        }
        const [x, y] = cells[i % cells.length];
        const d = Math.min(1, Math.hypot(x, y) / R);
        // Rising behind the top edge of the screenshot on a wide window.
        put(8.6 + x, 4.4 + y, -14, coral, i < cells.length ? 0.85 : 0, step * (0.2 + 1.05 * (1 - d) ** 0.8), 2);
      },
    ],
    [
      0.13,
      (put, r) => {
        // Where each seed lands. shaders.ts flies it there from the sower's hand, over and over.
        const [x, y, z] = furrow(r, -3, 12, -14, 6);
        put(x, y + 0.05, z, hex('#1b1a19'), 0.8, 0.055, 0);
      },
    ],
    [
      0.1,
      (put, r) => {
        const [x, y, z] = furrow(r, -6, 14, -12, 6);
        put(x, y + r() * 0.3, z, hex('#00a95c'), 0.8, 0.05, 1);
      },
    ],
  ]);
}

/* ---------- BetterDollar: a guilloché rosette, the border of a note, and the seal ---------- */

function betterdollar(n: number): Formation {
  const green = hex('#1f4d3a');
  const seal = hex('#b3362c');
  const O = [3.4, 0.3] as const;
  const rings = [0, 1, 2, 3, 4, 5].map((j) => ({ base: 3.5 - j * 0.52, amp: 0.22 - j * 0.02, lobes: [36, 30, 24, 18, 14, 10][j] }));
  const ringWeight = rings.map((g) => g.base);
  const totalWeight = ringWeight.reduce((a, b) => a + b, 0);
  const tri = (v: number) => 1 - Math.abs(((v % 1) + 1) % 1 - 0.5) * 2;
  return compose(n, 91, [
    [
      0.56,
      (put, r) => {
        let u = r() * totalWeight;
        let j = 0;
        while (j < rings.length - 1 && u > ringWeight[j]) u -= ringWeight[j++];
        const g = rings[j];
        const th = r() * TAU;
        const copy = Math.floor(r() * 5);
        const rho = g.base + g.amp * Math.sin(g.lobes * th + (copy * TAU) / 5) * (0.75 + 0.25 * Math.cos(3 * th));
        put(O[0] + Math.cos(th) * rho, O[1] + Math.sin(th) * rho, 0, green, 0.5, 0.032, j % 2);
      },
    ],
    [
      0.28,
      (put, r) => {
        // The note's border: a straight rule and a two-strand rope just inside it.
        const hx = 8.6;
        const hy = 4.7;
        const per = 4 * (hx + hy);
        const s = r() * per;
        let x: number;
        let y: number;
        let nx: number;
        let ny: number;
        if (s < 2 * hx) [x, y, nx, ny] = [-hx + s, hy, 0, -1];
        else if (s < 2 * hx + 2 * hy) [x, y, nx, ny] = [hx, hy - (s - 2 * hx), -1, 0];
        else if (s < 4 * hx + 2 * hy) [x, y, nx, ny] = [hx - (s - 2 * hx - 2 * hy), -hy, 0, 1];
        else [x, y, nx, ny] = [-hx, -hy + (s - 4 * hx - 2 * hy), 1, 0];
        const strand = r();
        const inset = strand < 0.3 ? 0 : 0.35 + (strand < 0.65 ? 1 : -1) * 0.14 * Math.sin(s * 9);
        put(0.4 + x + nx * inset, y + ny * inset, -1, green, 0.45, 0.032, 2);
      },
    ],
    [
      0.1,
      (put, r) => {
        const th = r() * TAU;
        const u = r();
        const rho = u < 0.5 ? 0.95 + 0.11 * tri((th * 36) / TAU) : u < 0.8 ? 0.72 : 0.35 * Math.sqrt(r());
        // The seal overlaps the rosette's edge, as on a note, and stays clear of the text column.
        put(1.3 + Math.cos(th) * rho, -2.6 + Math.sin(th) * rho, 0.5, seal, 0.75, 0.04, 3);
      },
    ],
    [
      0.06,
      (put, r) => {
        const th = r() * TAU;
        put(O[0] + Math.cos(th) * 3.95, O[1] + Math.sin(th) * 3.95, 0, green, 0.35, 0.025, 1);
      },
    ],
  ]);
}

/* ---------- Prosody: an open book read aloud, the margin bar, and the voice ---------- */

function prosody(n: number): Formation {
  const paper = hex('#eceae4');
  const pink = hex('#ff5a8f');
  const spine = 3.9;
  const curl = (x: number) => 0.45 * Math.sin((Math.PI * Math.min(Math.abs(x - spine), 3.6)) / 3.6);
  // Words on each line of both pages, as [x0, x1, y].
  const wr = seeded(3);
  const words: [number, number, number][] = [];
  for (const [left, right] of [
    [0.1, 3.6],
    [4.2, 7.7],
  ]) {
    let indent = true;
    for (let line = 0; line < 23; line++) {
      const y = 3.0 - line * 0.27;
      const end = wr() < 0.18 ? left + (right - left) * (0.3 + wr() * 0.5) : right;
      let x = left + (indent ? 0.3 : 0);
      while (x < end - 0.15) {
        const w = Math.min(0.15 + wr() * 0.5, end - x);
        words.push([x, x + w, y]);
        x += w + 0.1;
      }
      indent = end < right;
    }
  }
  const lens = words.map(([a, b]) => b - a);
  const total = lens.reduce((a, b) => a + b, 0);
  const word = (r: Rand) => {
    let u = r() * total;
    let k = 0;
    while (k < words.length - 1 && u > lens[k]) u -= lens[k++];
    return words[k];
  };
  return compose(n, 101, [
    [
      0.52,
      (put, r) => {
        const [a, b, y] = word(r);
        const x = range(r, a, b);
        put(x, y + gauss(r) * 0.012, curl(x), paper, 0.42, 0.036, 0);
      },
    ],
    // The margin bar beside the paragraph being read. Few points, faint each: Prosody adds its light.
    [0.008, (put, r) => put(range(r, -0.21, -0.15), range(r, -0.42, 0.42), 0.05, pink, 0.3, 0.06, 1)],
    [
      0.08,
      (put, r) => {
        const u = r();
        if (u < 0.2) {
          put(spine, range(r, -3.3, 3.3), 0, hex('#3a4152'), 0.6, 0.035, 3);
          return;
        }
        const x = r() < 0.5 ? range(r, -0.1, 3.8) : range(r, 4, 7.9);
        const y = r() < 0.5 ? 3.3 : -3.3;
        put(x, y, curl(x), hex('#3a4152'), 0.6, 0.035, 3);
      },
    ],
    [0.26, (put, r) => put(range(r, -10, 13), -4.3, 1.2, pink, 0.4, 0.04, 2)],
    [0.1, (put, r) => put(range(r, -14, 18), range(r, -6, 7), range(r, -30, 3), hex('#9095a3'), 0.2, 0.04, 4)],
  ]);
}

/* ---------- Experience: a cluster drawn as a blueprint, in the middle of a rolling deploy ---------- */

// The cluster lies on a plane tilted back from the screen: nodes are hexagons, each with a few pods.
// shaders.ts rolls a new version across the pods from left to right, over and over, while requests
// fly down to the nodes from the load balancer above. Keep its tilt and the balancer in step with it.
function experience(n: number): Formation {
  const line = hex('#e4efff');
  const faint = hex('#9cc0ec');
  const C = [3.9, -0.9, -2.5] as const;
  const tilt = 0.95;
  const st = Math.sin(tilt);
  const ct = Math.cos(tilt);
  // A point on the plane at (u, v), lifted h off it toward you.
  const plane = (u: number, v: number, h = 0) => [C[0] + u, C[1] + v * st + h * ct, C[2] - v * ct + h * st] as const;

  const R = 0.82;
  const across = Math.sqrt(3) * R;
  const cr = seeded(13);
  const cells: [number, number][] = [];
  for (let j = 0; j < 5; j++)
    for (let i = 0; i < 4; i++) {
      // Two corners are missing, so the cluster isn't a perfect slab.
      if ((j === 0 && i === 3) || (j === 4 && i === 0)) continue;
      cells.push([(i + (j % 2) * 0.5 - 1.75) * across, (j - 2) * 1.5 * R]);
    }
  const left = Math.min(...cells.map(([u]) => u));
  const right = Math.max(...cells.map(([u]) => u));

  // Pods sit in a three by two grid of slots inside each node. Their order in the rollout runs left to
  // right by node, a little shuffled within it; it rides in the kind, from 1 to 1.4.
  const pods: [number, number, number][] = [];
  for (const [cu, cv] of cells) {
    const slots = [0, 1, 2, 3, 4, 5];
    for (let k = slots.length - 1; k > 0; k--) {
      const m = Math.floor(cr() * (k + 1));
      [slots[k], slots[m]] = [slots[m], slots[k]];
    }
    const order = ((cu - left) / (right - left)) * 0.85;
    for (const slot of slots.slice(0, 2 + Math.floor(cr() * 5))) {
      pods.push([cu + ((slot % 3) - 1) * 0.36, cv + (Math.floor(slot / 3) - 0.5) * 0.4, order + cr() * 0.15]);
    }
  }

  const corner = (k: number) => Math.PI / 6 + (k * Math.PI) / 3;
  const LB = [4.1, 4, -5.5] as const;
  const fan = sampler(
    cells.map(([u, v]): Seg => {
      const [x, y, z] = plane(u, v);
      return [LB[0], LB[1] - 0.25, LB[2], x, y, z];
    }),
  );
  const balancer = sampler(boxEdges(LB[0], LB[1], LB[2], 1.6, 0.45, 0.45));
  // A dimension line under the cluster, with ticks at its ends and extension lines up to the nodes.
  const bottom = -3 * R - R;
  const dv = bottom - 0.7;
  const [lu, ru] = [left - across / 2, right + across / 2];
  const dims = sampler([
    [lu, dv, 0, ru, dv, 0],
    [lu, dv - 0.25, 0, lu, dv + 0.25, 0],
    [ru, dv - 0.25, 0, ru, dv + 0.25, 0],
    [lu, dv + 0.3, 0, lu, bottom - 0.12, 0],
    [ru, dv + 0.3, 0, ru, bottom - 0.12, 0],
  ]);

  return compose(n, 111, [
    [
      0.2,
      (put, r) => {
        // The blueprint's own grid, far behind, every fifth line heavier.
        const vertical = r() < 0.5;
        const k = Math.round(vertical ? range(r, -17, 20) : range(r, -9, 9));
        const along = vertical ? range(r, -11, 11) : range(r, -21, 25);
        const major = k % 5 === 0;
        const [x, y] = vertical ? [k * 1.2, along] : [along, k * 1.2];
        put(x, y, -12, faint, major ? 0.3 : 0.14, 0.06, 3);
      },
    ],
    [
      0.25,
      (put, r) => {
        const [cu, cv] = pick(r, cells);
        const k = Math.floor(r() * 6);
        const t = r();
        const rr = R * 0.92;
        const [x, y, z] = plane(cu + rr * lerp(Math.cos(corner(k)), Math.cos(corner(k + 1)), t), cv + rr * lerp(Math.sin(corner(k)), Math.sin(corner(k + 1)), t));
        put(x, y, z, line, 0.7, 0.04, 0);
      },
    ],
    [
      0.2,
      (put, r) => {
        const [u, v, order] = pick(r, pods);
        const [x, y, z] = plane(u + range(r, -0.13, 0.13), v + range(r, -0.13, 0.13), 0.04);
        put(x, y, z, faint, 0.85, 0.05, 1 + order * 0.4);
      },
    ],
    [
      0.06,
      (put, r) => {
        const [x, y, z] = fan(r);
        put(x, y, z, faint, 0.22, 0.035, 3);
      },
    ],
    [
      0.07,
      (put, r) => {
        // Where each request lands. shaders.ts flies it there from the balancer.
        const [cu, cv] = pick(r, cells);
        const [x, y, z] = plane(cu + gauss(r) * 0.12, cv + gauss(r) * 0.12, 0.1);
        put(x, y, z, line, 0.9, 0.06, 2);
      },
    ],
    [
      0.03,
      (put, r) => {
        const [x, y, z] = balancer(r);
        put(x, y, z, line, 0.85, 0.045, 4);
      },
    ],
    [
      0.04,
      (put, r) => {
        const [u, v] = dims(r);
        const [x, y, z] = plane(u, v);
        put(x, y, z, faint, 0.6, 0.035, 3);
      },
    ],
    [0.15, (put, r) => put(range(r, -12, 16), range(r, -7, 7), range(r, -20, 2), faint, 0.25, 0.04, 5)],
  ]);
}

/* ---------- Education: a binary tree on a chalkboard, walked depth first, and a Big-O sketch ---------- */

function education(n: number): Formation {
  const chalk = hex('#f1efe6');
  const gold = hex('#eaaa00');
  const Z = -1.5;
  // A complete binary tree, four levels deep. Node k's children are 2k + 1 and 2k + 2.
  const nodes: [number, number][] = [];
  for (let d = 0; d < 4; d++) {
    const count = 2 ** d;
    const spread = 1.0 * 2 ** (3 - d);
    for (let j = 0; j < count; j++) nodes.push([4.2 + (j - (count - 1) / 2) * spread, 3.1 - d * 1.45]);
  }
  // Each node's turn in a preorder walk, which rides in its kind, from 1 to 1.4 (see shaders.ts).
  const turn = nodes.map(() => 0);
  let seen = 0;
  const walk = (k: number) => {
    if (k >= nodes.length) return;
    turn[k] = seen++;
    walk(2 * k + 1);
    walk(2 * k + 2);
  };
  walk(0);
  const NR = 0.34;
  const edges = sampler(
    // Child i + 1's parent is node i >> 1.
    nodes.slice(1).map(([x, y], i): Seg => {
      const [px, py] = nodes[i >> 1];
      const d = Math.hypot(x - px, y - py);
      const [ux, uy] = [(x - px) / d, (y - py) / d];
      return [px + ux * NR, py + uy * NR, Z, x - ux * NR, y - uy * NR, Z];
    }),
  );
  // Chalk skips: now and then a stroke barely touches the board.
  const press = (r: Rand) => (r() < 0.14 ? 0.15 : range(r, 0.55, 0.85));

  // The sketch: two axes, and n, n log n and n squared. n log n is in gold, drawn over and over.
  // Kept in step with the drawing in shaders.ts.
  const O = [4.9, -4.4] as const;
  const W = 2.8;
  const H = 1.8;
  const curves = [(x: number) => 0.55 * x, (x: number) => (0.8 * x * Math.log2(1 + 7 * x)) / 3, (x: number) => x * x];
  const axes = sampler([
    [O[0], O[1], Z, O[0] + W + 0.2, O[1], Z],
    [O[0], O[1], Z, O[0], O[1] + H + 0.3, Z],
    [O[0] + W + 0.2, O[1], Z, O[0] + W, O[1] + 0.12, Z],
    [O[0] + W + 0.2, O[1], Z, O[0] + W, O[1] - 0.12, Z],
    [O[0], O[1] + H + 0.3, Z, O[0] - 0.12, O[1] + H + 0.1, Z],
    [O[0], O[1] + H + 0.3, Z, O[0] + 0.12, O[1] + H + 0.1, Z],
  ]);

  const sr = seeded(17);
  const smears = Array.from({ length: 8 }, () => [range(sr, -11, 15), range(sr, -5.5, 5.5), range(sr, 2, 4.5)] as const);

  return compose(n, 121, [
    [
      0.12,
      (put, r) => {
        // Old work, wiped off in long sweeps of the eraser. Faint, since the words sit over some of it.
        const [cx, cy, w] = pick(r, smears);
        const x = range(r, -w, w);
        put(cx + x, cy + 0.3 * Math.sin(x * 0.8) + gauss(r) * 0.3, -4, chalk, 0.014, 0.4, 5);
      },
    ],
    [
      0.2,
      (put, r) => {
        const [x, y, z] = edges(r);
        put(x + gauss(r) * 0.012, y + gauss(r) * 0.012, z, chalk, press(r), 0.04, 0);
      },
    ],
    [
      0.27,
      (put, r) => {
        const k = Math.floor(r() * nodes.length);
        const [cx, cy] = nodes[k];
        const a = r() * TAU;
        const rad = NR + gauss(r) * 0.012;
        put(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad, Z, chalk, press(r), 0.045, 1 + ((turn[k] + 0.5) / nodes.length) * 0.4);
      },
    ],
    [
      0.2,
      (put, r) => {
        if (r() < 0.3) {
          const [x, y, z] = axes(r);
          put(x + gauss(r) * 0.01, y + gauss(r) * 0.01, z, chalk, press(r), 0.04, 3);
          return;
        }
        const c = Math.floor(r() * 3);
        const t = r();
        const x = O[0] + t * W;
        const y = O[1] + Math.min(H, curves[c](t) * H);
        put(x, y + gauss(r) * 0.012, Z, c === 1 ? gold : chalk, c === 1 ? 0.9 : press(r) * 0.8, 0.04, c === 1 ? 2 : 3);
      },
    ],
    [0.21, (put, r) => put(range(r, -12, 16), range(r, -6, 6), range(r, -3, 1), chalk, 0.3, 0.03, 4)],
  ]);
}

/* ---------- Before anything: points scattered through the dark, waiting to become a world ---------- */

function scatter(n: number): Formation {
  return compose(n, 1, [
    [
      1,
      (put, r) => {
        const a = r() * TAU;
        const b = Math.acos(range(r, -1, 1));
        const d = 10 + r() * 16;
        put(Math.sin(b) * Math.cos(a) * d, Math.sin(b) * Math.sin(a) * d, Math.cos(b) * d - 8, [0.5, 0.5, 0.5], 0, 0.04, 0);
      },
    ],
  ]);
}

const builders: Record<string, (n: number, dark: boolean) => Formation> = {
  scatter,
  home,
  pad,
  haze,
  'ink-drift-tokyo': ink,
  'saltmoss-harbor': saltmoss,
  'slop-shop': slop,
  'game-dev-library': library,
  handheld,
  sower,
  betterdollar,
  prosody,
  experience,
  education,
};

const cache = new Map<string, Formation>();

/** The formation for a world, built once per visit. Home and the pad have dark-mode versions. */
export function formation(world: string, n: number, dark: boolean): Formation {
  const key = `${world}:${n}:${(world === 'home' || world === 'pad') && dark ? 'dark' : 'light'}`;
  let f = cache.get(key);
  if (!f) {
    f = (builders[world] ?? home)(n, dark);
    cache.set(key, f);
  }
  return f;
}

export const forget = () => cache.clear();
