/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { CamcorderHUD } from './components/CamcorderHUD';
import { TouchControls } from './components/TouchControls';
import { DataCenterEngine } from './game/DataCenterEngine';
import { CamcorderState, TouchInputState } from './game/types';

const INITIAL_STATE: CamcorderState = {
  lightOn: true,
  nightVision: false,
  zoom: 1.0,
  muted: false,
  musicEnabled: true,
  isPointerLocked: false,
  isPaused: false,
  hasStarted: false,
  isTouchDevice: false,
  showTouchControls: false,
  hudHidden: false,
  tapeSeconds: 0,
  sectorCode: 'AA-10',
  zoneLabel: 'SERVICE CORRIDOR',
  glitchIntensity: 0,
  anomalyNearby: false,
  webglError: null,
};

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<DataCenterEngine | null>(null);
  const [camState, setCamState] = useState<CamcorderState>(INITIAL_STATE);

  useEffect(() => {
    const mountEl = canvasMountRef.current;
    if (!mountEl) return;

    const engine = new DataCenterEngine(mountEl, (nextState) => {
      setCamState(nextState);
    });
    engineRef.current = engine;

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStart = useCallback(() => engineRef.current?.startExperience(), []);
  const handleTogglePause = useCallback(() => engineRef.current?.togglePause(), []);
  const handleToggleLight = useCallback(() => engineRef.current?.toggleLight(), []);
  const handleToggleNightVision = useCallback(() => engineRef.current?.toggleNightVision(), []);
  const handleAdjustZoom = useCallback((delta: number) => engineRef.current?.adjustZoom(delta), []);
  const handleToggleMute = useCallback(() => engineRef.current?.toggleMute(), []);
  const handleToggleMusic = useCallback(() => engineRef.current?.toggleMusic(), []);
  const handleToggleHud = useCallback(() => engineRef.current?.toggleHud(), []);
  const handleToggleTouchControls = useCallback(() => engineRef.current?.toggleTouchControls(), []);
  const handleRecenter = useCallback(() => engineRef.current?.recenterOrigin(), []);
  const handleTouchInput = useCallback((partial: Partial<TouchInputState>) => {
    engineRef.current?.setTouchInput(partial);
  }, []);

  return (
    <main className="relative w-full h-full overflow-hidden bg-[#05070a]">
      {/* Isolated WebGL canvas container so React HUD re-renders never disturb the 3D scene */}
      <div
        ref={canvasMountRef}
        className="absolute inset-0 w-full h-full cursor-crosshair"
        aria-label="DATAROOM 97 3D Viewport"
      />

      {camState.hasStarted && !camState.isPaused && camState.showTouchControls && (
        <TouchControls
          lightOn={camState.lightOn}
          nightVision={camState.nightVision}
          onTouchInput={handleTouchInput}
          onToggleLight={handleToggleLight}
          onToggleNightVision={handleToggleNightVision}
          onAdjustZoom={handleAdjustZoom}
        />
      )}

      <CamcorderHUD
        state={camState}
        onStart={handleStart}
        onTogglePause={handleTogglePause}
        onToggleLight={handleToggleLight}
        onToggleNightVision={handleToggleNightVision}
        onAdjustZoom={handleAdjustZoom}
        onToggleMute={handleToggleMute}
        onToggleMusic={handleToggleMusic}
        onToggleHud={handleToggleHud}
        onToggleTouchControls={handleToggleTouchControls}
        onRecenter={handleRecenter}
      />
    </main>
  );
}
