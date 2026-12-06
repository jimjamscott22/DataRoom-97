# DATAROOM 97 — Infinite VHS Data-Center Labyrinth

**DATAROOM 97** is a first-person 3D liminal exploration game inspired by the Backrooms, set inside an endless, deteriorating 1990s data center recorded through a handheld Hi8 VHS camcorder. There are no missions, maps, or combat—only atmospheric exploration through infinite server aisles, dark service corridors, abandoned offices, flickering fluorescent tubes, and spatial ambient machinery.

## Key Features

- **Deterministic Infinite Maze & Streamed World Generation**: A seeded 2D chunk-streaming architecture dynamically generates and unloads 4×4-cell architectural sectors (`18.4m × 18.4m` per chunk) around the player with guaranteed cross-chunk corridor portals so the labyrinth remains infinitely navigable without dead-end lockouts.
- **Liminal Data-Center Architecture**: Composite low-poly PBR environments built from procedural canvas textures and geometry:
  - Parallel 42U server racks with blinking green, blue, red, and amber status LEDs
  - Overhead galvanized cable trays, snaking floor cable bundles, and HVAC ceiling vents
  - Abandoned office alcoves with beige 1997 CRT terminals, keyboards, filing cabinets, archive boxes, and swivel chairs
  - Empty sub-floor bays, structural columns with hazard tape, missing ceiling panels, and glowing red EXIT signs
- **1990s Hi8 VHS Camcorder Presentation**:
  - Custom GLSL post-processing shader with analog chromatic aberration/color bleed, scanlines, lens vignette, animated tape grain, rolling horizontal tracking distortion bars, and head-switching noise
  - Authentic camcorder viewfinder overlay (`REC`, `SP`, `Hi8`, live 1997 timestamp, tape counter, battery meter, optical zoom gauge, and sector readout)
  - Toggleable top-mounted **Camcorder Light**, **NightShot IR Green Vision**, smooth optical zoom (`1.0x–4.0x`), and handheld head-bob physics
- **Spatial Layered Web Audio Soundscape & Spooky Soundtrack**: 100% procedural Web Audio synthesis combining an eerie, tape-warped dark-ambient VHS horror score (breathing Phrygian sub-drones, generative ghost-synth phrases, cavernous corridor reverb, distant detuned celesta echoes, bowed-metal swells, and anomaly dissonance stingers) with HVAC ventilation beds, 60Hz/120Hz electrical hum, proximity-reactive server cooling fans, stochastic hard-drive seek clicks, fluorescent ballast buzz, hollow raised-floor footsteps, and camcorder foley.
- **Subtle Liminal Anomalies**: Rare distant silhouettes and solitary glowing CRT terminals appear deep inside the labyrinth and react with VHS tracking interference when spotted or approached.
- **Desktop & Touch Support**: Supports Pointer Lock mouse look, click-and-drag fallback look, keyboard turning, and a full virtual thumbstick + look-pad overlay for touch devices.

## Controls

| Action | Desktop | Touch / On-Screen |
| --- | --- | --- |
| Move / Strafe | `W A S D` or `Up / Down` Arrows | Left virtual thumbstick |
| Brisk Walk / Jog | Hold `Shift` | Push thumbstick to outer ring |
| Look Around | Click viewport (Pointer Lock), Click + Drag, or `Q / E` / `Left / Right` Arrows | Drag on right side of screen |
| Toggle Camcorder Light | `F` | Light button |
| Toggle Night Vision (IR) | `N` | Night Vision button |
| Optical Zoom (`1.0x–4.0x`) | Mouse Wheel or `Z / X` (`+ / -`) | Zoom In / Zoom Out buttons |
| Mute / Unmute Audio | `M` | Audio button in bottom dock |
| Toggle Spooky Music | `B` | Music button in bottom dock |
| Toggle Viewfinder OSD | `H` | Clean View button |
| Pause / Return to Entry | `P` | Pause button |

## Local Setup & Run Instructions

### Prerequisites

- **Node.js** v20 or later
- **npm** (or `bun` / `pnpm`)

### 1. Install Dependencies

```bash
npm install
```

### 2. Start the Local Development Server

```bash
npm run dev
```

Open your browser to `http://localhost:3000` (or the local URL displayed in your terminal). Headphones are recommended to experience the spatial proximity audio.

### 3. Type-Check & Production Build

```bash
npm run lint
npm run build
```

To preview the production build locally:

```bash
npm run preview
```

## Architecture Overview

- `src/game/rng.ts` — Deterministic 32-bit coordinate hashing and seeded PRNG (`SeededRNG`)
- `src/game/mazeGenerator.ts` — Border-portal deterministic chunk maze generator with guaranteed connectivity across infinite coordinates
- `src/game/textures.ts` — Procedural HTML5 Canvas PBR textures (raised floor tiles, damp walls, acoustic drop-ceilings, 42U rack fronts, 1997 CRT terminal screens, EXIT signs)
- `src/game/chunkBuilder.ts` — Shared-asset composite 3D geometry builder for rooms, server racks, furniture, lights, colliders, and anomalies
- `src/game/vhsShader.ts` — Custom GLSL VHS camcorder post-processing pass with NightShot IR mode
- `src/game/audioEngine.ts` — Procedural Web Audio spatial soundscape synthesizer
- `src/game/spookyMusicEngine.ts` — Procedural VHS dark-ambient horror soundtrack engine with cavernous reverb, tape wow/flutter, generative Phrygian motifs, and dynamic anomaly reactivity
- `src/game/DataCenterEngine.ts` — Core Three.js simulation, chunk streaming, sliding circle-vs-AABB collision physics, pooled dynamic lighting, and software-WebGL pacing
- `src/components/CamcorderHUD.tsx` — Camcorder OSD viewfinder, collapsible bottom control dock, and start/pause overlays
- `src/components/TouchControls.tsx` — Multi-touch virtual thumbstick and camera look surface
