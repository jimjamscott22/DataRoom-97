import React, { useRef, useState } from 'react';
import { Eye, Flashlight, ZoomIn, ZoomOut } from 'lucide-react';
import { TouchInputState } from '../game/types';

interface TouchControlsProps {
  lightOn: boolean;
  nightVision: boolean;
  onTouchInput: (input: Partial<TouchInputState>) => void;
  onToggleLight: () => void;
  onToggleNightVision: () => void;
  onAdjustZoom: (delta: number) => void;
}

const STICK_RADIUS = 46;

export const TouchControls: React.FC<TouchControlsProps> = ({
  lightOn,
  nightVision,
  onTouchInput,
  onToggleLight,
  onToggleNightVision,
  onAdjustZoom,
}) => {
  const stickRef = useRef<HTMLDivElement | null>(null);
  const stickPointerId = useRef<number | null>(null);
  const lookPointerId = useRef<number | null>(null);
  const lastLookPos = useRef<{ x: number; y: number }>({ x: 0, y: 0 });

  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [stickActive, setStickActive] = useState(false);

  const updateStick = (clientX: number, clientY: number) => {
    const el = stickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;

    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);

    if (dist > STICK_RADIUS) {
      dx = (dx / dist) * STICK_RADIUS;
      dy = (dy / dist) * STICK_RADIUS;
    }

    setKnobOffset({ x: dx, y: dy });

    const normX = dx / STICK_RADIUS;
    const normY = -dy / STICK_RADIUS; // Up on screen = forward (+1)
    const mag = Math.min(1, dist / STICK_RADIUS);

    onTouchInput({
      moveX: Math.abs(normX) < 0.08 ? 0 : normX,
      moveY: Math.abs(normY) < 0.08 ? 0 : normY,
      sprint: mag > 0.86,
    });
  };

  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    stickPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    setStickActive(true);
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    stickPointerId.current = null;
    setStickActive(false);
    setKnobOffset({ x: 0, y: 0 });
    onTouchInput({ moveX: 0, moveY: 0, sprint: false });
  };

  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    lookPointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    lastLookPos.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    const dx = e.clientX - lastLookPos.current.x;
    const dy = e.clientY - lastLookPos.current.y;
    lastLookPos.current = { x: e.clientX, y: e.clientY };
    onTouchInput({ lookDeltaX: dx, lookDeltaY: dy });
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    lookPointerId.current = null;
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-15">
      {/* Right-half invisible touch-look surface */}
      <div
        className="pointer-events-auto absolute top-16 right-0 bottom-20 left-1/2 touch-none"
        onPointerDown={handleLookDown}
        onPointerMove={handleLookMove}
        onPointerUp={handleLookUp}
        onPointerCancel={handleLookUp}
        aria-label="Drag to look around"
      />

      {/* Left Virtual Movement Thumbstick */}
      <div
        ref={stickRef}
        onPointerDown={handleStickDown}
        onPointerMove={handleStickMove}
        onPointerUp={handleStickUp}
        onPointerCancel={handleStickUp}
        className="pointer-events-auto fixed bottom-16 left-6 w-28 h-28 rounded-full bg-[#090d12]/70 border border-white/25 flex items-center justify-center touch-none"
        aria-label="Virtual movement thumbstick"
      >
        <div className="w-12 h-12 rounded-full border border-white/10 pointer-events-none" />
        <div
          className={`absolute w-11 h-11 rounded-full border transition-colors pointer-events-none ${
            stickActive
              ? 'bg-emerald-400/35 border-emerald-300/70'
              : 'bg-white/15 border-white/40'
          }`}
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>

      {/* Right Quick-Action Camcorder Touch Cluster */}
      <div className="pointer-events-auto fixed bottom-16 right-6 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onToggleLight}
          className={`w-12 h-12 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
            lightOn
              ? 'bg-amber-500/25 border-amber-400/50 text-amber-200'
              : 'bg-[#090d12]/80 border-white/20 text-slate-300'
          }`}
          aria-label="Toggle camcorder light"
        >
          <Flashlight className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={onToggleNightVision}
          className={`w-12 h-12 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
            nightVision
              ? 'bg-emerald-500/30 border-emerald-400/60 text-emerald-200'
              : 'bg-[#090d12]/80 border-white/20 text-slate-300'
          }`}
          aria-label="Toggle night vision"
        >
          <Eye className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => onAdjustZoom(-0.5)}
          className="w-12 h-12 rounded-lg flex items-center justify-center bg-[#090d12]/80 border border-white/20 text-slate-200 active:bg-white/15 cursor-pointer"
          aria-label="Zoom out"
        >
          <ZoomOut className="w-5 h-5" />
        </button>

        <button
          type="button"
          onClick={() => onAdjustZoom(0.5)}
          className="w-12 h-12 rounded-lg flex items-center justify-center bg-[#090d12]/80 border border-white/20 text-slate-200 active:bg-white/15 cursor-pointer"
          aria-label="Zoom in"
        >
          <ZoomIn className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
};
