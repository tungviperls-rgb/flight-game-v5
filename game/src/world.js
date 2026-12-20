// Aurora Reef Run — the world: a sunset bay, a harbour city, patchwork fields,
// forested hills and a snow-dusted mountain wall, all described by plain functions
// so the renderer can sample terrain height and colour anywhere. No assets at all.

export const WORLD = { half: 2300, waterY: 0 };
export const RUNWAY = { x: -560, z: 980, length: 760, width: 64, heading: 0 };
export const CITY = { x0: -330, x1: 430, z0: 430, z1: 1420 };

// Mountain peaks: [x, z, height, radius]. The big wall sits north-west, a lower
// ridge guards the east shore of the bay.
const PEAKS = [
  [-1650, -1500, 265, 720], [-1050, -1750, 320, 640], [-420, -1600, 235, 560],
  [180, -1750, 285, 620], [820, -1600, 215, 540], [-1900, -700, 205, 560],
  [-1750, 60, 150, 500], [1850, -900, 190, 560], [1950, -120, 145, 520],
  [-1300, -950, 185, 520], [420, -1250, 150, 460], [-900, -1150, 165, 480],
];

// The river winds from the mountain wall down to the bay: a polyline of points.
const RIVER = [
  [-980, -1350], [-760, -980], [-860, -620], [-560, -300], [-300, -60],
  [40, 140], [330, 330], [640, 520], [930, 700], [1180, 880],
];

function distToSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / (dx * dx + dz * dz)));
  const ex = px - (ax + dx * t), ez = pz - (az + dz * t);
  return Math.hypot(ex, ez);
}

export function riverDistance(x, z) {
  let best = Infinity;
  for (let i = 0; i + 1 < RIVER.length; i++) {
    best = Math.min(best, distToSegment(x, z, RIVER[i][0], RIVER[i][1], RIVER[i + 1][0], RIVER[i + 1][1]));
  }
  return best;
}

/** Ellipse test for the bay: < 1 is open water. */
export function bayFactor(x, z) {
  const dx = (x - 1420) / 1080, dz = (z - 980) / 980;
  return dx * dx + dz * dz;
}

export function isWater(x, z) {
  return bayFactor(x, z) < 1 || riverDistance(x, z) < 46;
}

function smoothstep(a, b, v) {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** Terrain height at (x, z). Flat near the city and runway, sunk under water. */
export function groundHeight(x, z) {
  let h = 6 + 10 * Math.sin(x * 0.0016 + 1.7) * Math.cos(z * 0.0013 - 0.6);
  for (const [px, pz, ph, pr] of PEAKS) {
    const dx = x - px, dz = z - pz;
    h += ph * Math.exp(-(dx * dx + dz * dz) / (pr * pr));
  }
  // Gentle rolling farmland in the south-west.
  h += 26 * smoothstep(-200, -1400, x) * smoothstep(1600, 400, z) * (0.5 + 0.5 * Math.sin(x * 0.004 + z * 0.003));
  // Flatten the airfield and city plateau.
  const cityFlat = smoothstep(760, 420, Math.hypot(x + 60, z - 930));
  h = h * (1 - cityFlat) + 8 * cityFlat;
  // Sink the bay and the river channel below the waterline.
  const bay = smoothstep(1.18, 0.92, bayFactor(x, z));
  h = h * (1 - bay) + -14 * bay;
  const river = smoothstep(95, 40, riverDistance(x, z));
  h = h * (1 - river) + -6 * river;
  return h;
}

// Deterministic hash so fields, trees and buildings never move between frames.
export function hash2(x, z) {
  let n = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return n - Math.floor(n);
}

const FIELD_COLOURS = ['#7fae4c', '#93bd55', '#c9a94e', '#6d9c46', '#a8c25e', '#d9bc63', '#5f9448'];
const FOREST = '#2f6b3e', FOREST_DARK = '#265434', ROCK = '#848aa0', SNOW = '#eef2fa';
const SAND = '#e6cf9a', CITY_GROUND = '#8d8a92', WATER_DEEP = '#17557e', WATER_SHALLOW = '#2b7fa8';

/** Base colour of the ground at (x, z) before slope shading. */
export function groundColour(x, z, h) {
  if (h < 1.5) return bayFactor(x, z) < 0.55 ? WATER_DEEP : WATER_SHALLOW;
  if (h < 5 && (bayFactor(x, z) < 1.3 || riverDistance(x, z) < 90)) return SAND;
  if (h > 292) return SNOW;
  if (h > 178) return ROCK;
  if (h > 104) return hash2(Math.floor(x / 90), Math.floor(z / 90)) > 0.45 ? FOREST_DARK : ROCK;
  if (x > CITY.x0 - 90 && x < CITY.x1 + 90 && z > CITY.z0 - 90 && z < CITY.z1 + 90) return CITY_GROUND;
  // Forest belts hug the foothills and the river.
  const forestNoise = hash2(Math.floor(x / 260), Math.floor(z / 260));
  if ((h > 55 && forestNoise > 0.35) || (riverDistance(x, z) < 150 && forestNoise > 0.55)) {
    return hash2(Math.floor(x / 70), Math.floor(z / 70)) > 0.5 ? FOREST : FOREST_DARK;
  }
  // Patchwork fields: big rectangles, each with its own crop colour.
  const fx = Math.floor((x + 2300) / 340), fz = Math.floor((z + 2300) / 300);
  return FIELD_COLOURS[Math.floor(hash2(fx, fz) * FIELD_COLOURS.length) % FIELD_COLOURS.length];
}

// ---- Scenery placement (seeded once, shared by renderer and collision) ----

function seededRandom(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export const BUILDINGS = [];
{
  const rnd = seededRandom(20261220);
  for (let gx = CITY.x0; gx < CITY.x1; gx += 86) {
    for (let gz = CITY.z0; gz < CITY.z1; gz += 86) {
      if (rnd() < 0.22) continue; // streets and little squares
      const x = gx + 18 + rnd() * 34, z = gz + 18 + rnd() * 34;
      const downtown = Math.max(0, 1 - Math.hypot(x - 60, z - 900) / 620);
      BUILDINGS.push({
        x, z,
        w: 30 + rnd() * 26, d: 30 + rnd() * 26,
        h: 26 + rnd() * 46 + downtown * downtown * 150,
        tone: rnd(),
      });
    }
  }
}

export const TREES = [];
{
  const rnd = seededRandom(112358);
  for (let i = 0; i < 900 && TREES.length < 340; i++) {
    const x = -2150 + rnd() * 4300, z = -2150 + rnd() * 4300;
    const h = groundHeight(x, z);
    if (h < 6 || h > 150) continue;
    if (x > CITY.x0 - 130 && x < CITY.x1 + 130 && z > CITY.z0 - 130 && z < CITY.z1 + 130) continue;
    if (Math.abs(x - RUNWAY.x) < 130 && Math.abs(z - RUNWAY.z) < 520) continue;
    TREES.push({ x, z, h, s: 0.75 + rnd() * 0.8, tone: rnd() });
  }
}

export const BOATS = [
  { x: 1080, z: 760, heading: 0.7 }, { x: 1380, z: 1080, heading: -0.4 },
  { x: 1620, z: 700, heading: 1.9 }, { x: 920, z: 1180, heading: 2.6 },
  { x: 1780, z: 1250, heading: 0.2 },
];

export const TURBINES = [
  { x: -1500, z: 620 }, { x: -1620, z: 900 }, { x: -1430, z: 1180 }, { x: -1700, z: 330 },
];

export const LIGHTHOUSE = { x: 700, z: 1560 };

export const CLOUDS = [];
{
  const rnd = seededRandom(777001);
  for (let i = 0; i < 46; i++) {
    CLOUDS.push({
      x: -2400 + rnd() * 4800, y: 430 + rnd() * 260, z: -2400 + rnd() * 4800,
      s: 90 + rnd() * 170, tone: rnd(),
    });
  }
}

// The ring course: eight glowing gates that tour the whole map, then home to land.
// Each ring faces along the course direction so a clean line threads them all.
export const RINGS = [
  { x: -560, y: 170, z: 240 }, { x: -240, y: 220, z: -260 },
  { x: 300, y: 260, z: -560 }, { x: 900, y: 230, z: -380 },
  { x: 1330, y: 190, z: 180 }, { x: 1240, y: 160, z: 820 },
  { x: 620, y: 200, z: 1380 }, { x: -60, y: 210, z: 1650 },
].map((ring, i, all) => {
  const next = all[(i + 1) % all.length];
  return { ...ring, radius: 58, face: Math.atan2(next.x - ring.x, -(next.z - ring.z)) };
});
