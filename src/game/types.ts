import * as THREE from 'three';

export const CELL_SIZE = 4.6;
export const CHUNK_CELLS = 4;
export const CHUNK_WORLD_SIZE = CELL_SIZE * CHUNK_CELLS; // 18.4m
export const CEILING_HEIGHT = 3.35;
export const WALL_THICKNESS = 0.28;
export const PLAYER_RADIUS = 0.36;
export const PLAYER_EYE_HEIGHT = 1.62;

export type RoomArchetype =
  | 'server_aisle'
  | 'corridor'
  | 'office'
  | 'empty_room'
  | 'utility_hub';

export type LightBehavior = 'steady' | 'flicker' | 'dim' | 'broken';

export interface AABB {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface CellWalls {
  north: boolean; // -Z
  south: boolean; // +Z
  east: boolean;  // +X
  west: boolean;  // -X
}

export interface LightFixtureData {
  id: string;
  x: number;
  y: number;
  z: number;
  behavior: LightBehavior;
  color: number;
  baseIntensity: number;
  phase: number;
  flickerSpeed: number;
  /** Emissive mesh reference updated per-frame */
  tubeMesh?: THREE.Mesh;
  tubeMaterial?: THREE.MeshStandardMaterial;
  currentIntensity: number;
}

export interface AudioSourceData {
  x: number;
  y: number;
  z: number;
  type: 'server_rack' | 'fluorescent' | 'vent' | 'electrical';
  intensity: number;
  fixtureRef?: LightFixtureData;
}

export interface AnomalyData {
  id: string;
  x: number;
  y: number;
  z: number;
  type: 'silhouette' | 'sync_racks' | 'rogue_terminal';
  active: boolean;
  dismissed: boolean;
  mesh?: THREE.Object3D;
}

export interface CellLayout {
  localX: number;
  localZ: number;
  worldX: number;
  worldZ: number;
  archetype: RoomArchetype;
  walls: CellWalls;
  lightBehavior: LightBehavior;
  hasMissingCeilingTile: boolean;
  hasExitSign: boolean;
  exitSignDir?: 'N' | 'S' | 'E' | 'W';
  hasVent: boolean;
  seed: number;
}

export interface ChunkData {
  key: string;
  cx: number;
  cz: number;
  group: THREE.Group;
  colliders: AABB[];
  lights: LightFixtureData[];
  audioSources: AudioSourceData[];
  ledMaterials: {
    material: THREE.MeshStandardMaterial;
    baseColor: THREE.Color;
    phase: number;
    speed: number;
    mode: 'blink' | 'flicker' | 'steady' | 'pulse';
  }[];
  anomalies: AnomalyData[];
  /** Local disposables created solely for this chunk (cloned materials, etc.) */
  disposables: { dispose: () => void }[];
}

export interface CamcorderState {
  lightOn: boolean;
  nightVision: boolean;
  zoom: number; // 1.0 to 4.0
  muted: boolean;
  musicEnabled: boolean;
  isPointerLocked: boolean;
  isPaused: boolean;
  hasStarted: boolean;
  isTouchDevice: boolean;
  showTouchControls: boolean;
  hudHidden: boolean;
  tapeSeconds: number;
  sectorCode: string;
  zoneLabel: string;
  glitchIntensity: number;
  anomalyNearby: boolean;
  webglError: string | null;
}

export interface TouchInputState {
  moveX: number; // -1..1
  moveY: number; // -1..1 (positive forward)
  lookDeltaX: number;
  lookDeltaY: number;
  sprint: boolean;
}
