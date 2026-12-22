import React from 'react';
import {
  Eraser,
  Highlighter,
  Image as ImageIcon,
  ImagePlus,
  Menu,
  MoreVertical,
  Paintbrush,
  PenTool,
  Pencil,
  Redo2,
  Shapes,
  Type,
  Undo2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { ToolType } from '../types/notebook';

interface TopBarProps {
  activeTool: ToolType;
  inkColor: string;
  pageIndex: number;
  pageCount: number;
  zoomFactor: number;
  canUndo: boolean;
  canRedo: boolean;
  isDarkPaper: boolean;
  onOpenTools: () => void;
  onOpenPageMenu: () => void;
  onQuickToggleEraser: () => void;
  onQuickSelectPen: () => void;
  onQuickTypeText: () => void;
  onQuickAddImage: () => void;
  onUndo: () => void;
  onRedo: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitPage: () => void;
}

function formatZoom(z: number): string {
  if (z >= 100) return `${Math.round(z)}×`;
  if (z >= 10) return `${z.toFixed(0)}×`;
  return `${z.toFixed(1)}×`;
}

function ToolGlyph({ tool }: { tool: ToolType }) {
  switch (tool) {
    case 'pen':
      return <PenTool className="w-3.5 h-3.5" />;
    case 'pencil':
      return <Pencil className="w-3.5 h-3.5" />;
    case 'paint':
      return <Paintbrush className="w-3.5 h-3.5" />;
    case 'highlighter':
      return <Highlighter className="w-3.5 h-3.5" />;
    case 'eraser':
      return <Eraser className="w-3.5 h-3.5" />;
    case 'shape':
      return <Shapes className="w-3.5 h-3.5" />;
    case 'text':
      return <Type className="w-3.5 h-3.5" />;
    case 'image-edit':
      return <ImageIcon className="w-3.5 h-3.5" />;
  }
}

export const TopBar: React.FC<TopBarProps> = ({
  activeTool,
  inkColor,
  pageIndex,
  pageCount,
  zoomFactor,
  canUndo,
  canRedo,
  isDarkPaper,
  onOpenTools,
  onOpenPageMenu,
  onQuickToggleEraser,
  onQuickSelectPen,
  onQuickTypeText,
  onQuickAddImage,
  onUndo,
  onRedo,
  onZoomIn,
  onZoomOut,
  onFitPage,
}) => {
  const surface = isDarkPaper
    ? 'bg-[#1c212c]/92 border-white/12 text-slate-100'
    : 'bg-white/94 border-stone-900/10 text-[#1a1d21]';

  const divider = isDarkPaper ? 'border-white/10' : 'border-stone-900/8';
  const btnHover = isDarkPaper ? 'hover:bg-white/10 active:bg-white/15' : 'hover:bg-stone-900/8 active:bg-stone-900/12';

  return (
    <header
      className="pointer-events-none fixed top-0 left-0 right-0 z-30 flex items-center justify-between gap-2 px-2 pt-2"
      style={{ paddingTop: 'max(8px, env(safe-area-inset-top))' }}
    >
      {/* Top-left: Three lines menu + direct Text typing + quick Pen/Eraser/Undo/Redo */}
      <div className="pointer-events-auto flex items-center gap-1.5 min-w-0">
        <div className={`flex items-center rounded-xl border shadow-sm backdrop-blur-md ${surface}`}>
          <button
            type="button"
            onClick={onOpenTools}
            aria-label="Open tools menu"
            title="All tools & brushes"
            className={`flex h-9 w-9 items-center justify-center rounded-l-xl transition-colors ${btnHover}`}
          >
            <Menu className="w-4 h-4" />
          </button>

          {/* Direct Pen / Active brush button */}
          <button
            type="button"
            onClick={onQuickSelectPen}
            aria-label="Pen tool"
            title="Draw with pen (P)"
            className={`relative flex h-9 w-8 items-center justify-center border-l transition-colors ${divider} ${
              activeTool === 'pen' || activeTool === 'pencil' || activeTool === 'paint' || activeTool === 'highlighter'
                ? 'bg-blue-600 text-white'
                : btnHover
            }`}
          >
            <ToolGlyph tool={activeTool === 'eraser' || activeTool === 'text' || activeTool === 'image-edit' ? 'pen' : activeTool} />
            <span
              className="absolute bottom-1 right-1 h-1.5 w-1.5 rounded-full ring-1 ring-white/80"
              style={{ backgroundColor: inkColor }}
            />
          </button>

          {/* Direct visible Text Typing button (requested right outside!) */}
          <button
            type="button"
            onClick={onQuickTypeText}
            aria-label="Type text on page"
            title="Type text (T)"
            className={`flex h-9 items-center gap-1 px-2 border-l transition-colors ${divider} ${
              activeTool === 'text'
                ? 'bg-blue-600 text-white'
                : btnHover
            }`}
          >
            <Type className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline text-[11px] font-semibold whitespace-nowrap">Text</span>
          </button>

          {/* Quick Eraser */}
          <button
            type="button"
            onClick={onQuickToggleEraser}
            aria-label={activeTool === 'eraser' ? 'Switch back to pen' : 'Eraser tool'}
            title="Eraser (E)"
            className={`flex h-9 w-8 items-center justify-center border-l transition-colors ${divider} ${
              activeTool === 'eraser' ? 'bg-blue-600 text-white' : btnHover
            }`}
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>

          {/* Desktop/Tablet direct Add Image button */}
          <button
            type="button"
            onClick={onQuickAddImage}
            aria-label="Add image"
            title="Add photo or diagram"
            className={`hidden md:flex h-9 w-8 items-center justify-center border-l transition-colors ${divider} ${btnHover}`}
          >
            <ImagePlus className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onUndo}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo (Ctrl+Z)"
            className={`flex h-9 w-8 items-center justify-center border-l transition-colors disabled:opacity-30 ${divider} ${btnHover}`}
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={onRedo}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo (Ctrl+Y)"
            className={`flex h-9 w-8 items-center justify-center rounded-r-xl border-l transition-colors disabled:opacity-30 ${divider} ${btnHover}`}
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center: Compact Page & Zoom readout (+ direct Zoom − / + on tablet/laptop/PC) */}
      <div className={`pointer-events-auto flex items-center rounded-xl border shadow-sm backdrop-blur-md shrink-0 ${surface}`}>
        <button
          type="button"
          onClick={onZoomOut}
          aria-label="Zoom out"
          title="Zoom out (-)"
          className={`hidden sm:flex h-8 w-8 items-center justify-center rounded-l-xl transition-colors ${btnHover}`}
        >
          <ZoomOut className="w-3.5 h-3.5" />
        </button>

        <button
          type="button"
          onClick={onFitPage}
          title="Tap to fit full page (0)"
          className={`flex h-8 items-center gap-1.5 px-2.5 text-[11px] font-medium transition-colors tabular-nums sm:border-x ${divider} ${btnHover} rounded-xl sm:rounded-none`}
        >
          <span className="whitespace-nowrap">
            {pageIndex + 1}/{pageCount}
          </span>
          <span aria-hidden="true" className="opacity-35">
            ·
          </span>
          <span className={`font-mono whitespace-nowrap ${zoomFactor > 1.05 ? (isDarkPaper ? 'text-blue-400 font-semibold' : 'text-blue-600 font-semibold') : ''}`}>
            {formatZoom(zoomFactor)}
          </span>
        </button>

        <button
          type="button"
          onClick={onZoomIn}
          aria-label="Zoom in"
          title="Zoom in (+)"
          className={`hidden sm:flex h-8 w-8 items-center justify-center rounded-r-xl transition-colors ${btnHover}`}
        >
          <ZoomIn className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Top-right: Three dots menu */}
      <div className="pointer-events-auto flex items-center shrink-0">
        <button
          type="button"
          onClick={onOpenPageMenu}
          aria-label="Open page, export, and zoom menu"
          title="Pages, Zoom & Download"
          className={`flex h-9 w-9 items-center justify-center rounded-xl border shadow-sm backdrop-blur-md transition-colors ${surface} ${btnHover}`}
        >
          <MoreVertical className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
};
