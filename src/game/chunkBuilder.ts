import * as THREE from 'three';
import { generateChunkLayout } from './mazeGenerator';
import { hashFloat, SeededRNG } from './rng';
import { ProceduralTextureSet } from './textures';
import {
  AABB,
  AnomalyData,
  AudioSourceData,
  CEILING_HEIGHT,
  CELL_SIZE,
  CHUNK_CELLS,
  CHUNK_WORLD_SIZE,
  ChunkData,
  LightFixtureData,
  WALL_THICKNESS,
} from './types';

export interface SharedChunkAssets {
  geometries: Record<string, THREE.BufferGeometry>;
  materials: Record<string, THREE.Material>;
  dispose: () => void;
}

export function createSharedChunkAssets(textures: ProceduralTextureSet): SharedChunkAssets {
  // Clone repeat settings cleanly for chunk-wide floor & ceiling
  const floorTex = textures.floorColor.clone();
  floorTex.repeat.set(CHUNK_CELLS * 2, CHUNK_CELLS * 2);
  floorTex.needsUpdate = true;

  const floorRough = textures.floorRoughness.clone();
  floorRough.repeat.set(CHUNK_CELLS * 2, CHUNK_CELLS * 2);
  floorRough.needsUpdate = true;

  const ceilTex = textures.ceilingColor.clone();
  ceilTex.repeat.set(CHUNK_CELLS * 2, CHUNK_CELLS * 2);
  ceilTex.needsUpdate = true;

  const geometries: Record<string, THREE.BufferGeometry> = {
    chunkFloor: new THREE.PlaneGeometry(CHUNK_WORLD_SIZE, CHUNK_WORLD_SIZE),
    chunkCeiling: new THREE.PlaneGeometry(CHUNK_WORLD_SIZE, CHUNK_WORLD_SIZE),
    wallNS: new THREE.BoxGeometry(CELL_SIZE + WALL_THICKNESS * 0.5, CEILING_HEIGHT, WALL_THICKNESS),
    wallEW: new THREE.BoxGeometry(WALL_THICKNESS, CEILING_HEIGHT, CELL_SIZE + WALL_THICKNESS * 0.5),
    pillar: new THREE.BoxGeometry(0.46, CEILING_HEIGHT, 0.46),
    pillarCollar: new THREE.BoxGeometry(0.49, 0.24, 0.49),

    // Composite 42U Server Rack parts
    rackBody: new THREE.BoxGeometry(0.84, 2.28, 1.02),
    rackBase: new THREE.BoxGeometry(0.90, 0.08, 1.08),
    rackTopCap: new THREE.BoxGeometry(0.88, 0.07, 1.06),
    rackChimney: new THREE.BoxGeometry(0.42, 0.92, 0.42),
    rackFrontFace: new THREE.PlaneGeometry(0.76, 2.16),
    rackLedStrip: new THREE.BoxGeometry(0.035, 0.025, 0.02),
    rackStatusBar: new THREE.BoxGeometry(0.22, 0.018, 0.02),

    // Fluorescent Ceiling Troffer parts
    trofferFrame: new THREE.BoxGeometry(1.32, 0.08, 0.52),
    trofferTube: new THREE.BoxGeometry(1.18, 0.035, 0.06),

    // Missing ceiling tile dark plenum & HVAC duct
    plenumVoid: new THREE.BoxGeometry(1.12, 0.45, 1.12),
    hvacDuct: new THREE.BoxGeometry(0.55, 0.34, CELL_SIZE),
    ventGrille: new THREE.BoxGeometry(0.76, 0.04, 0.76),

    // Overhead cable tray & cables
    cableTray: new THREE.BoxGeometry(0.52, 0.05, CELL_SIZE),
    cableTrayRail: new THREE.BoxGeometry(0.04, 0.11, CELL_SIZE),
    cableBundleLong: new THREE.CylinderGeometry(0.038, 0.038, CELL_SIZE, 6),
    floorCableRamp: new THREE.BoxGeometry(0.32, 0.045, 2.6),
    floorCableSnake: new THREE.CylinderGeometry(0.028, 0.028, 2.4, 6),

    // Composite Office Desk + CRT Workstation + Swivel Chair
    deskTop: new THREE.BoxGeometry(1.42, 0.06, 0.74),
    deskLeg: new THREE.BoxGeometry(0.055, 0.72, 0.66),
    deskDrawer: new THREE.BoxGeometry(0.42, 0.56, 0.64),
    crtBody: new THREE.BoxGeometry(0.42, 0.36, 0.38),
    crtNeck: new THREE.BoxGeometry(0.28, 0.24, 0.16),
    crtStand: new THREE.BoxGeometry(0.26, 0.06, 0.24),
    crtScreen: new THREE.PlaneGeometry(0.33, 0.25),
    keyboard: new THREE.BoxGeometry(0.42, 0.03, 0.16),
    chairSeat: new THREE.BoxGeometry(0.46, 0.07, 0.44),
    chairBack: new THREE.BoxGeometry(0.44, 0.46, 0.06),
    chairStem: new THREE.CylinderGeometry(0.03, 0.035, 0.42, 6),
    chairBase: new THREE.CylinderGeometry(0.28, 0.30, 0.05, 5),

    // Filing Cabinet & Archive Boxes
    cabinetBody: new THREE.BoxGeometry(0.52, 1.38, 0.62),
    cabinetHandle: new THREE.BoxGeometry(0.18, 0.03, 0.03),
    archiveBox: new THREE.BoxGeometry(0.44, 0.32, 0.38),
    archiveLid: new THREE.BoxGeometry(0.46, 0.05, 0.40),

    // Wall Electrical Panel & EXIT Sign
    breakerBox: new THREE.BoxGeometry(0.56, 0.78, 0.18),
    exitSignBody: new THREE.BoxGeometry(0.54, 0.22, 0.07),
    exitSignFace: new THREE.PlaneGeometry(0.50, 0.18),

    // Rare distant silhouette anomaly (low-poly liminal figure)
    anomTorso: new THREE.BoxGeometry(0.44, 0.78, 0.22),
    anomHead: new THREE.BoxGeometry(0.22, 0.26, 0.22),
    anomLeg: new THREE.BoxGeometry(0.16, 0.92, 0.18),
  };

  const materials: Record<string, THREE.Material> = {
    floor: new THREE.MeshStandardMaterial({
      map: floorTex,
      roughnessMap: floorRough,
      roughness: 0.78,
      metalness: 0.18,
    }),
    ceiling: new THREE.MeshStandardMaterial({
      map: ceilTex,
      roughness: 0.92,
      metalness: 0.05,
    }),
    wall: new THREE.MeshStandardMaterial({
      map: textures.wallColor,
      roughnessMap: textures.wallRoughness,
      roughness: 0.88,
      metalness: 0.08,
    }),
    concrete: new THREE.MeshStandardMaterial({
      color: 0x3b403f,
      roughness: 0.94,
      metalness: 0.04,
    }),
    hazardStripe: new THREE.MeshStandardMaterial({
      map: textures.hazardStripeColor,
      roughness: 0.7,
      metalness: 0.1,
    }),
    rackSteel: new THREE.MeshStandardMaterial({
      map: textures.rackSideColor,
      roughness: 0.48,
      metalness: 0.62,
    }),
    rackFront: new THREE.MeshStandardMaterial({
      map: textures.rackFrontColor,
      roughness: 0.55,
      metalness: 0.52,
    }),
    darkMetal: new THREE.MeshStandardMaterial({
      color: 0x1a2026,
      roughness: 0.42,
      metalness: 0.72,
    }),
    galvanized: new THREE.MeshStandardMaterial({
      color: 0x566069,
      roughness: 0.36,
      metalness: 0.78,
    }),
    cableBlue: new THREE.MeshStandardMaterial({
      color: 0x1d4b7a,
      roughness: 0.62,
      metalness: 0.08,
    }),
    cableYellow: new THREE.MeshStandardMaterial({
      color: 0x9e7a18,
      roughness: 0.62,
      metalness: 0.08,
    }),
    cableBlack: new THREE.MeshStandardMaterial({
      color: 0x111417,
      roughness: 0.74,
      metalness: 0.05,
    }),
    deskTop: new THREE.MeshStandardMaterial({
      color: 0x5d574a,
      roughness: 0.76,
      metalness: 0.06,
    }),
    beigePlastic: new THREE.MeshStandardMaterial({
      color: 0x8d8774,
      roughness: 0.64,
      metalness: 0.08,
    }),
    crtScreenOn: new THREE.MeshStandardMaterial({
      map: textures.crtScreenColor,
      emissive: new THREE.Color(0x1db954),
      emissiveMap: textures.crtScreenColor,
      emissiveIntensity: 1.45,
      roughness: 0.22,
      metalness: 0.1,
    }),
    crtScreenOff: new THREE.MeshStandardMaterial({
      color: 0x101714,
      roughness: 0.18,
      metalness: 0.35,
    }),
    chairFabric: new THREE.MeshStandardMaterial({
      color: 0x262e36,
      roughness: 0.92,
      metalness: 0.02,
    }),
    cabinetMetal: new THREE.MeshStandardMaterial({
      color: 0x4b5356,
      roughness: 0.44,
      metalness: 0.55,
    }),
    cardboard: new THREE.MeshStandardMaterial({
      color: 0x6f5a40,
      roughness: 0.94,
      metalness: 0.0,
    }),
    trofferHousing: new THREE.MeshStandardMaterial({
      color: 0x2a3034,
      roughness: 0.45,
      metalness: 0.65,
    }),
    tubeBroken: new THREE.MeshStandardMaterial({
      color: 0x23282a,
      roughness: 0.3,
      metalness: 0.15,
    }),
    plenumBlack: new THREE.MeshStandardMaterial({
      color: 0x050709,
      roughness: 0.95,
      metalness: 0.05,
      side: THREE.BackSide,
    }),
    exitSignEmissive: new THREE.MeshStandardMaterial({
      map: textures.exitSignColor,
      emissive: new THREE.Color(0xd92626),
      emissiveMap: textures.exitSignColor,
      emissiveIntensity: 1.75,
      roughness: 0.35,
    }),
    anomalySilhouette: new THREE.MeshStandardMaterial({
      color: 0x050709,
      roughness: 0.96,
      metalness: 0.0,
    }),
  };

  return {
    geometries,
    materials,
    dispose: () => {
      floorTex.dispose();
      floorRough.dispose();
      ceilTex.dispose();
      Object.values(geometries).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    },
  };
}

function addBoxCollider(colliders: AABB[], cx: number, cz: number, halfW: number, halfD: number): void {
  colliders.push({
    minX: cx - halfW,
    maxX: cx + halfW,
    minZ: cz - halfD,
    maxZ: cz + halfD,
  });
}

/**
 * Builds a composite 42U Server Rack (6+ distinct structural parts + multi-color LED array)
 */
function createServerRack(
  assets: SharedChunkAssets,
  rng: SeededRNG,
  chunkLedMaterials: ChunkData['ledMaterials'],
  disposables: { dispose: () => void }[],
): THREE.Group {
  const g = new THREE.Group();

  // Base leveling plinth
  const base = new THREE.Mesh(assets.geometries.rackBase, assets.materials.darkMetal);
  base.position.y = 0.04;
  g.add(base);

  // Main steel cabinet
  const body = new THREE.Mesh(assets.geometries.rackBody, assets.materials.rackSteel);
  body.position.y = 0.08 + 1.14;
  g.add(body);

  // Top cap
  const topCap = new THREE.Mesh(assets.geometries.rackTopCap, assets.materials.darkMetal);
  topCap.position.y = 0.08 + 2.28 + 0.035;
  g.add(topCap);

  // Top exhaust / cable chimney reaching toward overhead trays
  const chimney = new THREE.Mesh(assets.geometries.rackChimney, assets.materials.galvanized);
  chimney.position.y = 0.08 + 2.28 + 0.07 + 0.46;
  g.add(chimney);

  // Front perforated 42U face (+Z) and back face (-Z)
  const front = new THREE.Mesh(assets.geometries.rackFrontFace, assets.materials.rackFront);
  front.position.set(0, 1.22, 0.515);
  g.add(front);

  const back = new THREE.Mesh(assets.geometries.rackFrontFace, assets.materials.rackFront);
  back.position.set(0, 1.22, -0.515);
  back.rotation.y = Math.PI;
  g.add(back);

  // Glowing Green, Blue, Red, Amber LEDs on the front face
  const ledPalette = [0x22e564, 0x22e564, 0x38bdf8, 0xef4444, 0xf59e0b];
  const ledCount = rng.int(4, 7);

  for (let i = 0; i < ledCount; i++) {
    const colorHex = rng.pick(ledPalette);
    const col = new THREE.Color(colorHex);
    const ledMat = new THREE.MeshStandardMaterial({
      color: col,
      emissive: col,
      emissiveIntensity: 2.2,
      roughness: 0.25,
    });
    disposables.push(ledMat);

    const isWideBar = i === 0 && rng.chance(0.45);
    const ledMesh = new THREE.Mesh(
      isWideBar ? assets.geometries.rackStatusBar : assets.geometries.rackLedStrip,
      ledMat,
    );
    const yPos = 0.36 + (i / ledCount) * 1.78 + rng.range(-0.04, 0.04);
    const xPos = isWideBar ? rng.range(-0.14, 0.14) : rng.range(0.18, 0.32) * (rng.chance(0.25) ? -1 : 1);
    ledMesh.position.set(xPos, yPos, 0.525);
    g.add(ledMesh);

    const modeRoll = rng.next();
    const mode =
      colorHex === 0xef4444
        ? 'blink'
        : modeRoll < 0.42
        ? 'flicker'
        : modeRoll < 0.74
        ? 'blink'
        : modeRoll < 0.9
        ? 'steady'
        : 'pulse';

    chunkLedMaterials.push({
      material: ledMat,
      baseColor: col,
      phase: rng.range(0, Math.PI * 2),
      speed: rng.range(1.6, 8.5),
      mode,
    });
  }

  return g;
}

/**
 * Builds a composite Abandoned Office Desk + 1997 CRT Monitor + Keyboard + Swivel Chair
 */
function createOfficeWorkstation(
  assets: SharedChunkAssets,
  rng: SeededRNG,
  screenActive: boolean,
): THREE.Group {
  const g = new THREE.Group();

  // Desk top
  const top = new THREE.Mesh(assets.geometries.deskTop, assets.materials.deskTop);
  top.position.y = 0.75;
  g.add(top);

  // Left steel leg panel
  const legL = new THREE.Mesh(assets.geometries.deskLeg, assets.materials.darkMetal);
  legL.position.set(-0.66, 0.36, 0);
  g.add(legL);

  // Right drawer pedestal
  const drawers = new THREE.Mesh(assets.geometries.deskDrawer, assets.materials.cabinetMetal);
  drawers.position.set(0.46, 0.30, 0);
  g.add(drawers);

  // Vintage CRT Monitor
  const crtGroup = new THREE.Group();
  crtGroup.position.set(-0.18, 0.78, -0.10);
  crtGroup.rotation.y = rng.range(-0.22, 0.22);

  const stand = new THREE.Mesh(assets.geometries.crtStand, assets.materials.beigePlastic);
  stand.position.y = 0.03;
  crtGroup.add(stand);

  const crtBody = new THREE.Mesh(assets.geometries.crtBody, assets.materials.beigePlastic);
  crtBody.position.y = 0.24;
  crtGroup.add(crtBody);

  const crtNeck = new THREE.Mesh(assets.geometries.crtNeck, assets.materials.beigePlastic);
  crtNeck.position.set(0, 0.24, -0.24);
  crtGroup.add(crtNeck);

  const screen = new THREE.Mesh(
    assets.geometries.crtScreen,
    screenActive ? assets.materials.crtScreenOn : assets.materials.crtScreenOff,
  );
  screen.position.set(0, 0.24, 0.194);
  crtGroup.add(screen);
  g.add(crtGroup);

  // Keyboard
  const kb = new THREE.Mesh(assets.geometries.keyboard, assets.materials.beigePlastic);
  kb.position.set(-0.14, 0.795, 0.20);
  kb.rotation.y = rng.range(-0.08, 0.08);
  g.add(kb);

  // Swivel office chair (angled slightly as if abandoned mid-shift)
  const chair = new THREE.Group();
  chair.position.set(-0.15 + rng.range(-0.16, 0.18), 0, 0.72 + rng.range(-0.05, 0.16));
  chair.rotation.y = Math.PI + rng.range(-0.75, 0.75);

  const cBase = new THREE.Mesh(assets.geometries.chairBase, assets.materials.darkMetal);
  cBase.position.y = 0.04;
  chair.add(cBase);

  const cStem = new THREE.Mesh(assets.geometries.chairStem, assets.materials.darkMetal);
  cStem.position.y = 0.26;
  chair.add(cStem);

  const cSeat = new THREE.Mesh(assets.geometries.chairSeat, assets.materials.chairFabric);
  cSeat.position.y = 0.47;
  chair.add(cSeat);

  const cBack = new THREE.Mesh(assets.geometries.chairBack, assets.materials.chairFabric);
  cBack.position.set(0, 0.72, -0.20);
  chair.add(cBack);
  g.add(chair);

  return g;
}

/**
 * Builds a composite Steel Filing Cabinet + optional stacked Cardboard Archive Box
 */
function createFilingCabinet(assets: SharedChunkAssets, rng: SeededRNG): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(assets.geometries.cabinetBody, assets.materials.cabinetMetal);
  body.position.y = 0.69;
  g.add(body);

  for (let d = 0; d < 4; d++) {
    const handle = new THREE.Mesh(assets.geometries.cabinetHandle, assets.materials.galvanized);
    handle.position.set(0, 0.24 + d * 0.31, 0.32);
    g.add(handle);
  }

  if (rng.chance(0.55)) {
    const box = new THREE.Mesh(assets.geometries.archiveBox, assets.materials.cardboard);
    box.position.set(0, 1.38 + 0.16, 0);
    box.rotation.y = rng.range(-0.25, 0.25);
    g.add(box);
    const lid = new THREE.Mesh(assets.geometries.archiveLid, assets.materials.cardboard);
    lid.position.set(0, 1.38 + 0.33, 0);
    lid.rotation.y = box.rotation.y;
    g.add(lid);
  }

  return g;
}

/**
 * Builds a rare distant silhouette anomaly (tall dark static figure under a corridor light)
 */
function createSilhouetteAnomaly(assets: SharedChunkAssets): THREE.Group {
  const g = new THREE.Group();
  const legL = new THREE.Mesh(assets.geometries.anomLeg, assets.materials.anomalySilhouette);
  legL.position.set(-0.11, 0.46, 0);
  g.add(legL);

  const legR = new THREE.Mesh(assets.geometries.anomLeg, assets.materials.anomalySilhouette);
  legR.position.set(0.11, 0.46, 0);
  g.add(legR);

  const torso = new THREE.Mesh(assets.geometries.anomTorso, assets.materials.anomalySilhouette);
  torso.position.set(0, 1.30, 0);
  g.add(torso);

  const head = new THREE.Mesh(assets.geometries.anomHead, assets.materials.anomalySilhouette);
  head.position.set(0, 1.84, 0);
  g.add(head);

  return g;
}

/**
 * Builds the complete Three.js scene graph, collision AABBs, light fixtures, audio sources,
 * and subtle anomalies for chunk (cx, cz).
 */
export function buildChunk(
  cx: number,
  cz: number,
  assets: SharedChunkAssets,
): ChunkData {
  const key = `${cx},${cz}`;
  const group = new THREE.Group();
  group.name = `chunk_${key}`;

  const colliders: AABB[] = [];
  const lights: LightFixtureData[] = [];
  const audioSources: AudioSourceData[] = [];
  const ledMaterials: ChunkData['ledMaterials'] = [];
  const anomalies: AnomalyData[] = [];
  const disposables: { dispose: () => void }[] = [];

  const layout = generateChunkLayout(cx, cz);

  const chunkOriginX = cx * CHUNK_WORLD_SIZE;
  const chunkOriginZ = cz * CHUNK_WORLD_SIZE;
  const chunkCenterX = chunkOriginX + CHUNK_WORLD_SIZE * 0.5;
  const chunkCenterZ = chunkOriginZ + CHUNK_WORLD_SIZE * 0.5;

  // 1. Chunk Raised Floor
  const floor = new THREE.Mesh(assets.geometries.chunkFloor, assets.materials.floor);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(chunkCenterX, 0, chunkCenterZ);
  floor.receiveShadow = true;
  group.add(floor);

  // 2. Chunk Drop Ceiling
  const ceiling = new THREE.Mesh(assets.geometries.chunkCeiling, assets.materials.ceiling);
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(chunkCenterX, CEILING_HEIGHT, chunkCenterZ);
  group.add(ceiling);

  // 3. Per-cell walls, ceiling lights, cable trays, server racks, furniture, vents, and anomalies
  const halfCell = CELL_SIZE * 0.5;

  for (let lx = 0; lx < CHUNK_CELLS; lx++) {
    for (let lz = 0; lz < CHUNK_CELLS; lz++) {
      const cell = layout[lx][lz];
      const rng = new SeededRNG(cell.seed);
      const wx = cell.worldX;
      const wz = cell.worldZ;

      const isSpawnCell = cx === 0 && cz === 0 && lx === 1 && lz === 2;

      // --- WALLS ---
      // Draw north & west walls for every cell, plus south wall on lz === CHUNK_CELLS-1
      // and east wall on lx === CHUNK_CELLS-1 only when solid (no double-drawn internal walls)
      if (cell.walls.north) {
        const wall = new THREE.Mesh(assets.geometries.wallNS, assets.materials.wall);
        wall.position.set(wx, CEILING_HEIGHT * 0.5, wz - halfCell);
        group.add(wall);
        addBoxCollider(colliders, wx, wz - halfCell, halfCell + WALL_THICKNESS * 0.3, WALL_THICKNESS * 0.55);
      }
      if (cell.walls.west) {
        const wall = new THREE.Mesh(assets.geometries.wallEW, assets.materials.wall);
        wall.position.set(wx - halfCell, CEILING_HEIGHT * 0.5, wz);
        group.add(wall);
        addBoxCollider(colliders, wx - halfCell, wz, WALL_THICKNESS * 0.55, halfCell + WALL_THICKNESS * 0.3);
      }
      if (lz === CHUNK_CELLS - 1 && cell.walls.south) {
        const wall = new THREE.Mesh(assets.geometries.wallNS, assets.materials.wall);
        wall.position.set(wx, CEILING_HEIGHT * 0.5, wz + halfCell);
        group.add(wall);
        addBoxCollider(colliders, wx, wz + halfCell, halfCell + WALL_THICKNESS * 0.3, WALL_THICKNESS * 0.55);
      }
      if (lx === CHUNK_CELLS - 1 && cell.walls.east) {
        const wall = new THREE.Mesh(assets.geometries.wallEW, assets.materials.wall);
        wall.position.set(wx + halfCell, CEILING_HEIGHT * 0.5, wz);
        group.add(wall);
        addBoxCollider(colliders, wx + halfCell, wz, WALL_THICKNESS * 0.55, halfCell + WALL_THICKNESS * 0.3);
      }

      // --- CEILING FLUORESCENT FIXTURE ---
      const troffer = new THREE.Group();
      troffer.position.set(wx, CEILING_HEIGHT - 0.04, wz);
      if (rng.chance(0.5)) troffer.rotation.y = Math.PI * 0.5;

      const housing = new THREE.Mesh(assets.geometries.trofferFrame, assets.materials.trofferHousing);
      troffer.add(housing);

      // Color temperature variation: sickly pale yellow-green vs sterile cold blue-white
      const lightColorHex =
        cell.lightBehavior === 'dim'
          ? 0xd8a86a
          : rng.chance(0.55)
          ? 0xcbe5d8
          : 0xd6e6ff;

      let tubeMat: THREE.MeshStandardMaterial;
      if (cell.lightBehavior === 'broken') {
        tubeMat = assets.materials.tubeBroken as THREE.MeshStandardMaterial;
      } else {
        tubeMat = new THREE.MeshStandardMaterial({
          color: new THREE.Color(lightColorHex),
          emissive: new THREE.Color(lightColorHex),
          emissiveIntensity: cell.lightBehavior === 'dim' ? 0.55 : 1.7,
          roughness: 0.25,
        });
        disposables.push(tubeMat);
      }

      const tubeA = new THREE.Mesh(assets.geometries.trofferTube, tubeMat);
      tubeA.position.set(0, -0.035, -0.10);
      troffer.add(tubeA);

      const tubeB = new THREE.Mesh(assets.geometries.trofferTube, tubeMat);
      tubeB.position.set(0, -0.035, 0.10);
      troffer.add(tubeB);
      group.add(troffer);

      if (cell.lightBehavior !== 'broken') {
        const baseIntensity =
          cell.lightBehavior === 'steady'
            ? 7.8
            : cell.lightBehavior === 'flicker'
            ? 7.2
            : 2.8;

        const fixture: LightFixtureData = {
          id: `${key}_${lx}_${lz}`,
          x: wx,
          y: CEILING_HEIGHT - 0.35,
          z: wz,
          behavior: cell.lightBehavior,
          color: lightColorHex,
          baseIntensity,
          phase: rng.range(0, 100),
          flickerSpeed: rng.range(4.0, 14.0),
          tubeMesh: tubeA,
          tubeMaterial: tubeMat,
          currentIntensity: 1,
        };
        lights.push(fixture);

        audioSources.push({
          x: wx,
          y: CEILING_HEIGHT - 0.2,
          z: wz,
          type: 'fluorescent',
          intensity: cell.lightBehavior === 'flicker' ? 1.25 : 0.72,
          fixtureRef: fixture,
        });
      }

      // --- MISSING CEILING TILE & EXPOSED HVAC DUCT ---
      if (cell.hasMissingCeilingTile) {
        const ox = rng.range(-1.1, 1.1);
        const oz = rng.range(-1.1, 1.1);
        const plenum = new THREE.Mesh(assets.geometries.plenumVoid, assets.materials.plenumBlack);
        plenum.position.set(wx + ox, CEILING_HEIGHT + 0.19, wz + oz);
        group.add(plenum);
      }

      if (cell.hasVent) {
        const vent = new THREE.Mesh(assets.geometries.ventGrille, assets.materials.galvanized);
        vent.position.set(wx + 1.15, CEILING_HEIGHT - 0.02, wz - 1.15);
        group.add(vent);
        audioSources.push({
          x: wx + 1.15,
          y: CEILING_HEIGHT - 0.1,
          z: wz - 1.15,
          type: 'vent',
          intensity: 0.9,
        });
      }

      // --- OVERHEAD CABLE TRAYS ALONG OPEN CORRIDORS ---
      if (cell.archetype === 'server_aisle' || cell.archetype === 'corridor' || cell.archetype === 'utility_hub') {
        const runNS = !cell.walls.north || !cell.walls.south;
        const trayGroup = new THREE.Group();
        trayGroup.position.set(wx, CEILING_HEIGHT - 0.38, wz);
        if (!runNS) trayGroup.rotation.y = Math.PI * 0.5;

        const trayBase = new THREE.Mesh(assets.geometries.cableTray, assets.materials.galvanized);
        trayGroup.add(trayBase);

        const railL = new THREE.Mesh(assets.geometries.cableTrayRail, assets.materials.galvanized);
        railL.position.set(-0.24, 0.05, 0);
        trayGroup.add(railL);
        const railR = new THREE.Mesh(assets.geometries.cableTrayRail, assets.materials.galvanized);
        railR.position.set(0.24, 0.05, 0);
        trayGroup.add(railR);

        // Thick blue & yellow data cable bundles inside tray
        const c1 = new THREE.Mesh(assets.geometries.cableBundleLong, assets.materials.cableBlue);
        c1.rotation.x = Math.PI * 0.5;
        c1.position.set(-0.10, 0.055, 0);
        trayGroup.add(c1);

        const c2 = new THREE.Mesh(assets.geometries.cableBundleLong, assets.materials.cableYellow);
        c2.rotation.x = Math.PI * 0.5;
        c2.position.set(0.08, 0.055, 0);
        trayGroup.add(c2);

        group.add(trayGroup);
      }

      // --- RED GLOWING EXIT SIGN ABOVE OPEN PORTAL ---
      if (cell.hasExitSign && cell.exitSignDir) {
        const sign = new THREE.Group();
        const body = new THREE.Mesh(assets.geometries.exitSignBody, assets.materials.darkMetal);
        sign.add(body);
        const faceF = new THREE.Mesh(assets.geometries.exitSignFace, assets.materials.exitSignEmissive);
        faceF.position.z = 0.038;
        sign.add(faceF);
        const faceB = new THREE.Mesh(assets.geometries.exitSignFace, assets.materials.exitSignEmissive);
        faceB.position.z = -0.038;
        faceB.rotation.y = Math.PI;
        sign.add(faceB);

        const offset = halfCell - 0.25;
        if (cell.exitSignDir === 'N') {
          sign.position.set(wx, CEILING_HEIGHT - 0.36, wz - offset);
        } else if (cell.exitSignDir === 'S') {
          sign.position.set(wx, CEILING_HEIGHT - 0.36, wz + offset);
        } else if (cell.exitSignDir === 'E') {
          sign.position.set(wx + offset, CEILING_HEIGHT - 0.36, wz);
          sign.rotation.y = Math.PI * 0.5;
        } else {
          sign.position.set(wx - offset, CEILING_HEIGHT - 0.36, wz);
          sign.rotation.y = Math.PI * 0.5;
        }
        group.add(sign);
      }

      // Skip floor props on exact spawn cell so player spawns unobstructed
      if (isSpawnCell) continue;

      // --- ARCHETYPE-SPECIFIC PROPS & COLLISION-SAFE LAYOUTS ---
      if (cell.archetype === 'server_aisle') {
        // Place server racks cleanly against solid walls OR flanking an aisle with >= 1.8m clear walkway!
        const placedPositions: { x: number; z: number; rotY: number }[] = [];

        if (cell.walls.west) {
          placedPositions.push({ x: wx - halfCell + 0.72, z: wz - 0.85, rotY: Math.PI * 0.5 });
          placedPositions.push({ x: wx - halfCell + 0.72, z: wz + 0.85, rotY: Math.PI * 0.5 });
        }
        if (cell.walls.east) {
          placedPositions.push({ x: wx + halfCell - 0.72, z: wz - 0.85, rotY: -Math.PI * 0.5 });
          placedPositions.push({ x: wx + halfCell - 0.72, z: wz + 0.85, rotY: -Math.PI * 0.5 });
        }
        if (placedPositions.length === 0 && cell.walls.north) {
          placedPositions.push({ x: wx - 0.9, z: wz - halfCell + 0.72, rotY: 0 });
          placedPositions.push({ x: wx + 0.9, z: wz - halfCell + 0.72, rotY: 0 });
        }
        if (placedPositions.length === 0 && cell.walls.south) {
          placedPositions.push({ x: wx - 0.9, z: wz + halfCell - 0.72, rotY: Math.PI });
          placedPositions.push({ x: wx + 0.9, z: wz + halfCell - 0.72, rotY: Math.PI });
        }
        // Open room center island rack (leaves >= 1.75m clear walkway on ALL 4 sides!)
        if (placedPositions.length === 0 && rng.chance(0.75)) {
          placedPositions.push({ x: wx, z: wz, rotY: rng.chance(0.5) ? 0 : Math.PI * 0.5 });
        }

        for (const p of placedPositions) {
          const rack = createServerRack(assets, rng, ledMaterials, disposables);
          rack.position.set(p.x, 0, p.z);
          rack.rotation.y = p.rotY;
          group.add(rack);

          const isRotated = Math.abs(Math.sin(p.rotY)) > 0.5;
          addBoxCollider(colliders, p.x, p.z, isRotated ? 0.56 : 0.46, isRotated ? 0.46 : 0.56);
        }

        if (placedPositions.length > 0) {
          audioSources.push({
            x: wx,
            y: 1.4,
            z: wz,
            type: 'server_rack',
            intensity: Math.min(1.6, 0.65 + placedPositions.length * 0.28),
          });
        }

        // Occasional low floor cable ramp (walkable, no blocking collider)
        if (rng.chance(0.35)) {
          const ramp = new THREE.Mesh(assets.geometries.floorCableRamp, assets.materials.cableBlack);
          ramp.position.set(wx + rng.range(-0.35, 0.35), 0.022, wz);
          ramp.rotation.y = rng.chance(0.5) ? 0 : Math.PI * 0.5;
          group.add(ramp);
        }
      } else if (cell.archetype === 'office') {
        // Place abandoned desk against an available solid wall, or cleanly offset in room corner
        let deskPlaced = false;
        const screenOn = rng.chance(0.36);

        if (cell.walls.north) {
          const ws = createOfficeWorkstation(assets, rng, screenOn);
          ws.position.set(wx + 0.15, 0, wz - halfCell + 0.62);
          group.add(ws);
          addBoxCollider(colliders, wx + 0.15, wz - halfCell + 0.62, 0.74, 0.44);
          deskPlaced = true;
        } else if (cell.walls.east) {
          const ws = createOfficeWorkstation(assets, rng, screenOn);
          ws.position.set(wx + halfCell - 0.62, 0, wz);
          ws.rotation.y = -Math.PI * 0.5;
          group.add(ws);
          addBoxCollider(colliders, wx + halfCell - 0.62, wz, 0.44, 0.74);
          deskPlaced = true;
        } else if (cell.walls.west) {
          const ws = createOfficeWorkstation(assets, rng, screenOn);
          ws.position.set(wx - halfCell + 0.62, 0, wz);
          ws.rotation.y = Math.PI * 0.5;
          group.add(ws);
          addBoxCollider(colliders, wx - halfCell + 0.62, wz, 0.44, 0.74);
          deskPlaced = true;
        } else if (cell.walls.south) {
          const ws = createOfficeWorkstation(assets, rng, screenOn);
          ws.position.set(wx, 0, wz + halfCell - 0.62);
          ws.rotation.y = Math.PI;
          group.add(ws);
          addBoxCollider(colliders, wx, wz + halfCell - 0.62, 0.74, 0.44);
          deskPlaced = true;
        }

        // Filing cabinet in opposite wall corner if solid
        if (cell.walls.south && deskPlaced && !cell.walls.east) {
          const cab = createFilingCabinet(assets, rng);
          cab.position.set(wx - 1.15, 0, wz + halfCell - 0.52);
          cab.rotation.y = Math.PI;
          group.add(cab);
          addBoxCollider(colliders, wx - 1.15, wz + halfCell - 0.52, 0.30, 0.36);
        } else if (!deskPlaced && rng.chance(0.55)) {
          // Freestanding abandoned CRT workstation in center of office bay
          const ws = createOfficeWorkstation(assets, rng, screenOn);
          ws.position.set(wx, 0, wz);
          ws.rotation.y = rng.pick([0, Math.PI * 0.5, Math.PI, -Math.PI * 0.5]);
          group.add(ws);
          addBoxCollider(colliders, wx, wz, 0.72, 0.52);
        }

        if (screenOn) {
          audioSources.push({
            x: wx,
            y: 1.1,
            z: wz,
            type: 'electrical',
            intensity: 0.6,
          });
        }
      } else if (cell.archetype === 'utility_hub') {
        // Structural concrete column with hazard collar in center (leaves > 1.8m clearance all around)
        if (rng.chance(0.65)) {
          const pillar = new THREE.Mesh(assets.geometries.pillar, assets.materials.concrete);
          pillar.position.set(wx, CEILING_HEIGHT * 0.5, wz);
          group.add(pillar);

          const collar = new THREE.Mesh(assets.geometries.pillarCollar, assets.materials.hazardStripe);
          collar.position.set(wx, 1.15, wz);
          group.add(collar);

          addBoxCollider(colliders, wx, wz, 0.28, 0.28);
        }

        // Wall-mounted electrical breaker cabinet
        if (cell.walls.north || cell.walls.west) {
          const panel = new THREE.Mesh(assets.geometries.breakerBox, assets.materials.cabinetMetal);
          if (cell.walls.north) {
            panel.position.set(wx + 0.85, 1.55, wz - halfCell + 0.22);
          } else {
            panel.position.set(wx - halfCell + 0.22, 1.55, wz + 0.85);
            panel.rotation.y = Math.PI * 0.5;
          }
          group.add(panel);
          audioSources.push({
            x: panel.position.x,
            y: 1.5,
            z: panel.position.z,
            type: 'electrical',
            intensity: 1.15,
          });
        }

        // Exposed overhead HVAC trunk duct
        const duct = new THREE.Mesh(assets.geometries.hvacDuct, assets.materials.galvanized);
        duct.position.set(wx - 1.1, CEILING_HEIGHT - 0.24, wz);
        group.add(duct);
      } else if (cell.archetype === 'corridor') {
        // Snaking floor cables along corridor walls (unobtrusive, eerie decay)
        if (rng.chance(0.5)) {
          const cable = new THREE.Mesh(
            assets.geometries.floorCableSnake,
            rng.chance(0.5) ? assets.materials.cableBlack : assets.materials.cableBlue,
          );
          cable.rotation.x = Math.PI * 0.5;
          cable.rotation.z = rng.range(-0.18, 0.18);
          cable.position.set(wx + (rng.chance(0.5) ? -1.55 : 1.55), 0.03, wz);
          group.add(cable);
        }
        // Occasional lone archive box tucked against a solid wall
        if (cell.walls.west && rng.chance(0.28)) {
          const box = new THREE.Mesh(assets.geometries.archiveBox, assets.materials.cardboard);
          box.position.set(wx - halfCell + 0.44, 0.16, wz + 0.9);
          box.rotation.y = rng.range(-0.3, 0.3);
          group.add(box);
          addBoxCollider(colliders, wx - halfCell + 0.44, wz + 0.9, 0.26, 0.24);
        }
      } else if (cell.archetype === 'empty_room') {
        // Liminal empty room: mostly unsettling open space with rare solitary object
        if (rng.chance(0.18)) {
          // Lone swivel chair facing a wall
          const chair = new THREE.Group();
          chair.position.set(wx + rng.range(-0.7, 0.7), 0, wz + rng.range(-0.7, 0.7));
          chair.rotation.y = rng.range(0, Math.PI * 2);
          const cBase = new THREE.Mesh(assets.geometries.chairBase, assets.materials.darkMetal);
          cBase.position.y = 0.04;
          chair.add(cBase);
          const cStem = new THREE.Mesh(assets.geometries.chairStem, assets.materials.darkMetal);
          cStem.position.y = 0.26;
          chair.add(cStem);
          const cSeat = new THREE.Mesh(assets.geometries.chairSeat, assets.materials.chairFabric);
          cSeat.position.y = 0.47;
          chair.add(cSeat);
          const cBack = new THREE.Mesh(assets.geometries.chairBack, assets.materials.chairFabric);
          cBack.position.set(0, 0.72, -0.20);
          chair.add(cBack);
          group.add(chair);
        } else if (rng.chance(0.14)) {
          // Rare solitary glowing CRT terminal sitting directly on the floor in an empty dark bay
          const crt = new THREE.Mesh(assets.geometries.crtBody, assets.materials.beigePlastic);
          crt.position.set(wx, 0.18, wz);
          crt.rotation.y = rng.range(0, Math.PI * 2);
          group.add(crt);
          const scr = new THREE.Mesh(assets.geometries.crtScreen, assets.materials.crtScreenOn);
          scr.position.set(0, 0, 0.194);
          crt.add(scr);
          addBoxCollider(colliders, wx, wz, 0.28, 0.28);
          anomalies.push({
            id: `term_${key}_${lx}_${lz}`,
            x: wx,
            y: 0.3,
            z: wz,
            type: 'rogue_terminal',
            active: true,
            dismissed: false,
            mesh: crt,
          });
        }
      }
    }
  }

  // 4. Rare Subtle Distant Anomaly (only outside spawn chunk, ~18% of chunks)
  if ((Math.abs(cx) >= 1 || Math.abs(cz) >= 1) && hashFloat(cx, cz, 555) < 0.22) {
    const anomCell = layout[2][2];
    const silhouette = createSilhouetteAnomaly(assets);
    silhouette.position.set(anomCell.worldX, 0, anomCell.worldZ);
    group.add(silhouette);
    anomalies.push({
      id: `sil_${key}`,
      x: anomCell.worldX,
      y: 1.1,
      z: anomCell.worldZ,
      type: 'silhouette',
      active: true,
      dismissed: false,
      mesh: silhouette,
    });
  }

  return {
    key,
    cx,
    cz,
    group,
    colliders,
    lights,
    audioSources,
    ledMaterials,
    anomalies,
    disposables,
  };
}
