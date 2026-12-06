import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Flashlight,
  Gamepad2,
  Music,
  Pause,
  Play,
  RotateCcw,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CamcorderState } from '../game/types';

interface CamcorderHUDProps {
  state: CamcorderState;
  onStart: () => void;
  onTogglePause: () => void;
  onToggleLight: () => void;
  onToggleNightVision: () => void;
  onAdjustZoom: (delta: number) => void;
  onToggleMute: () => void;
  onToggleMusic: () => void;
  onToggleHud: () => void;
  onToggleTouchControls: () => void;
  onRecenter: () => void;
}

function formatTapeCounter(totalSeconds: number): string {
  const hrs = Math.floor(totalSeconds / 3600);
  const mins = Math.floor((totalSeconds % 3600) / 60);
  const secs = Math.floor(totalSeconds % 60);
  const frames = Math.floor((totalSeconds % 1) * 30);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(hrs)}:${pad(mins)}:${pad(secs)}:${pad(frames)}`;
}

function formatVhsDateTime(elapsedSec: number): { dateStr: string; timeStr: string } {
  // Base archival timestamp: NOV 19 1997 22:36:42
  const baseMs = Date.UTC(1997, 10, 19, 22, 36, 42);
  const d = new Date(baseMs + Math.floor(elapsedSec * 1000));
  const months = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
  const month = months[d.getUTCMonth()];
  const day = String(d.getUTCDate()).padStart(2, '0');
  const year = d.getUTCFullYear();
  const h = String(d.getUTCHours()).padStart(2, '0');
  const m = String(d.getUTCMinutes()).padStart(2, '0');
  const s = String(d.getUTCSeconds()).padStart(2, '0');
  return {
    dateStr: `${month} ${day} ${year}`,
    timeStr: `${h}:${m}:${s}`,
  };
}

function BrandMark({ className = 'w-8 h-8' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <rect width="64" height="64" rx="10" fill="#090c10" />
      <rect x="3" y="3" width="58" height="58" rx="8" stroke="#334155" strokeWidth="2" />
      <path d="M12 20V12H20" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="square" />
      <path d="M44 12H52V20" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="square" />
      <path d="M12 44V52H20" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="square" />
      <path d="M44 52H52V44" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="square" />
      <rect x="20" y="17" width="24" height="30" rx="2" fill="#141a22" stroke="#475569" strokeWidth="1.5" />
      <circle cx="26" cy="22" r="1.8" fill="#22c55e" />
      <circle cx="32" cy="22" r="1.8" fill="#38bdf8" />
      <circle cx="26" cy="29" r="1.8" fill="#22c55e" />
      <circle cx="32" cy="29" r="1.8" fill="#ef4444" />
      <circle cx="26" cy="36" r="1.8" fill="#38bdf8" />
      <circle cx="32" cy="36" r="1.8" fill="#22c55e" />
      <circle cx="26" cy="43" r="1.8" fill="#f59e0b" />
      <circle cx="46" cy="18" r="3" fill="#ef4444" />
    </svg>
  );
}

export const CamcorderHUD: React.FC<CamcorderHUDProps> = ({
  state,
  onStart,
  onTogglePause,
  onToggleLight,
  onToggleNightVision,
  onAdjustZoom,
  onToggleMute,
  onToggleMusic,
  onToggleHud,
  onToggleTouchControls,
  onRecenter,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const { dateStr, timeStr } = useMemo(
    () => formatVhsDateTime(state.tapeSeconds),
    [Math.floor(state.tapeSeconds)],
  );

  const tapeCounter = useMemo(
    () => formatTapeCounter(state.tapeSeconds),
    [state.tapeSeconds],
  );

  const zoomSegments = 8;
  const filledZoom = Math.max(
    1,
    Math.min(zoomSegments, Math.round(((state.zoom - 1.0) / 3.0) * (zoomSegments - 1)) + 1),
  );

  const osdColorClass = state.nightVision
    ? 'text-[#86efac] vhs-osd-nightshot'
    : 'text-[#e8eee9] vhs-osd-shadow';

  return (
    <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
      {/* Analog CRT scanlines & lens vignette overlay */}
      <div className="vhs-scanlines absolute inset-0 opacity-65" />
      <div className="vhs-vignette absolute inset-0" />

      {/* NightShot IR green screen tint fallback (reinforces software WebGL look too) */}
      {state.nightVision && (
        <div
          className="absolute inset-0 transition-opacity duration-200"
          style={{
            backgroundColor: 'rgba(18, 86, 36, 0.22)',
            mixBlendMode: 'screen',
          }}
        />
      )}

      {/* Subtle transient VHS tracking band during glitch surges */}
      {state.glitchIntensity > 0.12 && (
        <div
          className="absolute inset-x-0 h-14 opacity-40"
          style={{
            top: `${((state.tapeSeconds * 47) % 88) + 4}%`,
            background:
              'linear-gradient(180deg, transparent 0%, rgba(220,235,230,0.22) 35%, rgba(255,255,255,0.42) 50%, rgba(190,210,205,0.18) 70%, transparent 100%)',
          }}
        />
      )}

      {/* Subtle Viewfinder Corner Brackets & Tiny Center Crosshair */}
      {state.hasStarted && !state.hudHidden && (
        <>
          <div className="absolute top-6 left-6 w-6 h-6 border-t-2 border-l-2 border-white/35" />
          <div className="absolute top-6 right-6 w-6 h-6 border-t-2 border-r-2 border-white/35" />
          <div className="absolute bottom-6 left-6 w-6 h-6 border-b-2 border-l-2 border-white/35" />
          <div className="absolute bottom-6 right-6 w-6 h-6 border-b-2 border-r-2 border-white/35" />

          {/* Minimalist viewfinder center reticle */}
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-40">
            <div className="w-4 h-[1px] bg-white/80 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />
            <div className="h-4 w-[1px] bg-white/80 absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />
          </div>

          {/* TOP-LEFT OSD: REC, SP, Hi8, Sector/Zone */}
          <div className={`absolute top-8 left-9 sm:top-9 sm:left-11 flex flex-col gap-0.5 ${osdColorClass}`}>
            <div className="flex items-center gap-3 font-osd text-2xl sm:text-3xl tracking-wider leading-none">
              <span className="inline-flex items-center gap-2">
                <span
                  className="inline-block w-3 h-3 rounded-full"
                  style={{ backgroundColor: state.isPaused ? '#f59e0b' : '#ef4444' }}
                />
                <span>{state.isPaused ? 'PAUSE' : 'REC'}</span>
              </span>
              <span className="opacity-75">SP</span>
              <span className="opacity-75">Hi8</span>
            </div>
            <div className="flex items-center gap-2 font-mono-num text-[11px] sm:text-xs tracking-[0.14em] opacity-75 mt-1">
              <span>SECTOR {state.sectorCode}</span>
              <span aria-hidden="true">·</span>
              <span>{state.zoneLabel}</span>
            </div>
          </div>

          {/* TOP-RIGHT OSD: Battery, Tape Counter, Active Optical Modes */}
          <div className={`absolute top-8 right-9 sm:top-9 sm:right-11 flex flex-col items-end gap-1 ${osdColorClass}`}>
            <div className="flex items-center gap-3 font-osd text-2xl sm:text-3xl tracking-wider leading-none">
              <span>{tapeCounter}</span>
              {/* Classic 4-bar camcorder battery icon */}
              <div className="flex items-center" aria-label="Camcorder battery">
                <div className="flex items-center gap-[2px] border border-current px-[3px] py-[2px]">
                  <span className="w-1.5 h-3 bg-current block" />
                  <span className="w-1.5 h-3 bg-current block" />
                  <span className="w-1.5 h-3 bg-current block" />
                  <span className="w-1.5 h-3 bg-current opacity-25 block" />
                </div>
                <span className="w-1 h-2 bg-current block" />
              </div>
            </div>
            <div className="flex items-center gap-2.5 font-mono-num text-[11px] sm:text-xs tracking-[0.12em] opacity-80">
              <span>{state.lightOn ? 'LAMP ON' : 'LAMP OFF'}</span>
              <span aria-hidden="true">/</span>
              <span>{state.nightVision ? 'NIGHTSHOT IR' : 'STD COLOR'}</span>
            </div>
          </div>

          {/* BOTTOM-LEFT OSD: 1997 VHS Date & Live Time */}
          <div
            className={`absolute left-9 sm:left-11 flex flex-col font-osd tracking-wider leading-tight ${osdColorClass} ${
              state.showTouchControls ? 'bottom-44 sm:bottom-11' : 'bottom-16 sm:bottom-10'
            }`}
          >
            <span className="text-xl sm:text-2xl opacity-90">{timeStr}</span>
            <span className="text-2xl sm:text-3xl">{dateStr}</span>
          </div>

          {/* BOTTOM-RIGHT OSD: Camcorder Optical Zoom Gauge */}
          <div
            className={`absolute right-9 sm:right-11 flex flex-col items-end font-osd tracking-wider ${osdColorClass} ${
              state.showTouchControls ? 'bottom-44 sm:bottom-11' : 'bottom-16 sm:bottom-10'
            }`}
          >
            <div className="flex items-center gap-2 text-lg sm:text-xl leading-none">
              <span className="opacity-70">W</span>
              <div className="flex items-center gap-1">
                {Array.from({ length: zoomSegments }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`w-1.5 h-3 block transition-opacity duration-150 ${
                      idx < filledZoom ? 'bg-current opacity-95' : 'bg-current opacity-20'
                    }`}
                  />
                ))}
              </div>
              <span className="opacity-70">T</span>
            </div>
            <span className="font-mono-num text-xs opacity-80 mt-1">
              ZOOM {state.zoom.toFixed(1)}x
            </span>
          </div>
        </>
      )}

      {/* Subtle Pointer-Lock / Drag Look Reminder when running on desktop unlocked */}
      {state.hasStarted && !state.isPaused && !state.isPointerLocked && !state.showTouchControls && !state.hudHidden && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 hidden md:block">
          <div className="px-3 py-1 rounded bg-[#080b0f]/80 border border-white/10 text-[11px] font-mono-num tracking-wide text-slate-300 whitespace-nowrap">
            Click view to lock mouse · Drag or Q/E to look · WASD to move
          </div>
        </div>
      )}

      {/* COLLAPSIBLE BOTTOM CONTROL DOCK (Zero center viewport occlusion, no backdrop-blur) */}
      {state.hasStarted && !state.isPaused && (
        <div className="pointer-events-auto fixed bottom-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center max-w-[94vw]">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="mb-1 inline-flex items-center gap-1.5 px-3 py-1 rounded-t bg-[#0a0e13]/90 border border-white/15 text-[11px] font-medium text-slate-300 hover:text-white hover:border-white/30 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {dockCollapsed ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            <span>{dockCollapsed ? 'Show Controls' : 'Hide Controls'}</span>
          </button>

          {!dockCollapsed && (
            <div className="flex items-center gap-1.5 sm:gap-2 px-2.5 py-2 rounded-lg bg-[#080b0f]/92 border border-white/15 shadow-lg overflow-x-auto max-w-full">
              <button
                type="button"
                onClick={onToggleLight}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  state.lightOn
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                    : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
                }`}
                title="Toggle Camcorder Light (F)"
              >
                <Flashlight className="w-3.5 h-3.5" />
                <span>Light</span>
              </button>

              <button
                type="button"
                onClick={onToggleNightVision}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  state.nightVision
                    ? 'bg-emerald-500/25 text-emerald-200 border border-emerald-400/50'
                    : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
                }`}
                title="Toggle Night Vision IR Mode (N)"
              >
                <Eye className="w-3.5 h-3.5" />
                <span>Night Vision</span>
              </button>

              <div className="h-5 w-px bg-white/10 mx-0.5 shrink-0" />

              <button
                type="button"
                onClick={() => onAdjustZoom(-0.5)}
                className="inline-flex items-center justify-center px-2.5 py-1.5 rounded bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 hover:text-white transition-colors shrink-0 cursor-pointer"
                title="Zoom Out (X / Scroll Down)"
                aria-label="Zoom out"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onAdjustZoom(0.5)}
                className="inline-flex items-center justify-center px-2.5 py-1.5 rounded bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 hover:text-white transition-colors shrink-0 cursor-pointer"
                title="Zoom In (Z / Scroll Up)"
                aria-label="Zoom in"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>

              <div className="h-5 w-px bg-white/10 mx-0.5 shrink-0" />

              <button
                type="button"
                onClick={onToggleMute}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  state.muted
                    ? 'bg-red-500/20 text-red-200 border border-red-400/40'
                    : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
                }`}
                title="Toggle Audio (M)"
              >
                {state.muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                <span>{state.muted ? 'Muted' : 'Audio'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleMusic}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  state.musicEnabled && !state.muted
                    ? 'bg-purple-500/20 text-purple-200 border border-purple-400/40'
                    : 'bg-white/5 text-slate-400 border border-white/10 hover:bg-white/10'
                }`}
                title="Toggle Spooky Music (B)"
              >
                <Music className="w-3.5 h-3.5" />
                <span>{state.musicEnabled ? 'Music' : 'Music Off'}</span>
              </button>

              <button
                type="button"
                onClick={onToggleTouchControls}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  state.showTouchControls
                    ? 'bg-sky-500/20 text-sky-200 border border-sky-400/40'
                    : 'bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10'
                }`}
                title="Toggle On-Screen Touch Controls"
              >
                <Gamepad2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Touch Pad</span>
              </button>

              <button
                type="button"
                onClick={onToggleHud}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/5 text-slate-300 border border-white/10 hover:bg-white/10 hover:text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Toggle Viewfinder Overlay (H)"
              >
                <span>{state.hudHidden ? 'Show OSD' : 'Clean View'}</span>
              </button>

              <button
                type="button"
                onClick={onTogglePause}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 text-slate-100 border border-white/20 hover:bg-white/15 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                title="Pause & Controls (P)"
              >
                <Pause className="w-3.5 h-3.5" />
                <span>Pause</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* INITIAL TITLE / CAMCORDER ENTRY OVERLAY */}
      {!state.hasStarted && !state.webglError && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-6 bg-[#05070a]/72">
          <div className="w-full max-w-lg rounded-lg bg-[#0a0e13]/95 border border-white/15 p-7 sm:p-8 shadow-2xl">
            <div className="flex items-center gap-3.5 mb-5">
              <BrandMark className="w-11 h-11 shrink-0" />
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100 leading-none">
                  DATAROOM 97
                </h1>
                <p className="font-mono-num text-xs text-slate-400 mt-1.5 tracking-wider">
                  NOV 19 1997 · SUBLEVEL ARCHIVE LABYRINTH
                </p>
              </div>
            </div>

            <p className="text-sm sm:text-[15px] text-slate-300 leading-relaxed mb-6">
              Wander an endless, deteriorating data center through a handheld 1990s Hi8 camcorder.
              There are no goals, maps, or exits—only humming server aisles, flickering fluorescents,
              abandoned offices, and the corridors beyond.
            </p>

            <div className="grid grid-cols-2 gap-x-6 gap-y-2.5 text-xs text-slate-300 border-y border-white/10 py-4 mb-6 font-mono-num">
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Move</span>
                <span className="text-slate-100">WASD / Arrows</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Look</span>
                <span className="text-slate-100">Mouse / Drag / Q E</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Brisk Walk</span>
                <span className="text-slate-100">Shift</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Camcorder Light</span>
                <span className="text-slate-100">F</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Night Vision IR</span>
                <span className="text-slate-100">N</span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-slate-400">Optical Zoom</span>
                <span className="text-slate-100">Wheel / Z / X</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onStart}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Start Exploring</span>
              </button>

              <span className="text-xs text-slate-400">
                Headphones recommended for spatial sound
              </span>
            </div>
          </div>
        </div>
      )}

      {/* PAUSE & CONTROLS MODAL */}
      {state.hasStarted && state.isPaused && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center p-6 bg-[#05070a]/78">
          <div className="w-full max-w-md rounded-lg bg-[#0a0e13]/96 border border-white/15 p-6 sm:p-7 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <BrandMark className="w-8 h-8 shrink-0" />
                <div>
                  <h2 className="text-lg font-semibold text-slate-100">Recording Paused</h2>
                  <p className="font-mono-num text-xs text-slate-400">
                    Sector {state.sectorCode} · Tape {tapeCounter}
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-2 text-xs font-mono-num text-slate-300 border-y border-white/10 py-4 mb-5">
              <div className="flex justify-between">
                <span className="text-slate-400">Walk / Strafe</span>
                <span>W A S D / Arrow Keys</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Look Around</span>
                <span>Mouse / Click-Drag / Q & E</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Camcorder Light</span>
                <span>F</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Night Vision (IR)</span>
                <span>N</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Zoom In / Out</span>
                <span>Mouse Wheel / Z & X</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Mute Audio / Toggle Music</span>
                <span>M / B</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Hide Viewfinder OSD</span>
                <span>H</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={onTogglePause}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Resume</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onRecenter();
                  onTogglePause();
                }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded bg-white/8 hover:bg-white/15 border border-white/15 text-slate-200 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Return to Entry</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WEBGL FALLBACK */}
      {state.webglError && (
        <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center p-6 bg-[#06080b]">
          <div className="max-w-md rounded-lg bg-[#0d1218] border border-white/15 p-6 text-center">
            <div className="flex justify-center mb-4">
              <BrandMark className="w-12 h-12" />
            </div>
            <h2 className="text-lg font-semibold text-slate-100 mb-2">WebGL Context Unavailable</h2>
            <p className="text-sm text-slate-400 leading-relaxed">{state.webglError}</p>
          </div>
        </div>
      )}
    </div>
  );
};
