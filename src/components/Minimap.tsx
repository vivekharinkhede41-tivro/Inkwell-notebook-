import React, { useEffect, useRef } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import { Camera, NotebookPage, PAGE_H, PAGE_W } from '../types/notebook';
import { renderNotebookPage } from '../utils/renderPage';

interface MinimapProps {
  page: NotebookPage;
  camera: Camera;
  vpW: number;
  vpH: number;
  expanded: boolean;
  onToggleExpand: () => void;
  onNavigate: (cx: number, cy: number) => void;
  onFitPage: () => void;
}

const MINI_W = 68;
const MINI_H = Math.round((MINI_W * PAGE_H) / PAGE_W);

export const Minimap: React.FC<MinimapProps> = ({
  page,
  camera,
  vpW,
  vpH,
  expanded,
  onToggleExpand,
  onNavigate,
  onFitPage,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    if (!expanded) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = MINI_W * dpr;
    canvas.height = MINI_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const scale = MINI_W / PAGE_W;
    renderNotebookPage(
      ctx,
      page,
      { cx: PAGE_W / 2, cy: PAGE_H / 2, scale },
      MINI_W,
      MINI_H,
      { drawDeskShadow: false }
    );

    // Draw saved zoom bookmark pins
    for (const bm of page.bookmarks) {
      ctx.fillStyle = '#D97706';
      ctx.beginPath();
      ctx.arc(bm.cx * scale, bm.cy * scale, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw active viewport rectangle (with minimum visible crosshair dot at 1000x!)
    const visW = (vpW / camera.scale) * scale;
    const visH = (vpH / camera.scale) * scale;
    const vx = camera.cx * scale - visW / 2;
    const vy = camera.cy * scale - visH / 2;

    if (visW < 5 || visH < 5) {
      const cx = Math.max(2, Math.min(MINI_W - 2, camera.cx * scale));
      const cy = Math.max(2, Math.min(MINI_H - 2, camera.cy * scale));
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy);
      ctx.lineTo(cx + 5, cy);
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx, cy + 5);
      ctx.stroke();
      ctx.fillStyle = '#1D4ED8';
      ctx.beginPath();
      ctx.arc(cx, cy, 2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(29, 78, 216, 0.14)';
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 1.5;
      ctx.fillRect(vx, vy, visW, visH);
      ctx.strokeRect(vx, vy, visW, visH);
    }
  }, [expanded, page, camera, vpW, vpH]);

  const jumpFromPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ny = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    onNavigate(nx * PAGE_W, ny * PAGE_H);
  };

  return (
    <div
      className="fixed bottom-3 right-3 z-20 flex flex-col items-end gap-1.5"
      style={{ bottom: 'max(10px, env(safe-area-inset-bottom))', right: 'max(10px, env(safe-area-inset-right))' }}
    >
      {expanded && (
        <div className="overflow-hidden rounded-xl border border-stone-300 bg-white shadow-lg">
          <canvas
            ref={canvasRef}
            style={{ width: MINI_W, height: MINI_H }}
            className="block touch-none cursor-crosshair"
            onPointerDown={(e) => {
              e.stopPropagation();
              draggingRef.current = true;
              e.currentTarget.setPointerCapture(e.pointerId);
              jumpFromPointer(e);
            }}
            onPointerMove={(e) => {
              if (!draggingRef.current) return;
              e.stopPropagation();
              jumpFromPointer(e);
            }}
            onPointerUp={(e) => {
              draggingRef.current = false;
              try {
                e.currentTarget.releasePointerCapture(e.pointerId);
              } catch {
                // ignore
              }
            }}
          />
          <button
            type="button"
            onClick={onFitPage}
            className="flex w-full items-center justify-center border-t border-stone-100 bg-stone-50 py-1 text-[10px] font-semibold text-blue-700 hover:bg-blue-50"
          >
            Fit Page
          </button>
        </div>
      )}

      <button
        type="button"
        onClick={onToggleExpand}
        aria-label={expanded ? 'Hide mini map' : 'Show mini map'}
        className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-white/92 text-stone-700 shadow-sm backdrop-blur-md hover:bg-stone-50"
      >
        {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
};
