/**
 * Empirata campaign map generation.
 * organic-v1: OpenSimplex-style value noise + fBm + domain warp, then playability validation.
 * ellipse-v1: legacy random ellipses (frozen study baseline reproducibility).
 * Not Interstel .MAP / editor parity.
 */
import type {Coord, Game, Terrain} from './types.js';
import {directions, isCoastal, MAP_HEIGHT, MAP_WIDTH} from './world.js';

export type CampaignLayout = 'continents' | 'islands' | 'archipelago';
export type MapAlgorithm = 'ellipse-v1' | 'organic-v1';
/** `tiny` is a small landmass with a handful of cities in the middle of the usual grid, for short games. */
export type CityDensity = 'sparse' | 'standard' | 'tiny';

/**
 * Grid sizes. `standard` is the Interstel 100×60 map (manual p. 19); the others are an
 * Empirata lab addition for shorter games, not something the original offered.
 */
export type MapSize = 'tiny' | 'small' | 'medium' | 'standard';
export const MAP_SIZES: Readonly<Record<MapSize, {width: number; height: number}>> = {
  tiny: {width: 30, height: 18},
  small: {width: 50, height: 30},
  medium: {width: 70, height: 42},
  standard: {width: MAP_WIDTH, height: MAP_HEIGHT},
};

/**
 * City count and spacing for a density on a grid: density is cities per area, so a smaller
 * grid gets proportionally fewer cities (never fewer than 4) and spacing shrinks with the side.
 */
export function cityCountForSize(density: 'sparse' | 'standard', size: MapSize): {cityCount: number; minSpacing: number} {
  const base = DENSITY_DEFAULTS[density];
  const {width, height} = MAP_SIZES[size];
  const ratio = ((width - 2) * (height - 2)) / ((MAP_WIDTH - 2) * (MAP_HEIGHT - 2));
  return {
    cityCount: Math.max(4, Math.round(base.cityCount * ratio)),
    minSpacing: Math.max(3, Math.round(base.minSpacing * Math.sqrt(ratio))),
  };
}

import type { AiPolicy } from './ai/classic-grades.js';

export type MapgenOptions = {
  /** Absent: `organic-v1`. A saved game with no generator recorded is an Ellipse game; see mapRecipeFromCampaign. */
  algorithm?: MapAlgorithm;
  density?: CityDensity;
  /** Grid size. Absent or `standard`: the original 100×60. */
  size?: MapSize;
  cityCount?: number;
  minSpacing?: number;
  requireStartPortOpportunity?: boolean;
  /** ALG-AI-003: computer policy for campaign starts (default modern experimental). */
  aiPolicy?: AiPolicy;
};

export type PlayabilityReport = {
  ok: boolean;
  reasons: string[];
  landFraction: number;
  landComponents: number;
  oceanSize: number;
  seaSize: number;
  playableCells: number;
  cityCandidates: number;
};

export type GeneratedTerrain = {
  tiles: Terrain[];
  report: PlayabilityReport;
  attempts: number;
};

const PLAYABLE = (MAP_WIDTH - 2) * (MAP_HEIGHT - 2);

type LayoutNoise = {
  scale: number;
  octaves: number;
  persistence: number;
  warp: number;
  threshold: number;
  radialFalloff: number;
  landTarget: [number, number];
  landComponents: [number, number];
  minLandComponent: number;
  minIslandSize: number;
  minLakeSize: number;
};

const LAYOUT_NOISE: Record<CampaignLayout, LayoutNoise> = {
  continents: {
    scale: 0.032, octaves: 4, persistence: 0.5, warp: 10, threshold: 0.02,
    radialFalloff: 0.22, landTarget: [0.28, 0.50], landComponents: [1, 12],
    minLandComponent: 60, minIslandSize: 10, minLakeSize: 8,
  },
  islands: {
    scale: 0.052, octaves: 3, persistence: 0.55, warp: 14, threshold: 0.06,
    radialFalloff: 0.32, landTarget: [0.16, 0.36], landComponents: [4, 32],
    minLandComponent: 18, minIslandSize: 6, minLakeSize: 5,
  },
  archipelago: {
    scale: 0.078, octaves: 3, persistence: 0.62, warp: 20, threshold: 0.1,
    radialFalloff: 0.38, landTarget: [0.10, 0.30], landComponents: [8, 70],
    minLandComponent: 6, minIslandSize: 3, minLakeSize: 3,
  },
};

const DENSITY_DEFAULTS: Record<CityDensity, {cityCount: number; minSpacing: number}> = {
  sparse: {cityCount: 12, minSpacing: 7},
  standard: {cityCount: 64, minSpacing: 3},
  tiny: {cityCount: 6, minSpacing: 3},
};

/** Deterministic xorshift32 in [0, 1). */
export function makeMapRandom(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    return (state >>> 0) / 4294967296;
  };
}

function hash2(ix: number, iy: number, seed: number): number {
  let n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) | 0;
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function fade(t: number): number {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/** Smooth value noise in roughly [-0.5, 0.5]. */
function valueNoise2(x: number, y: number, seed: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = fade(x - x0);
  const fy = fade(y - y0);
  const v00 = hash2(x0, y0, seed);
  const v10 = hash2(x0 + 1, y0, seed);
  const v01 = hash2(x0, y0 + 1, seed);
  const v11 = hash2(x0 + 1, y0 + 1, seed);
  return lerp(lerp(v00, v10, fx), lerp(v01, v11, fx), fy) - 0.5;
}

function fbm(x: number, y: number, seed: number, octaves: number, persistence: number): number {
  let amp = 1;
  let freq = 1;
  let sum = 0;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise2(x * freq, y * freq, seed + o * 1013) * amp;
    norm += amp;
    amp *= persistence;
    freq *= 2;
  }
  return sum / norm;
}

function radialBias(x: number, y: number, width: number, height: number, falloff: number): number {
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;
  const dx = (x - cx) / cx;
  const dy = (y - cy) / cy;
  const r = Math.sqrt(dx * dx + dy * dy);
  return 1 - falloff * Math.min(1, r * r);
}

export function generateOrganicHeight(
  layout: CampaignLayout,
  seed: number,
  width = MAP_WIDTH,
  height = MAP_HEIGHT,
): Float64Array {
  const cfg = LAYOUT_NOISE[layout];
  const field = new Float64Array(width * height);
  // Stronger ridge carving on multi-island layouts splits landmasses naturally.
  const ridgeStrength = layout === 'continents' ? 0.18 : layout === 'islands' ? 0.32 : 0.45;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        field[y * width + x] = -1;
        continue;
      }
      const wx = fbm(x * cfg.scale * 0.7, y * cfg.scale * 0.7, seed + 17, 2, 0.5) * cfg.warp;
      const wy = fbm(x * cfg.scale * 0.7 + 50, y * cfg.scale * 0.7 + 50, seed + 91, 2, 0.5) * cfg.warp;
      const n = fbm(x * cfg.scale + wx * 0.01, y * cfg.scale + wy * 0.01, seed, cfg.octaves, cfg.persistence);
      const ridge = Math.abs(fbm(x * cfg.scale * 1.6, y * cfg.scale * 1.6, seed + 401, 2, 0.5));
      const carved = n - ridgeStrength * (0.35 - ridge);
      field[y * width + x] = carved * radialBias(x, y, width, height, cfg.radialFalloff);
    }
  }
  return field;
}

function floodSizes(
  tiles: Terrain[],
  width: number,
  height: number,
  want: Terrain,
): {sizes: number[]; label: Int32Array; count: number} {
  const label = new Int32Array(tiles.length).fill(-1);
  const sizes: number[] = [];
  let count = 0;
  for (let i = 0; i < tiles.length; i++) {
    if (tiles[i] !== want || label[i] !== -1) continue;
    const queue = [i];
    label[i] = count;
    let size = 0;
    for (let at = 0; at < queue.length; at++) {
      const cur = queue[at]!;
      size++;
      const x = cur % width;
      const y = (cur / width) | 0;
      for (const d of directions) {
        const nx = x + d.x;
        const ny = y + d.y;
        if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
        const ni = ny * width + nx;
        if (tiles[ni] !== want || label[ni] !== -1) continue;
        label[ni] = count;
        queue.push(ni);
      }
    }
    sizes.push(size);
    count++;
  }
  return {sizes, label, count};
}

function removeSmallComponents(
  tiles: Terrain[],
  width: number,
  height: number,
  want: Terrain,
  fill: Terrain,
  minSize: number,
): void {
  const {sizes, label} = floodSizes(tiles, width, height, want);
  for (let i = 0; i < tiles.length; i++) {
    const id = label[i]!;
    if (id >= 0 && sizes[id]! < minSize) tiles[i] = fill;
  }
}

export function cleanupTerrain(
  tiles: Terrain[],
  layout: CampaignLayout,
  width = MAP_WIDTH,
  height = MAP_HEIGHT,
): void {
  const cfg = LAYOUT_NOISE[layout];
  removeSmallComponents(tiles, width, height, 'land', 'sea', cfg.minIslandSize);
  removeSmallComponents(tiles, width, height, 'sea', 'land', cfg.minLakeSize);
  // Keep outer border sea.
  for (let x = 0; x < width; x++) {
    tiles[x] = 'sea';
    tiles[(height - 1) * width + x] = 'sea';
  }
  for (let y = 0; y < height; y++) {
    tiles[y * width] = 'sea';
    tiles[y * width + width - 1] = 'sea';
  }
}

/** Largest sea component that touches the impassable border is the ocean. */
export function mainOceanLabel(
  tiles: Terrain[],
  width = MAP_WIDTH,
  height = MAP_HEIGHT,
): {label: Int32Array; oceanId: number; oceanSize: number; seaSize: number} {
  const {sizes, label} = floodSizes(tiles, width, height, 'sea');
  let oceanId = -1;
  let oceanSize = 0;
  let seaSize = 0;
  for (const size of sizes) seaSize += size;
  for (let x = 0; x < width; x++) {
    for (const y of [0, height - 1]) {
      const id = label[y * width + x]!;
      if (id >= 0 && sizes[id]! > oceanSize) {
        oceanId = id;
        oceanSize = sizes[id]!;
      }
    }
  }
  for (let y = 0; y < height; y++) {
    for (const x of [0, width - 1]) {
      const id = label[y * width + x]!;
      if (id >= 0 && sizes[id]! > oceanSize) {
        oceanId = id;
        oceanSize = sizes[id]!;
      }
    }
  }
  return {label, oceanId, oceanSize, seaSize};
}

export function analyzePlayability(
  tiles: Terrain[],
  layout: CampaignLayout,
  cityCount: number,
  width = MAP_WIDTH,
  height = MAP_HEIGHT,
): PlayabilityReport {
  const cfg = LAYOUT_NOISE[layout];
  const reasons: string[] = [];
  let land = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (tiles[y * width + x] === 'land') land++;
    }
  }
  const landFraction = land / PLAYABLE;
  const landFlood = floodSizes(tiles, width, height, 'land');
  const meaningful = landFlood.sizes.filter(s => s >= cfg.minLandComponent).length;
  const ocean = mainOceanLabel(tiles, width, height);
  const world = {width, height, tiles};
  let cityCandidates = 0;
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      if (tiles[y * width + x] !== 'land') continue;
      const p = {x, y};
      if (layout !== 'continents' && !isCoastal(world, p)) continue;
      if (!touchesMainOcean(world, p, ocean.label, ocean.oceanId)) continue;
      cityCandidates++;
    }
  }
  if (landFraction < cfg.landTarget[0] || landFraction > cfg.landTarget[1]) {
    reasons.push(`landFraction ${landFraction.toFixed(3)} outside ${cfg.landTarget[0]}–${cfg.landTarget[1]}`);
  }
  if (meaningful < cfg.landComponents[0] || meaningful > cfg.landComponents[1]) {
    reasons.push(`landComponents ${meaningful} outside ${cfg.landComponents[0]}–${cfg.landComponents[1]}`);
  }
  if (ocean.oceanId < 0 || ocean.oceanSize < ocean.seaSize * 0.55) {
    reasons.push('main ocean is too small relative to all sea');
  }
  if (cityCandidates < cityCount) {
    reasons.push(`cityCandidates ${cityCandidates} < requested ${cityCount}`);
  }
  return {
    ok: reasons.length === 0,
    reasons,
    landFraction,
    landComponents: meaningful,
    oceanSize: ocean.oceanSize,
    seaSize: ocean.seaSize,
    playableCells: PLAYABLE,
    cityCandidates,
  };
}

/**
 * Joins seas that land at the map edge has cut apart, and says whether it changed anything.
 * The sea-coloured outer frame cannot be sailed, so land in the row beside it can divide the sea into
 * separate seas, and ships built on one cannot reach the others. Where that has happened, the row beside
 * the frame becomes sea all the way round. A map whose open water is already one sea is left as it is,
 * and so is an enclosed lake.
 */
export function joinSeasAtEdge(tiles: Terrain[], width = MAP_WIDTH, height = MAP_HEIGHT): boolean {
  const interior = tiles.slice();
  for (let i = 0; i < interior.length; i++) {
    const x = i % width, y = Math.floor(i / width);
    if (!x || !y || x === width - 1 || y === height - 1) interior[i] = 'land';
  }
  const {label} = floodSizes(interior, width, height, 'sea');
  const besideFrame = (x: number, y: number) => x === 1 || y === 1 || x === width - 2 || y === height - 2;
  const seas = new Set<number>();
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    if (besideFrame(x, y) && interior[y * width + x] === 'sea') seas.add(label[y * width + x]!);
  }
  if (seas.size < 2) return false;
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    if (besideFrame(x, y)) tiles[y * width + x] = 'sea';
  }
  return true;
}

/**
 * Says whether a square touches a lake: water enclosed by land, apart from the main ocean.
 * The manual's world rules forbid a city there ("Cities cannot be by lakes", World Building), since
 * ships built in it would be trapped.
 * Water that reaches the map edge counts as ocean here, as in `mainOceanLabel`. Land that reaches the
 * edge can still divide the sea into separate seas; that is not a lake and this test does not cover it.
 */
export function lakesideTest(tiles: Terrain[], width = MAP_WIDTH, height = MAP_HEIGHT): (p: Coord) => boolean {
  const ocean = mainOceanLabel(tiles, width, height);
  return p => directions.some(d => {
    const x = p.x + d.x, y = p.y + d.y;
    if (x < 0 || y < 0 || x >= width || y >= height) return false;
    const i = y * width + x;
    return tiles[i] === 'sea' && ocean.label[i] !== ocean.oceanId;
  });
}

function touchesMainOcean(
  world: {width: number; height: number; tiles: Terrain[]},
  p: Coord,
  seaLabel: Int32Array,
  oceanId: number,
): boolean {
  if (oceanId < 0) return false;
  if (!isCoastal(world, p)) return true; // inland city: lake-port rule N/A
  return directions.some(d => {
    const q = {x: p.x + d.x, y: p.y + d.y};
    if (q.x < 0 || q.y < 0 || q.x >= world.width || q.y >= world.height) return false;
    return world.tiles[q.y * world.width + q.x] === 'sea' && seaLabel[q.y * world.width + q.x] === oceanId;
  });
}

export function thresholdHeight(
  field: Float64Array,
  threshold: number,
  width = MAP_WIDTH,
  height = MAP_HEIGHT,
): Terrain[] {
  const tiles: Terrain[] = Array.from({length: width * height}, () => 'sea');
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      if (field[y * width + x]! > threshold) tiles[y * width + x] = 'land';
    }
  }
  return tiles;
}

export function generateOrganicTerrain(
  layout: CampaignLayout,
  seed: number,
  cityCount: number,
): GeneratedTerrain {
  // A seed whose sea was never split keeps the map it always had. Otherwise the search runs again with
  // the seas joined in every attempt, so the playability check judges the terrain that is returned.
  const asBefore = searchOrganicTerrain(layout, seed, cityCount, false);
  if (!joinSeasAtEdge(asBefore.tiles.slice())) return asBefore;
  return searchOrganicTerrain(layout, seed, cityCount, true);
}

function searchOrganicTerrain(layout: CampaignLayout, seed: number, cityCount: number, joinSeas: boolean): GeneratedTerrain {
  const cfg = LAYOUT_NOISE[layout];
  let best: {tiles: Terrain[]; report: PlayabilityReport; attempts: number} | null = null;
  const thresholdOffsets = [0, -0.04, 0.04, -0.08, 0.08, -0.12, 0.12];
  const seedOffsets = [0, 9973, 19727, 31469];
  let attempts = 0;
  for (const seedOffset of seedOffsets) {
    const field = generateOrganicHeight(layout, (seed + seedOffset) >>> 0 || 1);
    for (const thresholdOffset of thresholdOffsets) {
      attempts++;
      const tiles = thresholdHeight(field, cfg.threshold + thresholdOffset);
      cleanupTerrain(tiles, layout);
      if (joinSeas) joinSeasAtEdge(tiles);
      const report = analyzePlayability(tiles, layout, cityCount);
      if (!best || report.reasons.length < best.report.reasons.length ||
        (report.reasons.length === best.report.reasons.length &&
          Math.abs(report.landFraction - (cfg.landTarget[0] + cfg.landTarget[1]) / 2) <
          Math.abs(best.report.landFraction - (cfg.landTarget[0] + cfg.landTarget[1]) / 2))) {
        best = {tiles, report, attempts};
      }
      if (report.ok) return {tiles, report, attempts};
    }
  }
  return best!;
}

/**
 * Legacy ellipse terrain + city placement with one sequential RNG stream.
 * The terrain stays bit-identical to pre-organic campaign maps. Since 0.13.17 no city is placed beside a
 * lake, so a seed that used to put one there has different cities (about one Islands seed in five).
 */
export function generateEllipseCampaign(
  layout: CampaignLayout,
  seed: number,
  cityCount: number,
  minSpacing: number,
  width = MAP_WIDTH,
  height = MAP_HEIGHT,
): {tiles: Terrain[]; positions: Coord[]; pair: [number, number]} {
  const random = makeMapRandom(seed);
  const tiles: Terrain[] = Array.from({length: width * height}, () => 'sea');
  const config: Record<CampaignLayout, [number, number, number]> = {
    continents: [7, 18, 13],
    islands: [16, 10, 8],
    archipelago: [32, 5, 4],
  };
  const [count, rx, ry] = config[layout];
  for (let i = 0; i < count; i++) {
    const cx = 5 + random() * (width - 10);
    const cy = 5 + random() * (height - 10);
    const a = rx * (0.6 + random() * 0.8);
    const b = ry * (0.6 + random() * 0.8);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        if (((x - cx) / a) ** 2 + ((y - cy) / b) ** 2 < 1) tiles[y * width + x] = 'land';
      }
    }
  }
  const world = {width, height, tiles};
  const candidates: Coord[] = [];
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      if (tiles[y * width + x] === 'land') candidates.push({x, y});
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = candidates[i]!;
    candidates[i] = candidates[j]!;
    candidates[j] = tmp;
  }
  const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const positions: Coord[] = [];
  // Checked after the shuffle, so a map with no lakeside pick keeps the cities it always had.
  const lakeside = lakesideTest(tiles, width, height);
  for (const p of candidates) {
    if (layout !== 'continents' && !isCoastal(world, p)) continue;
    if (lakeside(p)) continue;
    if (positions.every(q => distance(p, q) >= minSpacing)) positions.push(p);
    if (positions.length === cityCount) break;
  }
  if (positions.length < 4) throw new Error(`Insufficient cities: ${layout}/${seed}`);
  let pair: [number, number] = [0, 1];
  for (let a = 0; a < positions.length; a++) {
    for (let b = a + 1; b < positions.length; b++) {
      if (distance(positions[a]!, positions[b]!) > distance(positions[pair[0]]!, positions[pair[1]]!)) {
        pair = [a, b];
      }
    }
  }
  return {tiles, positions, pair};
}

/** Ellipse tiles only (preview / diagnostics). */
export function generateEllipseTerrain(
  layout: CampaignLayout,
  seed: number,
  width = MAP_WIDTH,
  height = MAP_HEIGHT,
): Terrain[] {
  return generateEllipseCampaign(layout, seed, 12, 7, width, height).tiles;
}

/**
 * Whether two cities can be the homes: each reaches a port on the navigable ocean overland without crossing the
 * other. `port` says whether a square is beside that ocean. The sea is searched once, and the land once for each
 * opponent asked about.
 */
function oceanReach(
  tiles: Terrain[], positions: readonly Coord[], width: number, height: number,
): {connects: (a: number, b: number) => boolean; port: (p: Coord) => boolean} {
  const index = (p: Coord) => p.y * width + p.x;
  // The sea-colored outer frame cannot be sailed through.
  const interior = tiles.slice();
  for (let i = 0; i < interior.length; i++) {
    const x = i % width, y = Math.floor(i / width);
    if (!x || !y || x === width-1 || y === height-1) interior[i] = 'land';
  }
  const sea = floodSizes(interior, width, height, 'sea');
  let ocean = -1;
  for (let i = 0; i < sea.label.length; i++) {
    const x = i % width, y = Math.floor(i / width);
    if (x !== 1 && y !== 1 && x !== width-2 && y !== height-2) continue;
    const id = sea.label[i]!;
    if (id >= 0 && (ocean < 0 || sea.sizes[id]! > sea.sizes[ocean]!)) ocean = id;
  }
  if (ocean < 0) throw new Error('Campaign has no navigable ocean');
  const port = (p: Coord) => directions.some(d => sea.label[index(p)+d.y*width+d.x] === ocean);
  function reachable(excluded: number): Uint8Array {
    const seen = new Uint8Array(tiles.length);
    const queue = positions.filter((p,i) => i !== excluded && port(p)).map(index);
    for (const i of queue) seen[i] = 1;
    const blocked = index(positions[excluded]!);
    for (let n = 0; n < queue.length; n++) {
      const at = queue[n]!;
      for (const d of directions) {
        const i = at + d.y * width + d.x;
        if (i !== blocked && !seen[i] && tiles[i] === 'land') {
          seen[i] = 1;
          queue.push(i);
        }
      }
    }
    return seen;
  }
  const cache = new Map<number, Uint8Array>();
  function qualifies(home: number, opponent: number): boolean {
    if (!cache.has(opponent)) cache.set(opponent, reachable(opponent));
    return !!cache.get(opponent)![index(positions[home]!)];
  }
  return {port, connects: (a, b) => qualifies(a, b) && qualifies(b, a)};
}

/** Choose starts using actual city sites and movement through playable squares. */
export function oceanConnectedStarts(
  tiles: Terrain[], positions: Coord[], preferred: [number, number], minSpacing: number,
  width = MAP_WIDTH, height = MAP_HEIGHT,
): [number, number] {
  const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x-b.x), Math.abs(a.y-b.y));
  const {connects, port} = oceanReach(tiles, positions, width, height);
  if (connects(preferred[0], preferred[1])) return preferred;
  let best: [number, number] | undefined;
  let span = -1;
  for (let a = 0; a < positions.length; a++) for (let b = a+1; b < positions.length; b++) {
    const separation = distance(positions[a]!, positions[b]!);
    if (separation > span && connects(a, b)) {
      best = [a,b];
      span = separation;
    }
  }
  if (best) return best;
  // Too few usable ports among the existing cities. Move two home cities
  // onto the nearest eligible shore, preserving spacing and the city count.
  const shores: Coord[] = [];
  for (let y=2; y<height-2; y++) for (let x=2; x<width-2; x++) {
    if (tiles[y*width+x] === 'land' && port({x,y})) shores.push({x,y});
  }
  const fixed = positions.filter((_,i) => !preferred.includes(i));
  const available = shores.filter(p => fixed.every(q => distance(p,q) >= minSpacing));
  const byHome = preferred.map(i => [...available].sort((a,b) =>
    distance(a,positions[i]!) - distance(b,positions[i]!)));
  for (const a of byHome[0]!) {
    const b = byHome[1]!.find(q => distance(a,q) >= minSpacing && distance(a,q)>0);
    if (b) {
      positions[preferred[0]] = a;
      positions[preferred[1]] = b;
      return preferred;
    }
  }
  throw new Error('Cannot place two ocean-connected starts at the requested city spacing');
}

/**
 * A test for whether `oceanConnectedStarts` would keep a pair as it is, for asking about many pairs of one map.
 * Where no pair at all is connected, that function moves cities to make one, so it is asked itself, on a copy.
 */
function connectedPairTest(
  tiles: Terrain[], positions: readonly Coord[], minSpacing: number, width: number, height: number,
): (a: number, b: number) => boolean {
  const {connects} = oceanReach(tiles, positions, width, height);
  if (positions.some((_, a) => positions.some((__, b) => a < b && connects(a, b)))) return connects;
  return (a, b) => {
    const checked = oceanConnectedStarts(tiles, positions.slice(), [a, b], minSpacing, width, height);
    return checked[0] === a && checked[1] === b;
  };
}

/**
 * A test for whether a pair of homes has company: each home's land (land squares joined by any of the eight
 * steps) holds at least one city that is neither home. Two homes on one land need one neutral city there.
 * The land is labelled once, so the test is cheap to call for every pair.
 */
function landCompanyTest(
  tiles: Terrain[], positions: readonly Coord[], width: number, height: number,
): (pair: readonly [number, number]) => boolean {
  const {label} = floodSizes(tiles, width, height, 'land');
  const lands = positions.map(p => label[p.y * width + p.x]!);
  return pair => pair.every(home =>
    lands.some((land, i) => i !== pair[0] && i !== pair[1] && land === lands[home]));
}

/** Whether each of the two homes has another city on its land (see landCompanyTest). */
export function startsHaveCompany(
  tiles: Terrain[], positions: readonly Coord[], pair: readonly [number, number],
  width = MAP_WIDTH, height = MAP_HEIGHT,
): boolean {
  return landCompanyTest(tiles, positions, width, height)(pair);
}

/**
 * The least distance (in squares, counting a diagonal step as one) between homes, by map size. Closer homes
 * end the game early. Tiny density uses the Tiny distance. The smaller sizes keep closer homes where moving
 * them apart would make the starts much less even (Edward, 2026-12-25).
 */
export const MIN_HOME_DISTANCE: Readonly<Record<MapSize, number>> = {tiny: 5, small: 8, medium: 17, standard: 24};

/**
 * Homes with company for a standard-size map: the pair already chosen when it has company, else the pair
 * farthest apart among those that have company and can reach each other by sea. A home alone on its land
 * leaves the classic computer building armies with nowhere to send them. Falls back to the pair already
 * chosen when no pair qualifies, or when the best such pair is closer than MIN_HOME_DISTANCE.
 */
function companionedStarts(
  tiles: Terrain[], positions: Coord[], chosen: [number, number], minSpacing: number,
  width: number, height: number,
): [number, number] {
  const company = landCompanyTest(tiles, positions, width, height);
  if (company(chosen)) return chosen;
  const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  let best: [number, number] | undefined;
  let span = -1;
  for (let a = 0; a < positions.length; a++) for (let b = a + 1; b < positions.length; b++) {
    const separation = distance(positions[a]!, positions[b]!);
    if (separation <= span || !company([a, b])) continue;
    let checked: [number, number];
    try {
      // A copy: oceanConnectedStarts can move cities when it finds no connected pair.
      checked = oceanConnectedStarts(tiles, positions.slice(), [a, b], minSpacing, width, height);
    } catch {
      continue;
    }
    if (checked[0] !== a || checked[1] !== b) continue;
    best = [a, b];
    span = separation;
  }
  return best && span >= MIN_HOME_DISTANCE.standard ? best : chosen;
}

/**
 * A test for whether a square can hold a city: land, two squares in from the frame, on the coast unless the
 * layout is Continents, and, when ocean ports are required, a coastal square must touch the main ocean.
 * Lakeside squares are left to the caller, which checks them at its own point in the order.
 */
function citySquareTest(
  tiles: Terrain[], layout: CampaignLayout, requireOceanPorts: boolean, width: number, height: number,
): (p: Coord) => boolean {
  const world = {width, height, tiles};
  const ocean = mainOceanLabel(tiles, width, height);
  return p => {
    if (p.x < 2 || p.y < 2 || p.x >= width - 2 || p.y >= height - 2) return false;
    if (tiles[p.y * width + p.x] !== 'land') return false;
    if (layout !== 'continents' && !isCoastal(world, p)) return false;
    return !(requireOceanPorts && isCoastal(world, p) && !touchesMainOcean(world, p, ocean.label, ocean.oceanId));
  };
}

/** A test for whether a city on a square would be a port on the main ocean. */
function mainOceanPortTest(tiles: Terrain[], width: number, height: number): (p: Coord) => boolean {
  const world = {width, height, tiles};
  const ocean = mainOceanLabel(tiles, width, height);
  // touchesMainOcean is true of an inland square, so the coast is asked for first.
  return p => isCoastal(world, p) && touchesMainOcean(world, p, ocean.label, ocean.oceanId);
}

/** The closest a moved city may be put to another city when the usual spacing leaves no square. */
const MIN_MOVED_CITY_SPACING = 2;

/**
 * Where a home is still the only city on its land, moves one neutral city onto that land, so the map keeps
 * its city count. The city moved is the neutral city farthest from both homes that is on neither home's
 * land; it goes to the legal square of the home's land farthest from the home. Changes `positions` in place
 * and keeps every index. A home whose land has no legal square, or a map with no city to spare, is left alone.
 */
export function giveLoneHomesCompany(
  tiles: Terrain[], positions: Coord[], pair: readonly [number, number], layout: CampaignLayout,
  minSpacing: number, width = MAP_WIDTH, height = MAP_HEIGHT,
): void {
  const {label} = floodSizes(tiles, width, height, 'land');
  const landOf = (p: Coord) => label[p.y * width + p.x]!;
  const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const isHome = (i: number) => i === pair[0] || i === pair[1];
  const fitsCity = citySquareTest(tiles, layout, true, width, height);
  const lakeside = lakesideTest(tiles, width, height);
  for (const home of pair) {
    const homeAt = positions[home]!;
    const homeLand = landOf(homeAt);
    // Tested here and not before the loop: a move for the first home can give the second company.
    if (positions.some((p, i) => !isHome(i) && landOf(p) === homeLand)) continue;
    const homeLands = pair.map(h => landOf(positions[h]!));
    let donor = -1;
    let donorReach = -1;
    positions.forEach((p, i) => {
      if (isHome(i) || homeLands.includes(landOf(p))) return;
      const reach = Math.min(distance(p, positions[pair[0]]!), distance(p, positions[pair[1]]!));
      if (reach > donorReach) { donor = i; donorReach = reach; }
    });
    if (donor < 0) continue;
    let square: Coord | undefined;
    for (let spacing = minSpacing; !square && spacing >= MIN_MOVED_CITY_SPACING; spacing--) {
      let far = -1;
      for (let y = 2; y < height - 2; y++) for (let x = 2; x < width - 2; x++) {
        const p = {x, y};
        if (landOf(p) !== homeLand || !fitsCity(p) || lakeside(p)) continue;
        if (positions.some((q, i) => i !== donor && distance(p, q) < spacing)) continue;
        if (distance(p, homeAt) > far) { square = p; far = distance(p, homeAt); }
      }
    }
    if (square) positions[donor] = square;
  }
}

/**
 * Moves one city on the land of `cityOnLand` to the shore, so that land has a port on the main ocean. Of all
 * cities on the land that are not in `fixed` and legal shore squares, takes the shortest move. Returns whether
 * a city moved.
 */
function moveCityToShore(
  tiles: Terrain[], positions: Coord[], cityOnLand: number, fixed: readonly number[], layout: CampaignLayout,
  minSpacing: number, width: number, height: number,
): boolean {
  const world = {width, height, tiles};
  const {label} = floodSizes(tiles, width, height, 'land');
  const landOf = (p: Coord) => label[p.y * width + p.x]!;
  const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const land = landOf(positions[cityOnLand]!);
  const fitsCity = citySquareTest(tiles, layout, true, width, height);
  const lakeside = lakesideTest(tiles, width, height);
  const shore: Coord[] = [];
  for (let y = 2; y < height - 2; y++) for (let x = 2; x < width - 2; x++) {
    const p = {x, y};
    if (landOf(p) === land && isCoastal(world, p) && fitsCity(p) && !lakeside(p)) shore.push(p);
  }
  for (let spacing = minSpacing; spacing >= MIN_MOVED_CITY_SPACING; spacing--) {
    let best: {city: number; square: Coord; steps: number} | undefined;
    positions.forEach((from, city) => {
      if (fixed.includes(city) || landOf(from) !== land) return;
      for (const square of shore) {
        const steps = distance(from, square);
        if (best && steps >= best.steps) continue;
        if (positions.some((q, i) => i !== city && distance(square, q) < spacing)) continue;
        best = {city, square, steps};
      }
    });
    if (best) {
      positions[best.city] = best.square;
      return true;
    }
  }
  return false;
}

/**
 * The settled pair of homes that needs the fewest neutral cities moved, and of those the one with the lowest
 * `cost`; ties go to the wider pair. A pair is settled when its homes are at least `minDistance` apart, can
 * reach each other by sea and each has company. A land with cities but no port gets a port, and a lone home
 * gets company. A pair whose cost is undefined is passed over. `positions` is not changed.
 */
function bestSettledPair(
  tiles: Terrain[], positions: Coord[], layout: CampaignLayout, minSpacing: number, minDistance: number,
  cost: (cities: Coord[], pair: [number, number]) => number | undefined, width: number, height: number,
): {cities: Coord[]; pair: [number, number]} | undefined {
  const connected = (cities: Coord[], pair: [number, number]) => {
    try {
      // A copy: oceanConnectedStarts can move cities when it finds no connected pair.
      const checked = oceanConnectedStarts(tiles, cities.slice(), pair, minSpacing, width, height);
      return checked[0] === pair[0] && checked[1] === pair[1];
    } catch {
      return false;
    }
  };
  const pairs: Array<[number, number]> = [];
  for (let a = 0; a < positions.length; a++) for (let b = a + 1; b < positions.length; b++) {
    if (homesApart(positions, [a, b]) >= minDistance) pairs.push([a, b]);
  }
  pairs.sort((p, q) => homesApart(positions, q) - homesApart(positions, p));
  const {label} = floodSizes(tiles, width, height, 'land');
  const landOf = (p: Coord) => label[p.y * width + p.x]!;
  const isPort = mainOceanPortTest(tiles, width, height);
  const hasPort = (cities: Coord[], pair: [number, number], home: number) => {
    const opponent = pair[0] === home ? pair[1] : pair[0];
    return cities.some((p, i) => i !== opponent && landOf(p) === landOf(cities[home]!) && isPort(p));
  };
  let best: {cities: Coord[]; pair: [number, number]; moves: number; cost: number} | undefined;
  for (const pair of pairs) {
    const cities = positions.slice();
    for (const home of pair) {
      if (!hasPort(cities, pair, home)) moveCityToShore(tiles, cities, home, pair, layout, minSpacing, width, height);
    }
    giveLoneHomesCompany(tiles, cities, pair, layout, minSpacing, width, height);
    const moves = cities.filter((p, i) => p !== positions[i]).length;
    const pairCost = cost(cities, pair);
    if (pairCost === undefined) continue;
    if (best && (moves > best.moves || (moves === best.moves && pairCost >= best.cost))) continue;
    if (!startsHaveCompany(tiles, cities, pair, width, height) || !connected(cities, pair)) continue;
    best = {cities, pair, moves, cost: pairCost};
  }
  return best;
}

/** The distance between two homes in squares, counting a diagonal step as one. */
function homesApart(positions: Coord[], [a, b]: readonly [number, number]): number {
  const p = positions[a]!, q = positions[b]!;
  return Math.max(Math.abs(p.x - q.x), Math.abs(p.y - q.y));
}

/** Puts `cities` into `positions` in place, keeping every index. */
function replacePositions(positions: Coord[], cities: Coord[]): void {
  cities.forEach((p, i) => { positions[i] = p; });
}

/**
 * The homes of a standard-size map, moving neutral cities where that is needed. The chosen pair is kept when
 * its homes have company and are far enough apart, or when giveLoneHomesCompany gives them company. Otherwise
 * this takes the settled pair with the fewest city moves, and of those the widest. Where there is none, the
 * chosen pair stays. Changes `positions` in place.
 */
export function settleHomes(
  tiles: Terrain[], positions: Coord[], chosen: [number, number], layout: CampaignLayout,
  minSpacing: number, width = MAP_WIDTH, height = MAP_HEIGHT,
): [number, number] {
  const kept = positions.slice();
  giveLoneHomesCompany(tiles, kept, chosen, layout, minSpacing, width, height);
  const settled = homesApart(kept, chosen) >= MIN_HOME_DISTANCE.standard && startsHaveCompany(tiles, kept, chosen, width, height);
  const best = settled ? undefined : bestSettledPair(
    tiles, positions, layout, minSpacing, MIN_HOME_DISTANCE.standard,
    (cities, pair) => -homesApart(cities, pair), width, height,
  );
  replacePositions(positions, best?.cities ?? kept);
  return best?.pair ?? chosen;
}

/** How much less even (see startImbalance) a smaller map's starts may become to put its homes farther apart. */
const MAX_ADDED_IMBALANCE = 4;

/**
 * The homes of a smaller map, moving neutral cities where that is needed. The chosen pair is kept when its
 * homes are at least `minDistance` apart. Otherwise this takes the settled pair with the fewest city moves,
 * and of those the most even, as long as the starts become no less even than MAX_ADDED_IMBALANCE allows.
 * Evenness comes before distance (Edward, 2026-12-25): where no pair fits, the chosen pair stays. Changes
 * `positions` in place.
 */
export function settleSmallerHomes(
  tiles: Terrain[], positions: Coord[], chosen: [number, number], layout: CampaignLayout,
  minSpacing: number, minDistance: number, width = MAP_WIDTH, height = MAP_HEIGHT,
): [number, number] {
  const kept = positions.slice();
  giveLoneHomesCompany(tiles, kept, chosen, layout, minSpacing, width, height);
  const limit = startImbalance(kept, chosen) + MAX_ADDED_IMBALANCE;
  const best = homesApart(kept, chosen) >= minDistance ? undefined : bestSettledPair(
    tiles, positions, layout, minSpacing, minDistance,
    (cities, pair) => {
      const imbalance = startImbalance(cities, pair);
      return imbalance <= limit ? imbalance : undefined;
    }, width, height,
  );
  replacePositions(positions, best?.cities ?? kept);
  return best?.pair ?? chosen;
}

/** A land that breaks one of the manual's rules for cities (pp. 58, 63); `land` is its label in `floodSizes`. */
export type CityRuleBreak = {land: number; rule: 'alone' | 'no-port'};

/**
 * The lands that break the manual's rules for cities (pp. 58, 63): a city must have another city on its land
 * unless it stands on a one-square island, and each land with cities needs a port on the main ocean.
 * One-square islands are left out of both.
 */
export function cityRuleBreaks(
  tiles: Terrain[], positions: readonly Coord[], width = MAP_WIDTH, height = MAP_HEIGHT,
): CityRuleBreak[] {
  const {label, sizes} = floodSizes(tiles, width, height, 'land');
  const isPort = mainOceanPortTest(tiles, width, height);
  const citiesOf = new Map<number, Coord[]>();
  for (const p of positions) {
    const land = label[p.y * width + p.x]!;
    if (sizes[land] === 1) continue;
    citiesOf.set(land, [...(citiesOf.get(land) ?? []), p]);
  }
  const breaks: CityRuleBreak[] = [];
  for (const [land, cities] of citiesOf) {
    if (cities.length === 1) breaks.push({land, rule: 'alone'});
    if (!cities.some(isPort)) breaks.push({land, rule: 'no-port'});
  }
  return breaks;
}

/**
 * Moves cities until each land keeps the manual's rules (see cityRuleBreaks). The original also moved cities it
 * did not like (Sprinkle Cities, p. 62); how it chose their new squares is not known, so the choice here is ours.
 * Lone cities are brought together two to an island, those on islands with no room for a second city first, by
 * the shortest move; an odd one joins a land that has several. Then a land without a port moves one city to its
 * shore. The city count and every index stay, and the cities in `fixed` do not move. Changes `positions` in
 * place and returns how many cities ended on another square.
 */
export function validateCities(
  tiles: Terrain[], positions: Coord[], fixed: readonly number[], layout: CampaignLayout,
  minSpacing: number, width = MAP_WIDTH, height = MAP_HEIGHT,
): number {
  if (!cityRuleBreaks(tiles, positions, width, height).length) return 0;
  const before = positions.slice();
  const {label, sizes} = floodSizes(tiles, width, height, 'land');
  const landOf = (p: Coord) => label[p.y * width + p.x]!;
  const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const fitsCity = citySquareTest(tiles, layout, true, width, height);
  const lakeside = lakesideTest(tiles, width, height);
  const squaresOf = new Map<number, Coord[]>(positions.map(p => [landOf(p), []]));
  for (let y = 2; y < height - 2; y++) for (let x = 2; x < width - 2; x++) {
    const p = {x, y};
    const squares = squaresOf.get(landOf(p));
    if (squares && fitsCity(p) && !lakeside(p)) squares.push(p);
  }
  const citiesOn = (land: number) => positions.flatMap((p, i) => (landOf(p) === land ? [i] : []));
  const hasRoom = (land: number) => squaresOf.get(land)!.some(p =>
    positions.every(q => distance(p, q) >= MIN_MOVED_CITY_SPACING));
  /** The legal square of these lands nearest to a city, at the usual spacing or as near to it as they allow. */
  const nearestSquare = (city: number, lands: number[]): Coord | undefined => {
    const squares = lands.flatMap(land => squaresOf.get(land)!).sort((p, q) => p.y - q.y || p.x - q.x);
    for (let spacing = minSpacing; spacing >= MIN_MOVED_CITY_SPACING; spacing--) {
      let best: Coord | undefined;
      for (const p of squares) {
        if (best && distance(p, positions[city]!) >= distance(best, positions[city]!)) continue;
        if (positions.every((q, i) => i === city || distance(p, q) >= spacing)) best = p;
      }
      if (best) return best;
    }
    return undefined;
  };

  // Each move leaves one lone land empty and makes no new one, so this ends.
  const stuck = new Set<number>();
  for (;;) {
    const settled = [...new Set(positions.map(landOf))];
    const lone = settled
      .filter(land => sizes[land]! > 1 && citiesOn(land).length === 1)
      .sort((a, b) => sizes[a]! - sizes[b]! || b - a);
    const movable = lone.filter(land => !stuck.has(land) && !fixed.includes(citiesOn(land)[0]!));
    const from = movable.find(land => !hasRoom(land)) ?? movable[0];
    if (from === undefined) break;
    const city = citiesOn(from)[0]!;
    const square = nearestSquare(city, lone.filter(land => land !== from && hasRoom(land)))
      ?? nearestSquare(city, settled.filter(land => citiesOn(land).length > 1));
    if (square) positions[city] = square;
    else stuck.add(from);
  }
  for (const {land, rule} of cityRuleBreaks(tiles, positions, width, height)) {
    if (rule !== 'no-port') continue;
    moveCityToShore(tiles, positions, citiesOn(land)[0]!, fixed, layout, minSpacing, width, height);
  }
  return positions.filter((p, i) => distance(p, before[i]!) > 0).length;
}

export function placeCampaignCities(
  tiles: Terrain[],
  layout: CampaignLayout,
  seed: number,
  options: {
    cityCount: number;
    minSpacing: number;
    requireOceanPorts?: boolean;
    /** False when the caller chooses the homes itself afterwards (the smaller maps). Default true. */
    settleHomes?: boolean;
    random?: () => number;
    width?: number;
    height?: number;
  },
): {positions: Coord[]; pair: [number, number]} {
  const width = options.width ?? MAP_WIDTH;
  const height = options.height ?? MAP_HEIGHT;
  const random = options.random ?? makeMapRandom(seed ^ 0xC0FFEE);
  const fitsCity = citySquareTest(tiles, layout, !!options.requireOceanPorts, width, height);
  const candidates: Coord[] = [];
  for (let y = 2; y < height - 2; y++) {
    for (let x = 2; x < width - 2; x++) {
      const p = {x, y};
      if (fitsCity(p)) candidates.push(p);
    }
  }
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    const tmp = candidates[i]!;
    candidates[i] = candidates[j]!;
    candidates[j] = tmp;
  }
  const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const positions: Coord[] = [];
  // Checked after the shuffle, so a map with no lakeside pick keeps the cities it always had.
  const lakeside = options.requireOceanPorts ? lakesideTest(tiles, width, height) : () => false;
  for (const p of candidates) {
    if (lakeside(p)) continue;
    if (positions.every(q => distance(p, q) >= options.minSpacing)) positions.push(p);
    if (positions.length === options.cityCount) break;
  }
  if (positions.length < 4) {
    throw new Error(`Insufficient cities: ${layout}/${seed} (${positions.length})`);
  }
  let pair: [number, number] = [0, 1];
  for (let a = 0; a < positions.length; a++) {
    for (let b = a + 1; b < positions.length; b++) {
      if (distance(positions[a]!, positions[b]!) > distance(positions[pair[0]]!, positions[pair[1]]!)) {
        pair = [a, b];
      }
    }
  }
  if (options.requireOceanPorts) pair = oceanConnectedStarts(tiles, positions, pair, options.minSpacing, width, height);
  if (options.requireOceanPorts && (options.settleHomes ?? true)) {
    pair = companionedStarts(tiles, positions, pair, options.minSpacing, width, height);
    pair = settleHomes(tiles, positions, pair, layout, options.minSpacing, width, height);
    validateCities(tiles, positions, pair, layout, options.minSpacing, width, height);
  }
  return {positions, pair};
}

/** The land of a Tiny map fits in this many squares, centred in the full grid; the rest is open sea. */
export const TINY_REGION = {width: 24, height: 16};

/** Where a Tiny map's land can lie, in squares of the full grid. */
export function tinyRegionBounds(): {left: number; top: number; width: number; height: number} {
  return {left: (MAP_WIDTH - TINY_REGION.width) >> 1, top: (MAP_HEIGHT - TINY_REGION.height) >> 1, ...TINY_REGION};
}
const TINY_LAND_SHARE: Record<CampaignLayout, number> = {continents: 0.39, islands: 0.26, archipelago: 0.2};

/**
 * How uneven a pair of starts is about the neutral cities: the gap between the two sides' nearest neutral city,
 * plus twice the difference in how many neutral cities lie nearer to one side than the other. 0 is even.
 * Distances are in squares (a diagonal step counts as one). With only a handful of cities on a Tiny map, one
 * neutral city next to one start decides most games.
 */
export function startImbalance(positions: readonly Coord[], pair: readonly [number, number]): number {
  const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const [a, b] = [positions[pair[0]]!, positions[pair[1]]!];
  const neutral = positions.filter((_, i) => i !== pair[0] && i !== pair[1]);
  if (!neutral.length) return 0;
  const nearest = (home: Coord) => Math.min(...neutral.map(p => distance(home, p)));
  let nearerA = 0, nearerB = 0;
  for (const p of neutral) {
    const da = distance(a, p), db = distance(b, p);
    if (da < db) nearerA++;
    else if (db < da) nearerB++;
  }
  return Math.abs(nearest(a) - nearest(b)) + 2 * Math.abs(nearerA - nearerB);
}

/**
 * Starts for a Tiny map: the most even pair (see startImbalance) among pairs that can reach each other by sea and
 * are at least half as far apart as the farthest such pair; ties go to the pair farther apart. Where any such
 * pair gives each home another city on its land, only those pairs are considered. Falls back to the pair already
 * chosen when no other qualifies.
 */
function fairTinyStarts(
  tiles: Terrain[], positions: Coord[], chosen: [number, number], minSpacing: number,
  width = MAP_WIDTH, height = MAP_HEIGHT,
): [number, number] {
  const distance = (a: Coord, b: Coord) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
  const connected = connectedPairTest(tiles, positions, minSpacing, width, height);
  const usable: Array<{pair: [number, number]; separation: number; imbalance: number}> = [];
  for (let a = 0; a < positions.length; a++) for (let b = a + 1; b < positions.length; b++) {
    const pair: [number, number] = [a, b];
    if (!connected(a, b)) continue;
    usable.push({pair, separation: distance(positions[a]!, positions[b]!), imbalance: startImbalance(positions, pair)});
  }
  if (!usable.length) return chosen;
  // Prefer pairs whose homes each have another city on their land, where the map has any.
  const company = landCompanyTest(tiles, positions, width, height);
  const withCompany = usable.filter(u => company(u.pair));
  const inUse = withCompany.length ? withCompany : usable;
  const widest = Math.max(...inUse.map(u => u.separation));
  const apart = inUse.filter(u => u.separation * 2 >= widest);
  apart.sort((p, q) => p.imbalance - q.imbalance || q.separation - p.separation);
  return apart[0]!.pair;
}

/**
 * The homes of a smaller map whose lands keep the manual's rules for cities (see cityRuleBreaks). A map that
 * keeps them with its first homes is left as it is. Otherwise cities move first, the homes among them, and the
 * homes are chosen again, so that the starts stay as even as the map allows (Edward, 2026-12-28). Settling the
 * new homes can move a city off a land, so the rules are applied once more around them. The first homes stay
 * where the new ones would be closer than `minDistance` and the first are not. Changes `positions` in place.
 */
function settleValidHomes(
  tiles: Terrain[], positions: Coord[], chosen: [number, number], layout: CampaignLayout,
  minSpacing: number, minDistance: number, width = MAP_WIDTH, height = MAP_HEIGHT,
): [number, number] {
  const settle = (from: [number, number]) => settleSmallerHomes(
    tiles, positions, fairTinyStarts(tiles, positions, from, minSpacing, width, height),
    layout, minSpacing, minDistance, width, height,
  );
  const first = settle(chosen);
  if (!cityRuleBreaks(tiles, positions, width, height).length) return first;
  const withFirst = positions.slice();
  validateCities(tiles, positions, [], layout, minSpacing, width, height);
  const pair = settle(first);
  validateCities(tiles, positions, pair, layout, minSpacing, width, height);
  if (homesApart(positions, pair) >= minDistance || homesApart(withFirst, first) < minDistance) return pair;
  validateCities(tiles, withFirst, first, layout, minSpacing, width, height);
  if (cityRuleBreaks(tiles, withFirst, width, height).length) return pair;
  replacePositions(positions, withFirst);
  return first;
}

/**
 * A Tiny map: organic terrain generated for a small region and set in the middle of the usual 100×60 grid.
 * The grid itself does not change, so saves, the classic computer and the interface work as on any map.
 * A lab setting for short games; not an Interstel 2.05 map size.
 */
export function generateTinyCampaign(
  layout: CampaignLayout,
  seed: number,
  cityCount: number,
  minSpacing: number,
): {tiles: Terrain[]; positions: Coord[]; pair: [number, number]} {
  const {width: w, height: h} = TINY_REGION;
  const {left, top} = tinyRegionBounds();
  let failure: unknown = null;
  for (const seedOffset of [0, 9973, 19727, 31469, 40009, 52361]) {
    const field = generateOrganicHeight(layout, (seed + seedOffset) >>> 0 || 1, w, h);
    const inner: number[] = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) inner.push(field[y * w + x]!);
    inner.sort((a, b) => b - a);
    const region = thresholdHeight(field, inner[Math.floor(inner.length * TINY_LAND_SHARE[layout])]!, w, h);
    cleanupTerrain(region, layout, w, h);
    const tiles: Terrain[] = Array.from({length: MAP_WIDTH * MAP_HEIGHT}, () => 'sea');
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) tiles[(y + top) * MAP_WIDTH + x + left] = region[y * w + x]!;
    try {
      const placed = placeCampaignCities(tiles, layout, seed, {cityCount, minSpacing, requireOceanPorts: true, settleHomes: false});
      if (placed.positions.length >= Math.min(cityCount, 4)) {
        const pair = settleValidHomes(tiles, placed.positions, placed.pair, layout, minSpacing, MIN_HOME_DISTANCE.tiny);
        return {tiles, positions: placed.positions, pair};
      }
    } catch (error) {
      failure = error;
    }
  }
  throw failure instanceof Error ? failure : new Error(`Cannot build a tiny map: ${layout}/${seed}`);
}

/** How many squares in from the frame the edge taper of a smaller grid reaches, and how hard it pulls the height down. */
const EDGE_TAPER = {reach: 4, drop: 0.45};

/**
 * Lowers the height near the frame of a smaller grid, so land gathers away from the edge as on a 100×60 map.
 * The radial bias alone is too weak there: on a small grid the land share comes from a quantile, and the
 * noise varies little across so few squares.
 */
function taperEdges(field: Float64Array, width: number, height: number): void {
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    const d = Math.min(x, y, width - 1 - x, height - 1 - y);
    if (d >= EDGE_TAPER.reach) continue;
    const t = (EDGE_TAPER.reach - d) / EDGE_TAPER.reach;
    field[y * width + x]! -= EDGE_TAPER.drop * t * t;
  }
}

/**
 * A whole campaign on a smaller grid (Empirata lab sizes): organic terrain at the grid's own
 * size, land share as on a Tiny map, starts chosen as on a Tiny map.
 */
export function generateSizedCampaign(
  layout: CampaignLayout,
  seed: number,
  cityCount: number,
  minSpacing: number,
  size: MapSize,
): {tiles: Terrain[]; positions: Coord[]; pair: [number, number]} {
  const {width: w, height: h} = MAP_SIZES[size];
  let failure: unknown = null;
  for (const seedOffset of [0, 9973, 19727, 31469, 40009, 52361]) {
    const field = generateOrganicHeight(layout, (seed + seedOffset) >>> 0 || 1, w, h);
    taperEdges(field, w, h);
    const inner: number[] = [];
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) inner.push(field[y * w + x]!);
    inner.sort((a, b) => b - a);
    const tiles = thresholdHeight(field, inner[Math.floor(inner.length * TINY_LAND_SHARE[layout])]!, w, h);
    cleanupTerrain(tiles, layout, w, h);
    joinSeasAtEdge(tiles, w, h);
    try {
      const placed = placeCampaignCities(tiles, layout, seed, {
        cityCount, minSpacing, requireOceanPorts: true, settleHomes: false, width: w, height: h,
      });
      if (placed.positions.length >= Math.min(cityCount, 4)) {
        const pair = settleValidHomes(tiles, placed.positions, placed.pair, layout, minSpacing, MIN_HOME_DISTANCE[size], w, h);
        return {tiles, positions: placed.positions, pair};
      }
    } catch (error) {
      failure = error;
    }
  }
  throw failure instanceof Error ? failure : new Error(`Cannot build a ${size} map: ${layout}/${seed}`);
}

export function resolveMapgenOptions(options: MapgenOptions = {}): {
  algorithm: MapAlgorithm;
  density: CityDensity;
  cityCount: number;
  minSpacing: number;
  requireStartPortOpportunity: boolean;
} {
  const algorithm = options.algorithm ?? 'organic-v1';
  const density = options.density ?? 'sparse';
  const defaults = DENSITY_DEFAULTS[density];
  return {
    algorithm,
    density,
    cityCount: options.cityCount ?? defaults.cityCount,
    minSpacing: options.minSpacing ?? defaults.minSpacing,
    requireStartPortOpportunity: options.requireStartPortOpportunity ?? true,
  };
}

/** ASCII preview for spike / diagnostics (land=# sea=.). */
export function tilesToAscii(tiles: Terrain[], width = MAP_WIDTH, height = MAP_HEIGHT): string {
  const lines: string[] = [];
  for (let y = 0; y < height; y++) {
    let line = '';
    for (let x = 0; x < width; x++) line += tiles[y * width + x] === 'land' ? '#' : '.';
    lines.push(line);
  }
  return lines.join('\n');
}

/** Binary PGM for quick visual diffs without image dependencies. */
export function tilesToPgm(tiles: Terrain[], width = MAP_WIDTH, height = MAP_HEIGHT): string {
  const body: string[] = [`P2`, `${width} ${height}`, `1`];
  for (let y = 0; y < height; y++) {
    const row: string[] = [];
    for (let x = 0; x < width; x++) row.push(tiles[y * width + x] === 'land' ? '1' : '0');
    body.push(row.join(' '));
  }
  return body.join('\n') + '\n';
}

/** Attach cities onto an existing empty campaign shell game. */
export function applyCitiesToGame(
  g: Game,
  positions: Coord[],
  pair: [number, number],
  swap: boolean,
): void {
  g.cities = positions.map((position, i) => ({
    id: `generated-${i}`,
    position,
    owner: i === pair[0] ? (swap ? 'red' : 'blue') : i === pair[1] ? (swap ? 'blue' : 'red') : null,
    production: null,
    progress: 0,
    firstCycle: true,
  }));
}
