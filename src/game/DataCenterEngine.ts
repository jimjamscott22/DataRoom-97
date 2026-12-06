import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { DataCenterAudioEngine } from './audioEngine';
import { buildChunk, createSharedChunkAssets, SharedChunkAssets } from './chunkBuilder';
import { generateChunkLayout, getArchetypeLabel, getSectorCode } from './mazeGenerator';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import {
  AudioSourceData,
  CamcorderState,
  CELL_SIZE,
  CHUNK_CELLS,
  CHUNK_WORLD_SIZE,
  ChunkData,
  LightFixtureData,
  PLAYER_EYE_HEIGHT,
  PLAYER_RADIUS,
  TouchInputState,
} from './types';
import { VHSShader } from './vhsShader';

const STREAM_RADIUS = 2; // 5x5 = 25 active chunks (~92m x 92m)
const POOLED_POINT_LIGHTS = 8;
const BASE_FOV = 66;

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _moveDir = new THREE.Vector3();
const _lookDir = new THREE.Vector3();
const _toAnom = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function detectSoftwareGl(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class DataCenterEngine {
  private container: HTMLElement;
  private onStateChange: (state: CamcorderState) => void;

  private isSoftwareGl: boolean;
  private renderer!: THREE.WebGLRenderer;
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private composer: EffectComposer | null = null;
  private vhsPass: ShaderPass | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private envRT: THREE.WebGLRenderTarget | null = null;

  private textures!: ProceduralTextureSet;
  private sharedAssets!: SharedChunkAssets;
  private audio = new DataCenterAudioEngine();

  private chunks = new Map<string, ChunkData>();
  private currentChunkX = Number.NaN;
  private currentChunkZ = Number.NaN;

  // Lighting rig
  private hemiLight!: THREE.HemisphereLight;
  private pointLightPool: THREE.PointLight[] = [];
  private camcorderSpot!: THREE.SpotLight;
  private camcorderSpotTarget!: THREE.Object3D;
  private nightShotFill!: THREE.PointLight;
  private fog!: THREE.FogExp2;

  // Player kinematic state
  private playerX = 1.5 * CELL_SIZE; // Spawn at localX=1, localZ=2 of chunk (0,0)
  private playerZ = 2.5 * CELL_SIZE;
  private yaw = 0; // Facing -Z straight down the iconic lit server aisle
  private pitch = -0.02;
  private targetYaw = 0;
  private targetPitch = -0.02;
  private spotYaw = 0;
  private spotPitch = -0.02;

  private walkPhase = 0;
  private lastStepIndex = 0;
  private currentBobIntensity = 0;

  // Zoom & VHS state
  private targetZoom = 1.0;
  private currentZoom = 1.0;
  private nightVisionBlend = 0;
  private glitchSurge = 0;
  private tapeSeconds = 0;
  private lastHudBroadcast = 0;
  private ambientGlitchTimer = 9;

  // Input tracking
  private keys = new Set<string>();
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private touchInput: TouchInputState = {
    moveX: 0,
    moveY: 0,
    lookDeltaX: 0,
    lookDeltaY: 0,
    sprint: false,
  };

  private state: CamcorderState;

  // Loop & lifecycle
  private clock = new THREE.Clock();
  private frameId = 0;
  private isDisposed = false;
  private contextLost = false;

  // Pre-allocated lists for frame updates (zero GC churn)
  private nearbyLights: { fixture: LightFixtureData; distSq: number }[] = [];
  private nearbyAudio: AudioSourceData[] = [];

  constructor(container: HTMLElement, onStateChange: (state: CamcorderState) => void) {
    this.container = container;
    this.onStateChange = onStateChange;
    this.isSoftwareGl = detectSoftwareGl();

    const isTouchDevice =
      typeof window !== 'undefined' &&
      ('ontouchstart' in window || navigator.maxTouchPoints > 0);

    this.state = {
      lightOn: true,
      nightVision: false,
      zoom: 1.0,
      muted: false,
      musicEnabled: true,
      isPointerLocked: false,
      isPaused: false,
      hasStarted: false,
      isTouchDevice,
      showTouchControls: isTouchDevice,
      hudHidden: false,
      tapeSeconds: 0,
      sectorCode: getSectorCode(0, 0),
      zoneLabel: 'SERVICE CORRIDOR',
      glitchIntensity: 0,
      anomalyNearby: false,
      webglError: null,
    };

    try {
      this.initThree();
      this.bindEvents();
      this.streamChunksAroundPlayer();
      this.updateZoneReadout();
      this.emitState();
      this.clock.start();
      this.tick();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to initialize WebGL 3D context.';
      this.state.webglError = msg;
      this.emitState();
    }
  }

  private initThree(): void {
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x05070a);
    this.fog = new THREE.FogExp2(0x05070a, 0.058);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(BASE_FOV, width / height, 0.08, 52);
    this.camera.rotation.order = 'YXZ';
    this.camera.position.set(this.playerX, PLAYER_EYE_HEIGHT, this.playerZ);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.15;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = false; // Pooled ceiling lights + fog keep performance locked at 60fps

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.container.appendChild(this.renderer.domElement);

    // Mandatory procedural RoomEnvironment reflections (subtle dark specular catch on steel racks)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
    this.scene.environment = this.envRT.texture;
    this.scene.environmentIntensity = 0.24;
    pmrem.dispose();

    // Base dark readable fill (cool fluorescent top, deep charcoal floor bounce)
    this.hemiLight = new THREE.HemisphereLight(0x28353c, 0x0d1114, 0.44);
    this.scene.add(this.hemiLight);

    // Pool of dynamic ceiling PointLights reassigned to closest active fixtures
    for (let i = 0; i < POOLED_POINT_LIGHTS; i++) {
      const pl = new THREE.PointLight(0xd2e8dd, 0, 14.5, 1.85);
      pl.position.set(0, -100, 0);
      this.scene.add(pl);
      this.pointLightPool.push(pl);
    }

    // Top-mounted 1990s Camcorder LED Video Light (SpotLight with soft penumbra)
    this.camcorderSpot = new THREE.SpotLight(0xfff1dc, 12.5, 22, Math.PI * 0.26, 0.62, 1.5);
    this.camcorderSpotTarget = new THREE.Object3D();
    this.scene.add(this.camcorderSpot);
    this.scene.add(this.camcorderSpotTarget);
    this.camcorderSpot.target = this.camcorderSpotTarget;

    // NightShot IR emitter (wide, short-range soft illumination active only in IR mode)
    this.nightShotFill = new THREE.PointLight(0x88ffaa, 0, 20, 1.35);
    this.scene.add(this.nightShotFill);

    // Procedural PBR textures & shared geometry/material library
    this.textures = createProceduralTextures(this.renderer);
    this.sharedAssets = createSharedChunkAssets(this.textures);

    // GPU Post-Processing: EffectComposer -> RenderPass -> Subtle LED/Tube Bloom -> Hi8 VHS Shader
    if (!this.isSoftwareGl) {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));

      this.bloomPass = new UnrealBloomPass(
        new THREE.Vector2(Math.floor(width * 0.5), Math.floor(height * 0.5)),
        0.34, // subtle glow on server LEDs & fluorescents
        0.45,
        0.78,
      );
      this.composer.addPass(this.bloomPass);

      this.vhsPass = new ShaderPass(VHSShader);
      this.vhsPass.uniforms.uResolution.value.set(width, height);
      this.composer.addPass(this.vhsPass);

      // Pre-warm shaders once
      this.renderer.compile(this.scene, this.camera);
    }
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.contextLost = true;
  };

  private handleContextRestored = (): void => {
    this.contextLost = false;
  };

  private handleResize = (): void => {
    if (this.isDisposed) return;
    const width = this.container.clientWidth || window.innerWidth;
    const height = this.container.clientHeight || window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);

    if (this.composer) {
      this.composer.setSize(width, height);
    }
    if (this.bloomPass) {
      this.bloomPass.resolution.set(Math.floor(width * 0.5), Math.floor(height * 0.5));
    }
    if (this.vhsPass) {
      this.vhsPass.uniforms.uResolution.value.set(width, height);
    }
  };

  private handlePointerLockChange = (): void => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.state.isPointerLocked = locked;
    this.emitState();
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (!this.state.hasStarted || this.state.isPaused) return;
    if (e.button !== 0) return;

    this.audio.init();
    this.isDraggingLook = true;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;

    // Request Pointer Lock on desktop click; drag-look seamlessly works even if iframe denies pointer lock
    if (!this.state.isTouchDevice && document.pointerLockElement !== this.renderer.domElement) {
      try {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Gracefully fall back to drag-to-look
          });
        }
      } catch {
        // Drag-to-look fallback remains active
      }
    }
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (!this.state.hasStarted || this.state.isPaused) return;
    const sens = 0.0022 / Math.sqrt(this.currentZoom);

    if (document.pointerLockElement === this.renderer.domElement) {
      this.targetYaw -= e.movementX * sens;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - e.movementY * sens,
        -Math.PI * 0.43,
        Math.PI * 0.43,
      );
    } else if (this.isDraggingLook) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.targetYaw -= dx * sens * 1.45;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - dy * sens * 1.45,
        -Math.PI * 0.43,
        Math.PI * 0.43,
      );
    }
  };

  private handleMouseUp = (): void => {
    this.isDraggingLook = false;
  };

  private handleWheel = (e: WheelEvent): void => {
    if (!this.state.hasStarted || this.state.isPaused) return;
    const delta = e.deltaY > 0 ? -0.35 : 0.35;
    this.adjustZoom(delta);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    const code = e.code;
    this.keys.add(code);

    if (!this.state.hasStarted) {
      if (code === 'Enter' || code === 'Space') {
        e.preventDefault();
        this.startExperience();
      }
      return;
    }

    if (code === 'KeyF') {
      this.toggleLight();
    } else if (code === 'KeyN') {
      this.toggleNightVision();
    } else if (code === 'KeyM') {
      this.toggleMute();
    } else if (code === 'KeyB') {
      this.toggleMusic();
    } else if (code === 'KeyH') {
      this.toggleHud();
    } else if (code === 'KeyP') {
      this.togglePause();
    } else if (code === 'Equal' || code === 'NumpadAdd' || code === 'KeyZ') {
      this.adjustZoom(0.45);
    } else if (code === 'Minus' || code === 'NumpadSubtract' || code === 'KeyX') {
      this.adjustZoom(-0.45);
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  // --- PUBLIC CONTROLS API ---

  public startExperience(): void {
    this.audio.init();
    this.audio.playCamcorderClick(true);
    this.state.hasStarted = true;
    this.state.isPaused = false;
    this.glitchSurge = Math.max(this.glitchSurge, 0.55);
    this.emitState();

    if (!this.state.isTouchDevice) {
      try {
        const res = this.renderer.domElement.requestPointerLock?.() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') res.catch(() => {});
      } catch {
        // Fallback drag look works automatically
      }
    }
  }

  public togglePause(): void {
    this.state.isPaused = !this.state.isPaused;
    if (this.state.isPaused && document.pointerLockElement === this.renderer.domElement) {
      document.exitPointerLock?.();
    }
    this.emitState();
  }

  public toggleLight(): void {
    this.audio.init();
    this.state.lightOn = !this.state.lightOn;
    this.audio.playCamcorderClick(this.state.lightOn);
    this.emitState();
  }

  public toggleNightVision(): void {
    this.audio.init();
    this.state.nightVision = !this.state.nightVision;
    this.audio.playCamcorderClick(this.state.nightVision);
    this.glitchSurge = Math.max(this.glitchSurge, 0.35);
    this.emitState();
  }

  public adjustZoom(delta: number): void {
    this.audio.init();
    this.targetZoom = THREE.MathUtils.clamp(this.targetZoom + delta, 1.0, 4.0);
    this.state.zoom = Math.round(this.targetZoom * 10) / 10;
    this.emitState();
  }

  public setZoom(val: number): void {
    this.targetZoom = THREE.MathUtils.clamp(val, 1.0, 4.0);
    this.state.zoom = Math.round(this.targetZoom * 10) / 10;
    this.emitState();
  }

  public toggleMute(): void {
    this.audio.init();
    this.state.muted = !this.state.muted;
    this.audio.setMuted(this.state.muted);
    this.emitState();
  }

  public toggleMusic(): void {
    this.audio.init();
    this.state.musicEnabled = !this.state.musicEnabled;
    this.audio.setMusicEnabled(this.state.musicEnabled);
    this.audio.playCamcorderClick(this.state.musicEnabled);
    this.emitState();
  }

  public toggleHud(): void {
    this.state.hudHidden = !this.state.hudHidden;
    this.emitState();
  }

  public toggleTouchControls(): void {
    this.state.showTouchControls = !this.state.showTouchControls;
    this.emitState();
  }

  public setTouchInput(partial: Partial<TouchInputState>): void {
    if (partial.moveX !== undefined) this.touchInput.moveX = partial.moveX;
    if (partial.moveY !== undefined) this.touchInput.moveY = partial.moveY;
    if (partial.sprint !== undefined) this.touchInput.sprint = partial.sprint;
    if (partial.lookDeltaX !== undefined) this.touchInput.lookDeltaX += partial.lookDeltaX;
    if (partial.lookDeltaY !== undefined) this.touchInput.lookDeltaY += partial.lookDeltaY;
  }

  public recenterOrigin(): void {
    this.audio.init();
    this.audio.playTapeGlitch(0.8);
    this.glitchSurge = 0.85;
    this.playerX = 1.5 * CELL_SIZE;
    this.playerZ = 2.5 * CELL_SIZE;
    this.targetYaw = 0;
    this.yaw = 0;
    this.targetPitch = -0.02;
    this.pitch = -0.02;
    this.streamChunksAroundPlayer();
    this.updateZoneReadout();
    this.emitState();
  }

  private emitState(): void {
    this.onStateChange({ ...this.state });
  }

  // --- INFINITE CHUNK STREAMING ---

  private streamChunksAroundPlayer(): void {
    const cx = Math.floor(this.playerX / CHUNK_WORLD_SIZE);
    const cz = Math.floor(this.playerZ / CHUNK_WORLD_SIZE);

    if (cx === this.currentChunkX && cz === this.currentChunkZ) return;
    this.currentChunkX = cx;
    this.currentChunkZ = cz;

    const needed = new Set<string>();
    for (let dx = -STREAM_RADIUS; dx <= STREAM_RADIUS; dx++) {
      for (let dz = -STREAM_RADIUS; dz <= STREAM_RADIUS; dz++) {
        const key = `${cx + dx},${cz + dz}`;
        needed.add(key);
        if (!this.chunks.has(key)) {
          const built = buildChunk(cx + dx, cz + dz, this.sharedAssets);
          this.chunks.set(key, built);
          this.scene.add(built.group);
        }
      }
    }

    // Unload & dispose chunks outside streaming window
    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.scene.remove(chunk.group);
        chunk.disposables.forEach((d) => d.dispose());
        this.chunks.delete(key);
      }
    }

    this.state.sectorCode = getSectorCode(cx, cz);
    this.emitState();
  }

  private updateZoneReadout(): void {
    const cx = Math.floor(this.playerX / CHUNK_WORLD_SIZE);
    const cz = Math.floor(this.playerZ / CHUNK_WORLD_SIZE);
    const lx = THREE.MathUtils.clamp(
      Math.floor((this.playerX - cx * CHUNK_WORLD_SIZE) / CELL_SIZE),
      0,
      CHUNK_CELLS - 1,
    );
    const lz = THREE.MathUtils.clamp(
      Math.floor((this.playerZ - cz * CHUNK_WORLD_SIZE) / CELL_SIZE),
      0,
      CHUNK_CELLS - 1,
    );
    const layout = generateChunkLayout(cx, cz);
    const label = getArchetypeLabel(layout[lx][lz].archetype);
    if (label !== this.state.zoneLabel) {
      this.state.zoneLabel = label;
      this.emitState();
    }
  }

  // --- COLLISION-SAFE FIRST-PERSON KINEMATICS ---

  private resolveCollisions(): void {
    const pcx = Math.floor(this.playerX / CHUNK_WORLD_SIZE);
    const pcz = Math.floor(this.playerZ / CHUNK_WORLD_SIZE);

    // 3 relaxation passes guarantee corner sliding never snags or tunnels
    for (let pass = 0; pass < 3; pass++) {
      for (let dx = -1; dx <= 1; dx++) {
        for (let dz = -1; dz <= 1; dz++) {
          const chunk = this.chunks.get(`${pcx + dx},${pcz + dz}`);
          if (!chunk) continue;

          const colliders = chunk.colliders;
          for (let i = 0; i < colliders.length; i++) {
            const box = colliders[i];
            const closestX = Math.max(box.minX, Math.min(this.playerX, box.maxX));
            const closestZ = Math.max(box.minZ, Math.min(this.playerZ, box.maxZ));

            const diffX = this.playerX - closestX;
            const diffZ = this.playerZ - closestZ;
            const distSq = diffX * diffX + diffZ * diffZ;

            if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
              if (distSq > 0.000001) {
                const dist = Math.sqrt(distSq);
                const push = PLAYER_RADIUS - dist;
                this.playerX += (diffX / dist) * push;
                this.playerZ += (diffZ / dist) * push;
              } else {
                // Deep overlap fallback: push along shallowest axis
                const penLeft = Math.abs(this.playerX - box.minX);
                const penRight = Math.abs(box.maxX - this.playerX);
                const penTop = Math.abs(this.playerZ - box.minZ);
                const penBottom = Math.abs(box.maxZ - this.playerZ);
                const minPen = Math.min(penLeft, penRight, penTop, penBottom);
                if (minPen === penLeft) this.playerX = box.minX - PLAYER_RADIUS;
                else if (minPen === penRight) this.playerX = box.maxX + PLAYER_RADIUS;
                else if (minPen === penTop) this.playerZ = box.minZ - PLAYER_RADIUS;
                else this.playerZ = box.maxZ + PLAYER_RADIUS;
              }
            }
          }
        }
      }
    }
  }

  private updatePlayer(dt: number, elapsed: number): void {
    // Apply accumulated touch look deltas
    if (this.touchInput.lookDeltaX !== 0 || this.touchInput.lookDeltaY !== 0) {
      const touchSens = 0.0046 / Math.sqrt(this.currentZoom);
      this.targetYaw -= this.touchInput.lookDeltaX * touchSens;
      this.targetPitch = THREE.MathUtils.clamp(
        this.targetPitch - this.touchInput.lookDeltaY * touchSens,
        -Math.PI * 0.43,
        Math.PI * 0.43,
      );
      this.touchInput.lookDeltaX = 0;
      this.touchInput.lookDeltaY = 0;
    }

    // Keyboard turning fallback (Q / E or Left / Right arrows when exploring)
    const turnSpeed = 1.95;
    if (this.keys.has('KeyQ') || this.keys.has('ArrowLeft')) this.targetYaw += turnSpeed * dt;
    if (this.keys.has('KeyE') || this.keys.has('ArrowRight')) this.targetYaw -= turnSpeed * dt;

    // Smooth handheld camcorder look inertia
    this.yaw = THREE.MathUtils.damp(this.yaw, this.targetYaw, 16, dt);
    this.pitch = THREE.MathUtils.damp(this.pitch, this.targetPitch, 16, dt);

    // Subtle lag on top-mounted camcorder spotlight for physical weight
    this.spotYaw = THREE.MathUtils.damp(this.spotYaw, this.yaw, 9.5, dt);
    this.spotPitch = THREE.MathUtils.damp(this.spotPitch, this.pitch, 9.5, dt);

    // Movement inputs (WASD + Up/Down Arrows + Touch Thumbstick)
    let inputForward = this.touchInput.moveY;
    let inputRight = this.touchInput.moveX;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) inputForward += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) inputForward -= 1;
    if (this.keys.has('KeyD')) inputRight += 1;
    if (this.keys.has('KeyA')) inputRight -= 1;

    const isSprinting = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchInput.sprint;
    const speed = isSprinting ? 4.45 : 2.65;

    _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    _right.crossVectors(_forward, _up).normalize();
    _moveDir.set(0, 0, 0).addScaledVector(_forward, inputForward).addScaledVector(_right, inputRight);

    const moveMag = _moveDir.length();
    if (moveMag > 0.01) {
      if (moveMag > 1) _moveDir.divideScalar(moveMag);
      this.playerX += _moveDir.x * speed * dt;
      this.playerZ += _moveDir.z * speed * dt;
      this.resolveCollisions();
      this.streamChunksAroundPlayer();
      this.updateZoneReadout();
    }

    // Authentic 1990s handheld camcorder head-bob + breathing sway
    const moving = moveMag > 0.08 ? Math.min(1, moveMag) : 0;
    this.currentBobIntensity = THREE.MathUtils.damp(this.currentBobIntensity, moving, 8, dt);

    if (moving > 0.05) {
      const strideRate = isSprinting ? 9.6 : 6.4;
      this.walkPhase += dt * strideRate * moving;

      // Sync hollow floor footsteps to bottom of vertical bob cycle
      const stepIndex = Math.floor((this.walkPhase + Math.PI * 0.5) / Math.PI);
      if (stepIndex !== this.lastStepIndex) {
        this.lastStepIndex = stepIndex;
        this.audio.playFootstep(isSprinting);
      }
    }

    const bobAmpY = (isSprinting ? 0.068 : 0.044) * this.currentBobIntensity;
    const bobAmpX = (isSprinting ? 0.036 : 0.022) * this.currentBobIntensity;
    const idleBreathY = Math.sin(elapsed * 1.45) * 0.008;
    const idleSwayX = Math.cos(elapsed * 0.85) * 0.006;

    const bobY = Math.sin(this.walkPhase * 2) * bobAmpY + idleBreathY;
    const bobX = Math.cos(this.walkPhase) * bobAmpX + idleSwayX;
    const strafeRoll = -THREE.MathUtils.clamp(inputRight, -1, 1) * 0.018;
    const stepRoll = Math.cos(this.walkPhase) * 0.009 * this.currentBobIntensity;

    this.camera.position.set(
      this.playerX + _right.x * bobX,
      PLAYER_EYE_HEIGHT + bobY,
      this.playerZ + _right.z * bobX,
    );
    this.camera.rotation.set(this.pitch, this.yaw, strafeRoll + stepRoll);

    // Smooth optical zoom FOV damping
    const prevZoom = this.currentZoom;
    this.currentZoom = THREE.MathUtils.damp(this.currentZoom, this.targetZoom, 8.5, dt);
    const isZooming = Math.abs(this.currentZoom - prevZoom) > 0.003;
    const desiredFov = BASE_FOV / this.currentZoom;
    if (Math.abs(this.camera.fov - desiredFov) > 0.02) {
      this.camera.fov = desiredFov;
      this.camera.updateProjectionMatrix();
    }

    // Update top-mounted Camcorder LED Spotlight & NightShot IR Fill
    this.nightVisionBlend = THREE.MathUtils.damp(
      this.nightVisionBlend,
      this.state.nightVision ? 1 : 0,
      6.5,
      dt,
    );

    const spotTargetIntensity = this.state.lightOn ? 14.5 : 0;
    this.camcorderSpot.intensity = THREE.MathUtils.damp(
      this.camcorderSpot.intensity,
      spotTargetIntensity,
      14,
      dt,
    );
    this.camcorderSpot.position.set(
      this.camera.position.x + _right.x * 0.09,
      this.camera.position.y + 0.08,
      this.camera.position.z + _right.z * 0.09,
    );
    const cosP = Math.cos(this.spotPitch);
    this.camcorderSpotTarget.position.set(
      this.camcorderSpot.position.x - Math.sin(this.spotYaw) * cosP * 8,
      this.camcorderSpot.position.y + Math.sin(this.spotPitch) * 8,
      this.camcorderSpot.position.z - Math.cos(this.spotYaw) * cosP * 8,
    );

    this.nightShotFill.position.copy(this.camera.position);
    this.nightShotFill.intensity = this.nightVisionBlend * 9.5;

    // Slightly lighten fog in NightShot IR mode so dark corridors become eerily visible
    const targetFogDensity = THREE.MathUtils.lerp(0.058, 0.041, this.nightVisionBlend);
    this.fog.density = targetFogDensity;
    this.hemiLight.intensity = THREE.MathUtils.lerp(0.44, 0.85, this.nightVisionBlend);

    // Update spatial audio layers
    this.audio.updateSpatial(dt, elapsed, this.playerX, this.playerZ, this.nearbyAudio, isZooming);
  }

  private updateWorldAnimations(dt: number, elapsed: number): void {
    this.nearbyLights.length = 0;
    this.nearbyAudio.length = 0;

    let anomalyClose = false;
    this.camera.getWorldDirection(_lookDir);

    // Rare subtle ambient VHS tape tracking glitch every ~14–28 seconds
    this.ambientGlitchTimer -= dt;
    if (this.ambientGlitchTimer <= 0) {
      this.glitchSurge = Math.max(this.glitchSurge, 0.28 + Math.random() * 0.22);
      this.ambientGlitchTimer = 14 + Math.random() * 18;
    }

    for (const chunk of this.chunks.values()) {
      // 1. Update fluorescent ceiling fixtures (steady, dim, erratic ballast flicker)
      for (let i = 0; i < chunk.lights.length; i++) {
        const f = chunk.lights[i];
        let mult = 1.0;

        if (f.behavior === 'flicker') {
          const t = elapsed * f.flickerSpeed + f.phase;
          const wave = Math.sin(t) * Math.sin(t * 2.37 + 1.1) * Math.cos(t * 0.43);
          if (wave < -0.18) {
            mult = 0.08;
          } else if (wave < 0.08) {
            mult = 0.45;
          } else {
            mult = 0.92 + Math.sin(t * 9.0) * 0.08;
          }
        } else if (f.behavior === 'dim') {
          mult = 0.72 + Math.sin(elapsed * 3.1 + f.phase) * 0.14;
        }

        f.currentIntensity = mult;
        if (f.tubeMaterial) {
          f.tubeMaterial.emissiveIntensity = (f.behavior === 'dim' ? 0.55 : 1.75) * mult;
        }

        const dx = f.x - this.playerX;
        const dz = f.z - this.playerZ;
        const distSq = dx * dx + dz * dz;
        if (distSq < 520) {
          this.nearbyLights.push({ fixture: f, distSq });
        }
      }

      // 2. Collect nearby spatial audio emitters
      for (let i = 0; i < chunk.audioSources.length; i++) {
        const src = chunk.audioSources[i];
        const dx = src.x - this.playerX;
        const dz = src.z - this.playerZ;
        if (dx * dx + dz * dz < 240) {
          this.nearbyAudio.push(src);
        }
      }

      // 3. Animate server rack LEDs (green/blue/red/amber blinking & disk chatter)
      for (let i = 0; i < chunk.ledMaterials.length; i++) {
        const led = chunk.ledMaterials[i];
        let emissive = 2.1;
        if (led.mode === 'blink') {
          emissive = Math.sin(elapsed * led.speed + led.phase) > 0.15 ? 2.6 : 0.18;
        } else if (led.mode === 'flicker') {
          const n = Math.sin(elapsed * led.speed * 3.2 + led.phase) * Math.cos(elapsed * 19.3 + led.phase);
          emissive = n > -0.1 ? 2.5 : 0.25;
        } else if (led.mode === 'pulse') {
          emissive = 0.7 + (Math.sin(elapsed * 1.4 + led.phase) * 0.5 + 0.5) * 2.0;
        }
        led.material.emissiveIntensity = emissive;
      }

      // 4. Subtle Liminal Anomalies (rare distant silhouette vanishes in VHS static when approached or zoomed)
      for (let i = 0; i < chunk.anomalies.length; i++) {
        const a = chunk.anomalies[i];
        if (!a.active || a.dismissed || !a.mesh) continue;

        const dx = a.x - this.playerX;
        const dz = a.z - this.playerZ;
        const dist = Math.sqrt(dx * dx + dz * dz);

        if (a.type === 'silhouette') {
          // Face player subtly while standing utterly still
          a.mesh.rotation.y = Math.atan2(this.playerX - a.x, this.playerZ - a.z);

          if (dist < 22) {
            _toAnom.set(dx, 0, dz).normalize();
            const lookingAt = _lookDir.dot(_toAnom);

            if (lookingAt > 0.76) {
              anomalyClose = true;
              // Subtle tape disturbance when spotting it in frame
              this.glitchSurge = Math.max(this.glitchSurge, 0.22 + (1 - dist / 22) * 0.35);

              // Vanish cleanly in a tracking glitch burst if player approaches within 11m or zooms in >2.1x
              if (dist < 11.5 || (this.currentZoom > 2.1 && dist < 19)) {
                a.dismissed = true;
                a.active = false;
                a.mesh.visible = false;
                this.glitchSurge = 0.92;
                this.audio.playTapeGlitch(0.85);
                this.audio.triggerAnomalySting();
              }
            }
          }
        } else if (a.type === 'rogue_terminal' && dist < 8) {
          anomalyClose = true;
        }
      }
    }

    // Reassign pooled PointLights to closest active fluorescent fixtures
    this.nearbyLights.sort((a, b) => a.distSq - b.distSq);
    for (let i = 0; i < POOLED_POINT_LIGHTS; i++) {
      const pl = this.pointLightPool[i];
      const entry = this.nearbyLights[i];
      if (entry) {
        const f = entry.fixture;
        pl.position.set(f.x, f.y, f.z);
        pl.color.setHex(f.color);
        pl.intensity = f.baseIntensity * f.currentIntensity;
      } else {
        pl.intensity = 0;
      }
    }

    // Decay VHS glitch surge smoothly
    this.glitchSurge = Math.max(0, this.glitchSurge - dt * 1.15);

    if (this.vhsPass) {
      this.vhsPass.uniforms.uTime.value = elapsed;
      this.vhsPass.uniforms.uGlitch.value = this.glitchSurge;
      this.vhsPass.uniforms.uNightVision.value = this.nightVisionBlend;
      this.vhsPass.uniforms.uZoom.value = this.currentZoom;
    }

    if (this.state.hasStarted && !this.state.isPaused) {
      this.tapeSeconds += dt;
    }

    // Drive dynamic spooky soundtrack reactivity (darkness, depth, night vision, anomalies)
    const distFromOrigin = Math.hypot(
      this.playerX - 1.5 * CELL_SIZE,
      this.playerZ - 2.5 * CELL_SIZE,
    );
    this.audio.updateMusic({
      dt,
      elapsed,
      isPlaying: this.state.hasStarted,
      isPaused: this.state.isPaused,
      anomalyNearby: anomalyClose,
      isDark: !this.state.lightOn,
      nightVision: this.state.nightVision,
      depthFactor: Math.min(1, distFromOrigin / 75),
    });

    // Throttle React HUD state broadcasts (~4Hz) so zero unnecessary React re-renders occur
    if (elapsed - this.lastHudBroadcast > 0.24) {
      this.lastHudBroadcast = elapsed;
      this.state.tapeSeconds = this.tapeSeconds;
      this.state.glitchIntensity = this.glitchSurge;
      this.state.anomalyNearby = anomalyClose;
      this.emitState();
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync === 'function') {
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (this.isDisposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(cb, 80);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = window.setTimeout(cb, 80);
    }
  }

  private tick = (): void => {
    if (this.isDisposed) return;

    const dt = Math.min(this.clock.getDelta(), 0.08);
    const elapsed = this.clock.getElapsedTime();

    if (!this.contextLost) {
      if (this.state.hasStarted && !this.state.isPaused) {
        this.updatePlayer(dt, elapsed);
      } else {
        // Gentle idle handheld breathing on title screen looking down the server aisle
        const idleBreath = Math.sin(elapsed * 1.1) * 0.014;
        const idlePan = Math.sin(elapsed * 0.32) * 0.055;
        this.camera.position.set(this.playerX, PLAYER_EYE_HEIGHT + idleBreath, this.playerZ);
        this.camera.rotation.set(-0.02 + Math.sin(elapsed * 0.7) * 0.008, idlePan, 0);
        this.camcorderSpot.position.copy(this.camera.position);
        this.camcorderSpotTarget.position.set(
          this.playerX - Math.sin(idlePan) * 8,
          PLAYER_EYE_HEIGHT - 0.15,
          this.playerZ - Math.cos(idlePan) * 8,
        );
      }

      this.updateWorldAnimations(dt, elapsed);

      if (this.isSoftwareGl || !this.composer) {
        this.renderer.render(this.scene, this.camera);
      } else {
        this.composer.render();
      }
    }

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  public dispose(): void {
    this.isDisposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('wheel', this.handleWheel);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('mouseup', this.handleMouseUp);

    if (this.renderer?.domElement) {
      this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
      this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
      this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);
    }

    this.audio.dispose();

    for (const chunk of this.chunks.values()) {
      this.scene.remove(chunk.group);
      chunk.disposables.forEach((d) => d.dispose());
    }
    this.chunks.clear();

    this.sharedAssets?.dispose();
    this.textures?.dispose();
    this.envRT?.dispose();
    this.composer?.dispose();
    this.renderer?.dispose();

    if (this.renderer?.domElement?.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
