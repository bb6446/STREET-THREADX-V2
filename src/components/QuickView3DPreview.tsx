import React, { useEffect, useRef, useState } from 'react';
import { Pause, Play, RotateCcw, Move3d } from 'lucide-react';
import { Product } from '../../types';
import { EDITORIAL_ASSETS } from '../assets/editorialAssets';

interface QuickView3DPreviewProps {
  product: Product;
  isDark: boolean;
  activeColor?: string;
}

export const QuickView3DPreview: React.FC<QuickView3DPreviewProps> = ({
  product,
  isDark,
  activeColor,
}) => {
  const [isAutoOrbiting, setIsAutoOrbiting] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    return !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  });
  const [yaw, setYaw] = useState<number>(-14);
  const [pitch, setPitch] = useState<number>(6);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    startYaw: number;
    startPitch: number;
  }>({
    active: false,
    startX: 0,
    startY: 0,
    startYaw: -14,
    startPitch: 6,
  });
  const yawRef = useRef<number>(yaw);
  yawRef.current = yaw;

  const frontImage = product.images?.[0] || EDITORIAL_ASSETS.heroModel;
  const backImage = product.images?.[1] || product.images?.[0] || EDITORIAL_ASSETS.baseTee;

  // Auto-orbit animation loop (disabled cleanly when paused or while dragging)
  useEffect(() => {
    if (!isAutoOrbiting || isDragging) return;
    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(48, now - lastTime);
      lastTime = now;
      setYaw((prev) => {
        const next = prev + dt * 0.032;
        return next >= 360 ? next - 360 : next;
      });
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isAutoOrbiting, isDragging]);

  // Lightweight 3D turntable ring & floor studio light canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = canvas.clientWidth || 360;
    const height = canvas.clientHeight || 380;
    if (canvas.width !== Math.floor(width * dpr) || canvas.height !== Math.floor(height * dpr)) {
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);
    ctx.clearRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height * 0.84;
    const rx = Math.min(130, width * 0.36);
    const ry = 22;

    // Ambient spotlight aura
    const glow = ctx.createRadialGradient(cx, height * 0.44, 18, cx, height * 0.48, width * 0.52);
    if (isDark) {
      glow.addColorStop(0, 'rgba(0, 85, 255, 0.20)');
      glow.addColorStop(0.55, 'rgba(255, 255, 255, 0.05)');
      glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      glow.addColorStop(0, 'rgba(250, 237, 235, 0.95)');
      glow.addColorStop(0.6, 'rgba(24, 24, 27, 0.04)');
      glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    }
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    // Subtle floor shadow under floating garment card
    const shadow = ctx.createRadialGradient(cx, cy, 4, cx, cy, rx * 0.9);
    shadow.addColorStop(0, isDark ? 'rgba(0, 0, 0, 0.72)' : 'rgba(17, 17, 17, 0.22)');
    shadow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.92, ry * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();

    // Turntable calibration ring with rotating tick marks synced to yaw
    ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(24, 24, 27, 0.16)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    const rad = (yaw * Math.PI) / 180;
    for (let i = 0; i < 12; i++) {
      const a = rad + (i * Math.PI * 2) / 12;
      const x1 = cx + Math.cos(a) * (rx - 4);
      const y1 = cy + Math.sin(a) * (ry - 1.5);
      const x2 = cx + Math.cos(a) * (rx + 4);
      const y2 = cy + Math.sin(a) * (ry + 1.5);
      ctx.strokeStyle =
        i === 0
          ? isDark
            ? '#3b82f6'
            : '#111111'
          : isDark
          ? 'rgba(255, 255, 255, 0.22)'
          : 'rgba(24, 24, 27, 0.2)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }

    ctx.restore();
  }, [yaw, isDark]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      active: true,
      startX: e.clientX,
      startY: e.clientY,
      startYaw: yawRef.current,
      startPitch: pitch,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    setYaw(dragRef.current.startYaw + dx * 0.55);
    setPitch(Math.max(-14, Math.min(14, dragRef.current.startPitch - dy * 0.16)));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    setIsDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if capture already released
    }
  };

  const normalizedYaw = ((yaw % 360) + 360) % 360;
  const glareShift = 50 + Math.sin((normalizedYaw * Math.PI) / 180) * 32;

  return (
    <div
      className={`relative w-full h-[290px] sm:h-[380px] select-none overflow-hidden touch-none ${
        isDragging ? 'cursor-grabbing' : 'cursor-grab'
      }`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      aria-label={`Interactive 3D turntable preview for ${product.name}. Drag to rotate.`}
    >
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      {/* 3D Perspective Stage */}
      <div
        className="relative z-10 w-full h-full flex items-center justify-center pb-8"
        style={{ perspective: '1050px' }}
      >
        <div
          className="relative w-[190px] sm:w-[230px] aspect-[3/4] transition-transform duration-75 will-change-transform"
          style={{
            transformStyle: 'preserve-3d',
            transform: `rotateX(${pitch.toFixed(2)}deg) rotateY(${yaw.toFixed(2)}deg)`,
          }}
        >
          {/* Front Face */}
          <div
            className={`absolute inset-0 overflow-hidden border shadow-xl ${
              isDark
                ? 'bg-zinc-900 border-zinc-700'
                : 'bg-white border-zinc-200'
            }`}
            style={{ backfaceVisibility: 'hidden' }}
          >
            <img
              src={frontImage}
              alt={`${product.name} front 3D angle`}
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `linear-gradient(115deg, transparent ${Math.max(5, glareShift - 24)}%, rgba(255,255,255,0.22) ${glareShift}%, transparent ${Math.min(95, glareShift + 24)}%)`,
              }}
            />
          </div>

          {/* Back Face (rotates smoothly into view past 90deg) */}
          <div
            className={`absolute inset-0 overflow-hidden border shadow-xl ${
              isDark
                ? 'bg-zinc-900 border-zinc-700'
                : 'bg-white border-zinc-200'
            }`}
            style={{
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg)',
            }}
          >
            <img
              src={backImage}
              alt={`${product.name} alternate 3D angle`}
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover pointer-events-none"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `linear-gradient(115deg, transparent ${Math.max(5, 100 - glareShift - 24)}%, rgba(255,255,255,0.18) ${100 - glareShift}%, transparent ${Math.min(95, 100 - glareShift + 24)}%)`,
              }}
            />
          </div>
        </div>
      </div>

      {/* Bottom Interactive Turntable Controls */}
      <div
        className="absolute bottom-2.5 inset-x-3 z-20 flex items-center justify-between gap-2 pointer-events-none"
      >
        <div
          className={`pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium border ${
            isDark
              ? 'bg-zinc-950/90 border-zinc-800 text-zinc-200'
              : 'bg-white/95 border-zinc-200 text-zinc-700'
          }`}
        >
          <Move3d size={13} aria-hidden="true" />
          <span className="font-mono tabular-nums">{Math.round(normalizedYaw)}°</span>
          {activeColor && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[80px]">{activeColor}</span>
            </>
          )}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsAutoOrbiting((prev) => !prev);
            }}
            aria-label={isAutoOrbiting ? 'Pause 3D orbit' : 'Resume 3D orbit'}
            className={`min-h-[34px] px-2.5 py-1 text-[11px] font-semibold border inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
              isDark
                ? 'bg-zinc-950/90 border-zinc-700 text-white hover:bg-zinc-800'
                : 'bg-white/95 border-zinc-300 text-zinc-900 hover:bg-zinc-100'
            }`}
          >
            {isAutoOrbiting ? <Pause size={12} /> : <Play size={12} />}
            <span>{isAutoOrbiting ? 'Pause' : 'Orbit'}</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setYaw(-14);
              setPitch(6);
            }}
            aria-label="Reset 3D angle"
            title="Reset angle"
            className={`min-h-[34px] w-[34px] flex items-center justify-center border transition-colors cursor-pointer ${
              isDark
                ? 'bg-zinc-950/90 border-zinc-700 text-zinc-200 hover:bg-zinc-800 hover:text-white'
                : 'bg-white/95 border-zinc-300 text-zinc-700 hover:bg-zinc-100 hover:text-zinc-900'
            }`}
          >
            <RotateCcw size={13} />
          </button>
        </div>
      </div>
    </div>
  );
};

export default QuickView3DPreview;
