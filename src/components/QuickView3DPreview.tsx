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

  // Lightweight 3D turntable plinth, ambient occlusion, and soft studio light canvas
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

    const rad = (yaw * Math.PI) / 180;
    const sinYaw = Math.sin(rad);
    const absCos = Math.abs(Math.cos(rad));
    const cx = width / 2;
    const cy = height * 0.84;
    const rx = Math.min(132, width * 0.36);
    const ry = 22;

    // 1. Soft overhead studio key-light dome (tracks subtle yaw/pitch offset)
    const keySpotX = cx - sinYaw * 34;
    const keySpotY = height * 0.24 - pitch * 1.4;
    const keyGlow = ctx.createRadialGradient(keySpotX, keySpotY, 12, cx, height * 0.44, width * 0.62);
    if (isDark) {
      keyGlow.addColorStop(0, 'rgba(148, 197, 255, 0.14)');
      keyGlow.addColorStop(0.38, 'rgba(0, 85, 255, 0.15)');
      keyGlow.addColorStop(0.72, 'rgba(255, 255, 255, 0.03)');
      keyGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      keyGlow.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
      keyGlow.addColorStop(0.45, 'rgba(250, 237, 235, 0.85)');
      keyGlow.addColorStop(0.8, 'rgba(24, 24, 27, 0.03)');
      keyGlow.addColorStop(1, 'rgba(255, 255, 255, 0)');
    }
    ctx.fillStyle = keyGlow;
    ctx.fillRect(0, 0, width, height);

    // 2. Subtle matte turntable plinth fill + outer ambient falloff
    const plinthGrad = ctx.createRadialGradient(cx, cy - 4, 10, cx, cy, rx * 1.1);
    if (isDark) {
      plinthGrad.addColorStop(0, 'rgba(255, 255, 255, 0.05)');
      plinthGrad.addColorStop(0.75, 'rgba(255, 255, 255, 0.015)');
      plinthGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    } else {
      plinthGrad.addColorStop(0, 'rgba(24, 24, 27, 0.05)');
      plinthGrad.addColorStop(0.8, 'rgba(24, 24, 27, 0.02)');
      plinthGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    }
    ctx.fillStyle = plinthGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 1.04, ry * 1.08, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Soft directional penumbra shadow (shifts opposite key light & scales with silhouette width)
    const silhouetteScale = 0.42 + 0.58 * absCos;
    const penumbraX = cx + sinYaw * 14;
    const penumbraRx = rx * 0.92 * silhouetteScale;
    const penumbraRy = ry * (0.78 + (pitch / 40) * 0.15);
    const penumbra = ctx.createRadialGradient(penumbraX, cy, 4, penumbraX, cy, Math.max(24, penumbraRx));
    penumbra.addColorStop(0, isDark ? 'rgba(0, 0, 0, 0.68)' : 'rgba(17, 17, 22, 0.22)');
    penumbra.addColorStop(0.55, isDark ? 'rgba(0, 0, 0, 0.34)' : 'rgba(17, 17, 22, 0.09)');
    penumbra.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = penumbra;
    ctx.beginPath();
    ctx.ellipse(penumbraX, cy + 1, penumbraRx, penumbraRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4. Tight Ground Contact Ambient Occlusion (AO) core directly beneath the garment base
    const aoRx = rx * (0.28 + 0.44 * absCos);
    const aoRy = ry * 0.34;
    const contactAo = ctx.createRadialGradient(cx + sinYaw * 5, cy - 1, 2, cx + sinYaw * 5, cy - 1, Math.max(16, aoRx));
    contactAo.addColorStop(0, isDark ? 'rgba(0, 0, 0, 0.88)' : 'rgba(15, 15, 20, 0.36)');
    contactAo.addColorStop(0.6, isDark ? 'rgba(0, 0, 0, 0.42)' : 'rgba(15, 15, 20, 0.14)');
    contactAo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = contactAo;
    ctx.beginPath();
    ctx.ellipse(cx + sinYaw * 5, cy - 1, aoRx, aoRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // 5. Turntable calibration ring with rotating tick marks synced to yaw
    ctx.strokeStyle = isDark ? 'rgba(255, 255, 255, 0.16)' : 'rgba(24, 24, 27, 0.16)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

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
  }, [yaw, pitch, isDark]);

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
  const radYaw = (normalizedYaw * Math.PI) / 180;
  const sinYaw = Math.sin(radYaw);
  const cosYaw = Math.cos(radYaw);
  const rimIntensity = Math.pow(1 - Math.abs(cosYaw), 1.4);

  // World-space light coordinates projected onto front and back faces
  const frontLightX = 50 - sinYaw * 36;
  const backLightX = 50 + sinYaw * 36;
  const lightY = 26 - pitch * 1.5;
  const shadowSweepAngle = 92 + sinYaw * 42;
  const backShadowSweepAngle = 92 - sinYaw * 42;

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
          {/* Subtle inner core thickness plane for realistic depth near 90° edges */}
          <div
            aria-hidden="true"
            className={`absolute inset-0 pointer-events-none ${
              isDark ? 'bg-zinc-800/90' : 'bg-zinc-300/90'
            }`}
            style={{
              transform: 'translateZ(0px)',
            }}
          />

          {/* Front Face */}
          <div
            className={`absolute inset-0 overflow-hidden border ${
              isDark
                ? 'bg-zinc-900 border-zinc-700/90'
                : 'bg-white border-zinc-200/90'
            }`}
            style={{
              backfaceVisibility: 'hidden',
              transform: 'translateZ(2px)',
              boxShadow: isDark
                ? '0 22px 40px -12px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.12)'
                : '0 20px 36px -12px rgba(17, 17, 22, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
            }}
          >
            <img
              src={frontImage}
              alt={`${product.name} front 3D angle`}
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover pointer-events-none"
            />

            {/* Soft Material Ambient Occlusion (perimeter vignette + bottom seam shadow) */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: isDark
                  ? 'radial-gradient(ellipse at 50% 44%, transparent 52%, rgba(0, 0, 0, 0.28) 100%), linear-gradient(to top, rgba(0, 0, 0, 0.34) 0%, transparent 28%)'
                  : 'radial-gradient(ellipse at 50% 44%, transparent 56%, rgba(17, 17, 22, 0.14) 100%), linear-gradient(to top, rgba(17, 17, 22, 0.18) 0%, transparent 26%)',
              }}
            />

            {/* Soft Directional Key Light + Grazing Rim Falloff */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `
                  radial-gradient(circle at ${frontLightX.toFixed(1)}% ${lightY.toFixed(1)}%, rgba(255, 255, 255, ${isDark ? 0.24 : 0.3}) 0%, rgba(255, 255, 255, 0.06) 38%, transparent 70%),
                  linear-gradient(${shadowSweepAngle.toFixed(1)}deg, rgba(0, 0, 0, ${0.14 + Math.max(0, sinYaw) * 0.16}) 0%, transparent 48%, rgba(255, 255, 255, ${(0.08 + rimIntensity * 0.18).toFixed(3)}) 94%)
                `,
              }}
            />

            {/* Subtle rim highlight ring around beveled garment frame */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                boxShadow: `inset 0 0 18px rgba(0, 0, 0, ${isDark ? 0.42 : 0.14}), inset ${(-sinYaw * 2).toFixed(2)}px 1px 0 rgba(255, 255, 255, ${(0.12 + rimIntensity * 0.22).toFixed(3)})`,
              }}
            />
          </div>

          {/* Back Face (rotates smoothly into view past 90deg with matched world lighting) */}
          <div
            className={`absolute inset-0 overflow-hidden border ${
              isDark
                ? 'bg-zinc-900 border-zinc-700/90'
                : 'bg-white border-zinc-200/90'
            }`}
            style={{
              backfaceVisibility: 'hidden',
              transform: 'rotateY(180deg) translateZ(2px)',
              boxShadow: isDark
                ? '0 22px 40px -12px rgba(0, 0, 0, 0.78), inset 0 1px 0 rgba(255, 255, 255, 0.12)'
                : '0 20px 36px -12px rgba(17, 17, 22, 0.24), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
            }}
          >
            <img
              src={backImage}
              alt={`${product.name} alternate 3D angle`}
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover pointer-events-none"
            />

            {/* Soft Material Ambient Occlusion */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: isDark
                  ? 'radial-gradient(ellipse at 50% 44%, transparent 52%, rgba(0, 0, 0, 0.28) 100%), linear-gradient(to top, rgba(0, 0, 0, 0.34) 0%, transparent 28%)'
                  : 'radial-gradient(ellipse at 50% 44%, transparent 56%, rgba(17, 17, 22, 0.14) 100%), linear-gradient(to top, rgba(17, 17, 22, 0.18) 0%, transparent 26%)',
              }}
            />

            {/* Soft Directional Key Light + Grazing Rim Falloff */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                background: `
                  radial-gradient(circle at ${backLightX.toFixed(1)}% ${lightY.toFixed(1)}%, rgba(255, 255, 255, ${isDark ? 0.22 : 0.26}) 0%, rgba(255, 255, 255, 0.05) 38%, transparent 70%),
                  linear-gradient(${backShadowSweepAngle.toFixed(1)}deg, rgba(0, 0, 0, ${0.14 + Math.max(0, -sinYaw) * 0.16}) 0%, transparent 48%, rgba(255, 255, 255, ${(0.08 + rimIntensity * 0.18).toFixed(3)}) 94%)
                `,
              }}
            />

            {/* Subtle rim highlight ring */}
            <div
              aria-hidden="true"
              className="absolute inset-0 pointer-events-none"
              style={{
                boxShadow: `inset 0 0 18px rgba(0, 0, 0, ${isDark ? 0.42 : 0.14}), inset ${(sinYaw * 2).toFixed(2)}px 1px 0 rgba(255, 255, 255, ${(0.12 + rimIntensity * 0.22).toFixed(3)})`,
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
