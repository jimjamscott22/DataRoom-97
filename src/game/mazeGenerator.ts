import { hash2D, hashFloat, SeededRNG } from './rng';
import {
  CELL_SIZE,
  CellLayout,
  CHUNK_CELLS,
  CHUNK_WORLD_SIZE,
  LightBehavior,
  RoomArchetype,
} from './types';

/**
 * Deterministic border portal openings between chunk (cx, cz) and its neighbors.
 * Because both adjacent chunks query the exact same edge coordinate key,
 * walls and openings across chunk borders ALWAYS match with zero seams or deadlocks.
 */
function getHorizontalEdgePortals(cx: number, edgeZ: number): number[] {
  // Guarantees 1 to 2 open corridor cells along the N/S border of chunk (cx, edgeZ)
  const h = hash2D(cx, edgeZ, 101);
  const primary = h % CHUNK_CELLS;
  const secondary = ((h >>> 4) % (CHUNK_CELLS - 1) + primary + 1) % CHUNK_CELLS;
  // Spawn chunk (0,0) always opens straight ahead along col 1
  if (cx === 0 && (edgeZ === 0 || edgeZ === 1)) {
    return [1, 2];
  }
  return (h & 8) !== 0 ? [primary, secondary] : [primary];
}

function getVerticalEdgePortals(edgeX: number, cz: number): number[] {
  // Guarantees 1 to 2 open corridor cells along the W/E border of chunk (edgeX, cz)
  const h = hash2D(edgeX, cz, 202);
  const primary = h % CHUNK_CELLS;
  const secondary = ((h >>> 4) % (CHUNK_CELLS - 1) + primary + 1) % CHUNK_CELLS;
  if (cz === 0 && (edgeX === 0 || edgeX === 1)) {
    return [1, 2];
  }
  return (h & 8) !== 0 ? [primary, secondary] : [primary];
}

function pickChunkTheme(cx: number, cz: number): RoomArchetype {
  if (cx === 0 && cz === 0) return 'server_aisle';
  const r = hashFloat(cx, cz, 303);
  if (r < 0.42) return 'server_aisle';
  if (r < 0.62) return 'corridor';
  if (r < 0.78) return 'office';
  if (r < 0.91) return 'empty_room';
  return 'utility_hub';
}

function pickLightBehavior(
  rng: SeededRNG,
  archetype: RoomArchetype,
  isSpawnSafe: boolean,
  isDarkZone: boolean,
): LightBehavior {
  if (isSpawnSafe) return 'steady';
  const r = rng.next();
  if (isDarkZone) {
    if (r < 0.56) return 'broken';
    if (r < 0.78) return 'flicker';
    if (r < 0.92) return 'dim';
    return 'steady';
  }
  if (archetype === 'server_aisle') {
    if (r < 0.34) return 'steady';
    if (r < 0.58) return 'flicker';
    if (r < 0.76) return 'dim';
    return 'broken';
  }
  if (archetype === 'empty_room') {
    if (r < 0.44) return 'steady';
    if (r < 0.62) return 'dim';
    if (r < 0.80) return 'flicker';
    return 'broken';
  }
  if (r < 0.38) return 'steady';
  if (r < 0.62) return 'flicker';
  if (r < 0.82) return 'dim';
  return 'broken';
}

/**
 * Generates a deterministic, 100%-connected 4x4 cell layout for chunk (cx, cz).
 * Every cell inside the chunk is reachable from every border portal, guaranteeing
 * endless navigable service corridors, server aisles, and rooms.
 */
export function generateChunkLayout(cx: number, cz: number): CellLayout[][] {
  const rng = new SeededRNG(hash2D(cx, cz, 777));
  const chunkTheme = pickChunkTheme(cx, cz);
  const isDarkZone = !(cx === 0 && cz === 0) && hashFloat(cx, cz, 909) < 0.32;

  const grid: CellLayout[][] = [];

  for (let lx = 0; lx < CHUNK_CELLS; lx++) {
    const col: CellLayout[] = [];
    for (let lz = 0; lz < CHUNK_CELLS; lz++) {
      const worldX = cx * CHUNK_WORLD_SIZE + (lx + 0.5) * CELL_SIZE;
      const worldZ = cz * CHUNK_WORLD_SIZE + (lz + 0.5) * CELL_SIZE;
      const cellSeed = hash2D(cx * CHUNK_CELLS + lx, cz * CHUNK_CELLS + lz, 404);

      col.push({
        localX: lx,
        localZ: lz,
        worldX,
        worldZ,
        archetype: chunkTheme,
        walls: { north: true, south: true, east: true, west: true },
        lightBehavior: 'broken',
        hasMissingCeilingTile: false,
        hasExitSign: false,
        hasVent: false,
        seed: cellSeed,
      });
    }
    grid.push(col);
  }

  // 1. Carve guaranteed internal spanning tree using randomized DFS so all 16 cells are mutually reachable
  const visited: boolean[][] = Array.from({ length: CHUNK_CELLS }, () =>
    Array(CHUNK_CELLS).fill(false),
  );

  const stack: [number, number][] = [[1, 1]];
  visited[1][1] = true;

  const dirs: { dx: number; dz: number; from: keyof CellLayout['walls']; to: keyof CellLayout['walls'] }[] = [
    { dx: 0, dz: -1, from: 'north', to: 'south' },
    { dx: 0, dz: 1, from: 'south', to: 'north' },
    { dx: 1, dz: 0, from: 'east', to: 'west' },
    { dx: -1, dz: 0, from: 'west', to: 'east' },
  ];

  while (stack.length > 0) {
    const [x, z] = stack[stack.length - 1];
    const unvisitedNeighbors = dirs.filter(({ dx, dz }) => {
      const nx = x + dx;
      const nz = z + dz;
      return nx >= 0 && nx < CHUNK_CELLS && nz >= 0 && nz < CHUNK_CELLS && !visited[nx][nz];
    });

    if (unvisitedNeighbors.length === 0) {
      stack.pop();
    } else {
      const chosen = rng.pick(unvisitedNeighbors);
      const nx = x + chosen.dx;
      const nz = z + chosen.dz;
      grid[x][z].walls[chosen.from] = false;
      grid[nx][nz].walls[chosen.to] = false;
      visited[nx][nz] = true;
      stack.push([nx, nz]);
    }
  }

  // 2. Braid loops & open architectural spaces depending on room archetype
  const braidProbability =
    chunkTheme === 'empty_room'
      ? 0.72
      : chunkTheme === 'server_aisle'
      ? 0.48
      : chunkTheme === 'office'
      ? 0.42
      : chunkTheme === 'utility_hub'
      ? 0.55
      : 0.28; // corridors stay tighter & more claustrophobic

  for (let x = 0; x < CHUNK_CELLS; x++) {
    for (let z = 0; z < CHUNK_CELLS; z++) {
      if (x + 1 < CHUNK_CELLS && grid[x][z].walls.east && rng.chance(braidProbability)) {
        grid[x][z].walls.east = false;
        grid[x + 1][z].walls.west = false;
      }
      if (z + 1 < CHUNK_CELLS && grid[x][z].walls.south && rng.chance(braidProbability)) {
        grid[x][z].walls.south = false;
        grid[x][z + 1].walls.north = false;
      }
    }
  }

  // 3. Apply deterministic border portals so chunks seamlessly connect infinitely
  const northPortals = getHorizontalEdgePortals(cx, cz);
  const southPortals = getHorizontalEdgePortals(cx, cz + 1);
  const westPortals = getVerticalEdgePortals(cx, cz);
  const eastPortals = getVerticalEdgePortals(cx + 1, cz);

  for (const colIdx of northPortals) {
    grid[colIdx][0].walls.north = false;
  }
  for (const colIdx of southPortals) {
    grid[colIdx][CHUNK_CELLS - 1].walls.south = false;
  }
  for (const rowIdx of westPortals) {
    grid[0][rowIdx].walls.west = false;
  }
  for (const rowIdx of eastPortals) {
    grid[CHUNK_CELLS - 1][rowIdx].walls.east = false;
  }

  // 4. Special framing for spawn chunk (0, 0): iconic long illuminated server aisle straight down -Z / +Z
  if (cx === 0 && cz === 0) {
    // Open a clean dramatic spine along localX = 1 from z = 0..3
    for (let z = 0; z < CHUNK_CELLS - 1; z++) {
      grid[1][z].walls.south = false;
      grid[1][z + 1].walls.north = false;
    }
    // Open side alcove to an abandoned office at (2, 1) and (2, 2)
    grid[1][1].walls.east = false;
    grid[2][1].walls.west = false;
    grid[2][1].walls.south = false;
    grid[2][2].walls.north = false;
    grid[2][1].archetype = 'office';
    grid[2][2].archetype = 'office';
    grid[0][1].archetype = 'corridor';
    grid[0][2].archetype = 'utility_hub';
  }

  // 5. Assign per-cell micro-archetype variations, lighting states, vents, missing ceiling panels, EXIT signs
  for (let x = 0; x < CHUNK_CELLS; x++) {
    for (let z = 0; z < CHUNK_CELLS; z++) {
      const cell = grid[x][z];
      const cellRng = new SeededRNG(cell.seed);

      // Keep spawn cell (cx=0, cz=0, lx=1, lz=2) clean & legible
      const isSpawnCell = cx === 0 && cz === 0 && x === 1 && z === 2;
      const isSpawnFront = cx === 0 && cz === 0 && x === 1 && z === 1;

      if (!isSpawnCell && !isSpawnFront && !(cx === 0 && cz === 0 && (x === 2 && (z === 1 || z === 2)))) {
        // Subtle variety inside a chunk so rooms bleed naturally into corridors
        const openSides =
          (cell.walls.north ? 0 : 1) +
          (cell.walls.south ? 0 : 1) +
          (cell.walls.east ? 0 : 1) +
          (cell.walls.west ? 0 : 1);

        if (openSides <= 2 && cellRng.chance(0.45)) {
          cell.archetype = 'corridor';
        } else if (chunkTheme === 'server_aisle' && cellRng.chance(0.18)) {
          cell.archetype = 'utility_hub';
        } else if (chunkTheme === 'office' && cellRng.chance(0.25)) {
          cell.archetype = 'empty_room';
        }
      }

      if (isSpawnCell) {
        cell.archetype = 'corridor';
        cell.lightBehavior = 'steady';
      } else if (isSpawnFront) {
        cell.archetype = 'server_aisle';
        cell.lightBehavior = 'flicker';
      } else {
        cell.lightBehavior = pickLightBehavior(cellRng, cell.archetype, false, isDarkZone);
      }

      cell.hasMissingCeilingTile = !isSpawnCell && cellRng.chance(0.18);
      cell.hasVent = cellRng.chance(0.26);

      // Rare glowing red EXIT sign above open doorway
      if (!isSpawnCell && cellRng.chance(0.11)) {
        const openDirs: ('N' | 'S' | 'E' | 'W')[] = [];
        if (!cell.walls.north) openDirs.push('N');
        if (!cell.walls.south) openDirs.push('S');
        if (!cell.walls.east) openDirs.push('E');
        if (!cell.walls.west) openDirs.push('W');
        if (openDirs.length > 0) {
          cell.hasExitSign = true;
          cell.exitSignDir = cellRng.pick(openDirs);
        }
      }
    }
  }

  return grid;
}

export function getSectorCode(cx: number, cz: number): string {
  const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const a = letters[((cx % letters.length) + letters.length) % letters.length];
  const b = letters[(((cz * 3 + cx) % letters.length) + letters.length) % letters.length];
  const num = Math.abs((cx * 17 + cz * 31) % 90) + 10;
  return `${a}${b}-${num}`;
}

export function getArchetypeLabel(archetype: RoomArchetype): string {
  switch (archetype) {
    case 'server_aisle':
      return 'SERVER AISLE';
    case 'corridor':
      return 'SERVICE CORRIDOR';
    case 'office':
      return 'ARCHIVE OFFICE';
    case 'empty_room':
      return 'SUB-FLOOR BAY';
    case 'utility_hub':
      return 'CONDUIT JUNCTION';
  }
}
