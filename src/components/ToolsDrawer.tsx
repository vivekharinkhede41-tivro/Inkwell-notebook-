import React from 'react';
import {
  Circle,
  Diamond,
  Eraser,
  Highlighter,
  ImagePlus,
  Minus,
  MoveRight,
  Paintbrush,
  PenTool,
  Pencil,
  SlidersHorizontal,
  Square,
  Type,
  X,
} from 'lucide-react';
import {
  BrushTool,
  EraserMode,
  INK_COLORS,
  ShapeKind,
  ToolType,
} from '../types/notebook';

interface ToolsDrawerProps {
  open: boolean;
  onClose: () => void;
  activeTool: ToolType;
  setActiveTool: (t: ToolType) => void;
  eraserMode: EraserMode;
  setEraserMode: (m: EraserMode) => void;
  shapeKind: ShapeKind;
  setShapeKind: (k: ShapeKind) => void;
  shapeFill: boolean;
  setShapeFill: (v: boolean) => void;
  inkColor: string;
  setInkColor: (c: string) => void;
  strokeWidthPx: number;
  setStrokeWidthPx: (w: number) => void;
  strokeOpacity: number;
  setStrokeOpacity: (o: number) => void;
  zoomFactor: number;
  imageCount: number;
  onAddImageClick: () => void;
  onEditImageClick: () => void;
}

const BRUSHES: { id: BrushTool; label: string; icon: React.ReactNode }[] = [
  { id: 'pen', label: 'Pen', icon: <PenTool className="w-4 h-4" /> },
  { id: 'pencil', label: 'Pencil', icon: <Pencil className="w-4 h-4" /> },
  { id: 'paint', label: 'Paint', icon: <Paintbrush className="w-4 h-4" /> },
  { id: 'highlighter', label: 'Marker', icon: <Highlighter className="w-4 h-4" /> },
];

const SHAPES: { id: ShapeKind; label: string; icon: React.ReactNode }[] = [
  { id: 'rect', label: 'Rect', icon: <Square className="w-4 h-4" /> },
  { id: 'roundRect', label: 'Box', icon: <Square className="w-4 h-4 rounded-sm" /> },
  { id: 'ellipse', label: 'Oval', icon: <Circle className="w-4 h-4" /> },
  { id: 'diamond', label: 'Flow', icon: <Diamond className="w-4 h-4" /> },
  { id: 'line', label: 'Line', icon: <Minus className="w-4 h-4 -rotate-45" /> },
  { id: 'arrow', label: 'Arrow', icon: <MoveRight className="w-4 h-4" /> },
];

export const ToolsDrawer: React.FC<ToolsDrawerProps> = ({
  open,
  onClose,
  activeTool,
  setActiveTool,
  eraserMode,
  setEraserMode,
  shapeKind,
  setShapeKind,
  shapeFill,
  setShapeFill,
  inkColor,
  setInkColor,
  strokeWidthPx,
  setStrokeWidthPx,
  strokeOpacity,
  setStrokeOpacity,
  zoomFactor,
  imageCount,
  onAddImageClick,
  onEditImageClick,
}) => {
  if (!open) return null;

  const isBrush =
    activeTool === 'pen' ||
    activeTool === 'pencil' ||
    activeTool === 'paint' ||
    activeTool === 'highlighter';

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/25 backdrop-blur-[1px]"
        onClick={onClose}
      />

      {/* Drawer */}
      <aside
        className="relative z-10 flex h-full w-[290px] max-w-[84vw] flex-col bg-white shadow-2xl border-r border-stone-200 overflow-y-auto no-scrollbar"
        style={{ paddingTop: 'max(10px, env(safe-area-inset-top))', paddingBottom: 'max(14px, env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center justify-between px-4 pb-3 border-b border-stone-100">
          <h2 className="text-sm font-semibold text-stone-900">Tools & Ink</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close tools menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-5 p-4">
          {/* Brushes */}
          <section>
            <div className="text-[11px] font-semibold text-stone-500 mb-2">Brushes</div>
            <div className="grid grid-cols-4 gap-1.5">
              {BRUSHES.map((b) => {
                const active = activeTool === b.id;
                return (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(b.id);
                      onClose();
                    }}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-[10px] font-medium transition-colors ${
                      active
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                    }`}
                  >
                    {b.icon}
                    <span>{b.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Eraser & Text & Shapes */}
          <section>
            <div className="text-[11px] font-semibold text-stone-500 mb-2">Edit & Insert</div>
            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActiveTool('eraser');
                  onClose();
                }}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-[10px] font-medium transition-colors ${
                  activeTool === 'eraser'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <Eraser className="w-4 h-4" />
                <span>Eraser</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTool('shape');
                }}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-[10px] font-medium transition-colors ${
                  activeTool === 'shape'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <Square className="w-4 h-4" />
                <span>Shapes</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveTool('text');
                  onClose();
                }}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-[10px] font-medium transition-colors ${
                  activeTool === 'text'
                    ? 'border-blue-600 bg-blue-50 text-blue-700'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <Type className="w-4 h-4" />
                <span>Text</span>
              </button>
            </div>

            {/* Eraser mode */}
            {activeTool === 'eraser' && (
              <div className="mt-2.5 flex items-center gap-1 rounded-lg bg-stone-100 p-1">
                <button
                  type="button"
                  onClick={() => setEraserMode('area')}
                  className={`flex-1 rounded-md py-1.5 text-[11px] font-medium transition-colors ${
                    eraserMode === 'area' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                  }`}
                >
                  Fine Erase
                </button>
                <button
                  type="button"
                  onClick={() => setEraserMode('stroke')}
                  className={`flex-1 rounded-md py-1.5 text-[11px] font-medium transition-colors ${
                    eraserMode === 'stroke' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600'
                  }`}
                >
                  Whole Stroke
                </button>
              </div>
            )}

            {/* Shape picker */}
            {activeTool === 'shape' && (
              <div className="mt-2.5 space-y-2 rounded-xl border border-stone-200 bg-stone-50 p-2.5">
                <div className="grid grid-cols-3 gap-1.5">
                  {SHAPES.map((sh) => (
                    <button
                      key={sh.id}
                      type="button"
                      onClick={() => {
                        setShapeKind(sh.id);
                        onClose();
                      }}
                      className={`flex items-center justify-center gap-1 rounded-lg border py-1.5 text-[10px] font-medium ${
                        shapeKind === sh.id
                          ? 'border-blue-600 bg-blue-600 text-white'
                          : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      {sh.icon}
                      <span>{sh.label}</span>
                    </button>
                  ))}
                </div>
                <label className="flex items-center justify-between text-[11px] text-stone-700 px-0.5 cursor-pointer">
                  <span>Fill shape with soft tint</span>
                  <input
                    type="checkbox"
                    checked={shapeFill}
                    onChange={(e) => setShapeFill(e.target.checked)}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                </label>
              </div>
            )}
          </section>

          {/* Ink color */}
          <section>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold text-stone-500">Ink Color</span>
              <span className="font-mono text-[10px] text-stone-400 uppercase">{inkColor}</span>
            </div>
            <div className="grid grid-cols-6 gap-2 items-center">
              {INK_COLORS.map((c) => {
                const selected = inkColor.toLowerCase() === c.toLowerCase();
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setInkColor(c)}
                    aria-label={`Select color ${c}`}
                    className={`h-8 w-8 rounded-full border transition-transform ${
                      selected
                        ? 'scale-110 ring-2 ring-blue-600 ring-offset-2 border-stone-300'
                        : 'border-stone-300 hover:scale-105'
                    }`}
                    style={{ backgroundColor: c }}
                  />
                );
              })}
              <label
                title="Custom ink color"
                className="relative flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-dashed border-stone-400 bg-gradient-to-tr from-rose-400 via-amber-300 to-sky-400"
              >
                <input
                  type="color"
                  value={inkColor}
                  onChange={(e) => setInkColor(e.target.value)}
                  className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                />
              </label>
            </div>
          </section>

          {/* Stroke thickness & live preview */}
          <section className="space-y-3">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-semibold text-stone-500">
                  {activeTool === 'eraser' ? 'Eraser Size' : 'Thickness'}
                </span>
                <span className="font-mono text-[11px] text-stone-700 tabular-nums">
                  {strokeWidthPx.toFixed(1)} px
                </span>
              </div>
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={activeTool === 'eraser' ? 6 : 0.8}
                  max={activeTool === 'eraser' ? 48 : 30}
                  step={activeTool === 'eraser' ? 1 : 0.2}
                  value={strokeWidthPx}
                  onChange={(e) => setStrokeWidthPx(parseFloat(e.target.value))}
                  className="studio-slider flex-1"
                />
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-stone-100">
                  <span
                    className="rounded-full"
                    style={{
                      width: `${Math.max(3, Math.min(26, strokeWidthPx))}px`,
                      height: `${Math.max(3, Math.min(26, strokeWidthPx))}px`,
                      backgroundColor: activeTool === 'eraser' ? '#94a3b8' : inkColor,
                      opacity: activeTool === 'highlighter' ? Math.min(0.45, strokeOpacity) : strokeOpacity,
                    }}
                  />
                </div>
              </div>
              {zoomFactor > 1.5 && activeTool !== 'eraser' && (
                <p className="mt-1.5 text-[10px] leading-snug text-blue-700">
                  Writing at {zoomFactor >= 10 ? Math.round(zoomFactor) : zoomFactor.toFixed(1)}× zoom creates micro HD notes that stay sharp at full zoom.
                </p>
              )}
            </div>

            {(isBrush || activeTool === 'shape') && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-semibold text-stone-500">Opacity</span>
                  <span className="font-mono text-[11px] text-stone-700 tabular-nums">
                    {Math.round(strokeOpacity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={strokeOpacity}
                  onChange={(e) => setStrokeOpacity(parseFloat(e.target.value))}
                  className="studio-slider"
                />
              </div>
            )}
          </section>

          {/* Images */}
          <section className="pt-2 border-t border-stone-100">
            <div className="text-[11px] font-semibold text-stone-500 mb-2">Images</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onAddImageClick();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-3 py-2.5 text-xs font-medium text-white hover:bg-blue-700 active:scale-[0.98] transition"
              >
                <ImagePlus className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">Add image</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onEditImageClick();
                }}
                disabled={imageCount === 0}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2.5 text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-40 transition"
              >
                <SlidersHorizontal className="w-4 h-4 shrink-0" />
                <span className="whitespace-nowrap">
                  Edit{imageCount > 0 ? ` (${imageCount})` : ''}
                </span>
              </button>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
