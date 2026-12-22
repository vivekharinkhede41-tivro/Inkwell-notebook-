import React, { useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  Eraser,
  FileDown,
  FilePlus,
  ImageDown,
  Link2,
  Maximize2,
  RotateCcw,
  Share2,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  NotebookPage,
  PAPER_COLORS,
  PaperStyle,
  ZoomBookmark,
  defaultLineColorForBg,
} from '../types/notebook';

interface PageMenuDrawerProps {
  open: boolean;
  onClose: () => void;
  pages: NotebookPage[];
  currentIndex: number;
  zoomFactor: number;
  onPrevPage: () => void;
  onNextPage: () => void;
  onGoToPage: (idx: number) => void;
  onAddPage: () => void;
  onDuplicatePage: () => void;
  onClearPage: () => void;
  onDeletePage: () => void;
  onUpdatePageStyle: (patch: Partial<Pick<NotebookPage, 'paperStyle' | 'bgColor' | 'lineColor' | 'lineSpacing' | 'adaptiveSubLines'>>) => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFitPage: () => void;
  onJumpZoom: (factor: number) => void;
  onSaveBookmark: (label: string) => void;
  onJumpBookmark: (bm: ZoomBookmark) => void;
  onDeleteBookmark: (id: string) => void;
  onExportZoomedPng: () => void;
  onExportZoomedJpg: () => void;
  onExportZoomedSvg: () => void;
  onExportZoomedPdf: () => void;
  onExportFullPng: () => void;
  onExportFullJpg: () => void;
  onExportFullSvg: () => void;
  onExportPagePdf: () => void;
  onExportAllPdf: () => void;
  onShareZoomedPng: () => void;
  onSharePagePdf: () => void;
  onShareAllPdf: () => void;
  onCopyAppLink: () => void;
  onResetAllData: () => void;
  isExporting: boolean;
}

const PAPER_TYPES: { id: PaperStyle; label: string }[] = [
  { id: 'ruled', label: 'Ruled' },
  { id: 'blank', label: 'Blank' },
  { id: 'grid', label: 'Grid' },
  { id: 'dots', label: 'Dots' },
  { id: 'cornell', label: 'Cornell' },
];

const ZOOM_PRESETS = [1, 5, 25, 100, 500, 1000];

export const PageMenuDrawer: React.FC<PageMenuDrawerProps> = ({
  open,
  onClose,
  pages,
  currentIndex,
  zoomFactor,
  onPrevPage,
  onNextPage,
  onGoToPage,
  onAddPage,
  onDuplicatePage,
  onClearPage,
  onDeletePage,
  onUpdatePageStyle,
  onZoomIn,
  onZoomOut,
  onFitPage,
  onJumpZoom,
  onSaveBookmark,
  onJumpBookmark,
  onDeleteBookmark,
  onExportZoomedPng,
  onExportZoomedJpg,
  onExportZoomedSvg,
  onExportZoomedPdf,
  onExportFullPng,
  onExportFullJpg,
  onExportFullSvg,
  onExportPagePdf,
  onExportAllPdf,
  onShareZoomedPng,
  onSharePagePdf,
  onShareAllPdf,
  onCopyAppLink,
  onResetAllData,
  isExporting,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmResetAll, setConfirmResetAll] = useState(false);
  const [bmName, setBmName] = useState('');

  if (!open) return null;

  const page = pages[currentIndex];

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 3000);
      return;
    }
    setConfirmClear(false);
    onClearPage();
    onClose();
  };

  const handleDeleteClick = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
      return;
    }
    setConfirmDelete(false);
    onDeletePage();
    onClose();
  };

  const handleAddBookmark = () => {
    const label = bmName.trim() || `View ${page.bookmarks.length + 1} (${Math.round(zoomFactor)}×)`;
    onSaveBookmark(label);
    setBmName('');
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="absolute inset-0 bg-black/25 backdrop-blur-[1px]"
        onClick={onClose}
      />

      <aside
        className="relative z-10 flex h-full w-[308px] max-w-[88vw] flex-col bg-white shadow-2xl border-l border-stone-200 overflow-y-auto no-scrollbar"
        style={{ paddingTop: 'max(10px, env(safe-area-inset-top))', paddingBottom: 'max(18px, env(safe-area-inset-bottom))' }}
      >
        <div className="flex items-center justify-between px-4 pb-3 border-b border-stone-100">
          <h2 className="text-sm font-semibold text-stone-900">Pages, Zoom & Export</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close page menu"
            className="flex h-8 w-8 items-center justify-center rounded-lg text-stone-500 hover:bg-stone-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-col gap-5 p-4">
          {/* Pages Navigation */}
          <section className="space-y-2.5">
            <div className="text-[11px] font-semibold text-stone-500">Pages</div>
            <div className="flex items-center justify-between rounded-xl border border-stone-200 bg-stone-50 p-1">
              <button
                type="button"
                onClick={onPrevPage}
                disabled={currentIndex === 0}
                aria-label="Previous page"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-700 hover:bg-white disabled:opacity-30"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <div className="flex items-center gap-1.5 text-xs font-semibold text-stone-800 tabular-nums">
                <span>Page</span>
                <select
                  value={currentIndex}
                  onChange={(e) => onGoToPage(Number(e.target.value))}
                  aria-label="Jump to page number"
                  className="rounded-md border border-stone-200 bg-white px-2 py-1 text-xs font-semibold"
                >
                  {pages.map((p, idx) => (
                    <option key={p.id} value={idx}>
                      {idx + 1}
                    </option>
                  ))}
                </select>
                <span className="text-stone-400">of {pages.length}</span>
              </div>
              <button
                type="button"
                onClick={onNextPage}
                disabled={currentIndex >= pages.length - 1}
                aria-label="Next page"
                className="flex h-9 w-9 items-center justify-center rounded-lg text-stone-700 hover:bg-white disabled:opacity-30"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onAddPage();
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl bg-blue-600 py-2 text-xs font-medium text-white hover:bg-blue-700"
              >
                <FilePlus className="w-3.5 h-3.5" />
                <span>New page</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onDuplicatePage();
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>Duplicate</span>
              </button>
              <button
                type="button"
                onClick={handleClearClick}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition-colors ${
                  confirmClear
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                }`}
              >
                <Eraser className="w-3.5 h-3.5" />
                <span>{confirmClear ? 'Tap again!' : 'Clear page'}</span>
              </button>
              <button
                type="button"
                onClick={handleDeleteClick}
                disabled={pages.length <= 1}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-xs font-medium transition-colors disabled:opacity-35 ${
                  confirmDelete
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-stone-200 bg-white text-red-600 hover:bg-red-50'
                }`}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{confirmDelete ? 'Tap again!' : 'Delete page'}</span>
              </button>
            </div>
          </section>

          {/* Zoom Controls (up to 1000x!) */}
          <section className="space-y-2.5 pt-3 border-t border-stone-100">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-stone-500">Zoom (up to 1000×)</span>
              <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
                {zoomFactor >= 10 ? Math.round(zoomFactor) : zoomFactor.toFixed(1)}×
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={onZoomOut}
                className="flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-white py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <ZoomOut className="w-3.5 h-3.5" />
                <span>Out</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onFitPage();
                  onClose();
                }}
                className="flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-white py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Fit</span>
              </button>
              <button
                type="button"
                onClick={onZoomIn}
                className="flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-white py-2 text-xs font-medium text-stone-700 hover:bg-stone-50"
              >
                <ZoomIn className="w-3.5 h-3.5" />
                <span>In</span>
              </button>
            </div>

            <div className="grid grid-cols-6 gap-1">
              {ZOOM_PRESETS.map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => onJumpZoom(z)}
                  className={`rounded-lg border py-1.5 font-mono text-[10px] font-medium transition-colors tabular-nums ${
                    Math.abs(zoomFactor - z) < Math.max(0.4, z * 0.1)
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-stone-200 bg-stone-50 text-stone-600 hover:bg-white'
                  }`}
                >
                  {z}×
                </button>
              ))}
            </div>

            {/* Saved View Bookmarks for deep 1000x study notes */}
            <div className="pt-1">
              <div className="text-[11px] font-medium text-stone-500 mb-1.5">Zoom Bookmarks</div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={bmName}
                  onChange={(e) => setBmName(e.target.value)}
                  placeholder="Label (e.g. OOP Diagram)"
                  className="min-w-0 flex-1 rounded-lg border border-stone-200 bg-white px-2.5 py-1.5 text-xs text-stone-800 placeholder:text-stone-400 focus:border-blue-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleAddBookmark}
                  className="flex items-center gap-1 rounded-lg bg-stone-900 px-2.5 py-1.5 text-[11px] font-medium text-white hover:bg-stone-800"
                >
                  <Bookmark className="w-3 h-3" />
                  <span>Pin</span>
                </button>
              </div>
              {page.bookmarks.length > 0 && (
                <div className="mt-2 flex flex-col gap-1">
                  {page.bookmarks.map((bm) => (
                    <div
                      key={bm.id}
                      className="flex items-center justify-between rounded-lg border border-stone-200 bg-stone-50 px-2.5 py-1.5"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          onJumpBookmark(bm);
                          onClose();
                        }}
                        className="flex-1 text-left text-xs font-medium text-stone-800 truncate"
                      >
                        {bm.label}{' '}
                        <span className="font-mono text-[10px] text-stone-400">
                          {Math.round(bm.zoomFactor)}×
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteBookmark(bm.id)}
                        aria-label={`Remove bookmark ${bm.label}`}
                        className="ml-2 text-stone-400 hover:text-red-500"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Paper style & background */}
          <section className="space-y-2.5 pt-3 border-t border-stone-100">
            <div className="text-[11px] font-semibold text-stone-500">Paper Style</div>
            <div className="grid grid-cols-5 gap-1">
              {PAPER_TYPES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => onUpdatePageStyle({ paperStyle: t.id })}
                  className={`rounded-lg border py-2 text-[10px] font-medium transition-colors ${
                    page.paperStyle === t.id
                      ? 'border-blue-600 bg-blue-50 text-blue-700'
                      : 'border-stone-200 bg-white text-stone-600 hover:bg-stone-50'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {page.paperStyle !== 'blank' && (
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-stone-500">Line spacing</span>
                  <span className="font-mono text-stone-700 tabular-nums">{page.lineSpacing} px</span>
                </div>
                <input
                  type="range"
                  min={22}
                  max={80}
                  step={2}
                  value={page.lineSpacing}
                  onChange={(e) => onUpdatePageStyle({ lineSpacing: Number(e.target.value) })}
                  className="studio-slider"
                />
                <label className="flex items-center justify-between text-[11px] text-stone-700 cursor-pointer pt-0.5">
                  <span>Adaptive micro-lines at deep zoom</span>
                  <input
                    type="checkbox"
                    checked={page.adaptiveSubLines}
                    onChange={(e) => onUpdatePageStyle({ adaptiveSubLines: e.target.checked })}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                </label>
              </div>
            )}

            <div className="pt-1">
              <div className="text-[11px] text-stone-500 mb-1.5">Paper color</div>
              <div className="flex items-center gap-2 flex-wrap">
                {PAPER_COLORS.map((p) => {
                  const selected = page.bgColor.toLowerCase() === p.bg.toLowerCase();
                  return (
                    <button
                      key={p.bg}
                      type="button"
                      title={p.label}
                      onClick={() => onUpdatePageStyle({ bgColor: p.bg, lineColor: p.line })}
                      className={`h-7 w-7 rounded-full border transition-transform ${
                        selected
                          ? 'scale-110 ring-2 ring-blue-600 ring-offset-1 border-stone-300'
                          : 'border-stone-300'
                      }`}
                      style={{ backgroundColor: p.bg }}
                    />
                  );
                })}
                <label
                  title="Custom paper color"
                  className="relative flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border border-dashed border-stone-400 bg-gradient-to-tr from-amber-100 via-sky-100 to-rose-100"
                >
                  <input
                    type="color"
                    value={page.bgColor}
                    onChange={(e) =>
                      onUpdatePageStyle({
                        bgColor: e.target.value,
                        lineColor: defaultLineColorForBg(e.target.value),
                      })
                    }
                    className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                  />
                </label>
              </div>
            </div>
          </section>

          {/* Download & Share */}
          <section className="space-y-2 pt-3 border-t border-stone-100">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold text-stone-500">Download & Share</span>
              {isExporting && <span className="text-[10px] text-blue-600 font-medium">Preparing...</span>}
            </div>

            <div className="grid grid-cols-1 gap-1.5">
              {/* Lossless Infinite-HD SVG options */}
              <button
                type="button"
                disabled={isExporting}
                onClick={onExportFullSvg}
                className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-3 py-2 text-left text-xs font-semibold text-blue-900 hover:bg-blue-50 disabled:opacity-50"
              >
                <Download className="w-4 h-4 text-blue-600 shrink-0" />
                <div className="min-w-0">
                  <div>Full Page SVG (Infinite HD)</div>
                  <div className="text-[10px] font-normal text-blue-700/80">Zero blur even at 1000× zoom</div>
                </div>
              </button>

              <button
                type="button"
                disabled={isExporting}
                onClick={onExportZoomedPng}
                className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-left text-xs font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50"
              >
                <ImageDown className="w-4 h-4 text-blue-600 shrink-0" />
                <div className="min-w-0">
                  <div>Zoomed View PNG (Lossless HD)</div>
                  <div className="text-[10px] font-normal text-stone-400">Crisp 3.5× pixels, no JPEG blur</div>
                </div>
              </button>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportZoomedJpg}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  <ImageDown className="w-3.5 h-3.5 text-stone-600" />
                  <span>View JPG</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportZoomedSvg}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-blue-600" />
                  <span>View SVG</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportFullPng}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-stone-600" />
                  <span>Full PNG</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportFullJpg}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  <Download className="w-3.5 h-3.5 text-stone-600" />
                  <span>Full JPG</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportZoomedPdf}
                  className="flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  <FileDown className="w-3.5 h-3.5 text-red-600" />
                  <span>View PDF</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportPagePdf}
                  className="flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  <FileDown className="w-3.5 h-3.5 text-red-600" />
                  <span>Page PDF</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onExportAllPdf}
                  className="flex items-center justify-center gap-1 rounded-xl border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-50"
                >
                  <FileDown className="w-3.5 h-3.5 text-red-600" />
                  <span>All PDF</span>
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1.5 pt-1">
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onShareZoomedPng}
                  className="flex items-center justify-center gap-1 rounded-xl bg-stone-900 py-2 text-[11px] font-medium text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  <Share2 className="w-3 h-3" />
                  <span>PNG</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onSharePagePdf}
                  className="flex items-center justify-center gap-1 rounded-xl bg-stone-900 py-2 text-[11px] font-medium text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  <Share2 className="w-3 h-3" />
                  <span>PDF</span>
                </button>
                <button
                  type="button"
                  disabled={isExporting}
                  onClick={onShareAllPdf}
                  className="flex items-center justify-center gap-1 rounded-xl bg-stone-900 py-2 text-[11px] font-medium text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  <Share2 className="w-3 h-3" />
                  <span>All PDF</span>
                </button>
              </div>
            </div>
          </section>

          {/* Privacy & Clean App Sharing */}
          <section className="space-y-2 pt-3 border-t border-stone-100">
            <div className="text-[11px] font-semibold text-stone-500">Privacy & App Link</div>
            <p className="text-[10px] leading-relaxed text-stone-500">
              Notes stay private in this browser only — no login needed. Anyone who opens the app link starts with their own blank notebook.
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={onCopyAppLink}
                className="flex items-center justify-center gap-1.5 rounded-xl border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-800 hover:bg-stone-50"
              >
                <Link2 className="w-3.5 h-3.5 text-blue-600" />
                <span>Copy app link</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!confirmResetAll) {
                    setConfirmResetAll(true);
                    setTimeout(() => setConfirmResetAll(false), 3200);
                    return;
                  }
                  setConfirmResetAll(false);
                  onResetAllData();
                  onClose();
                }}
                className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 text-[11px] font-medium transition-colors ${
                  confirmResetAll
                    ? 'border-red-600 bg-red-600 text-white'
                    : 'border-stone-200 bg-white text-red-600 hover:bg-red-50'
                }`}
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>{confirmResetAll ? 'Tap again!' : 'Reset all'}</span>
              </button>
            </div>
          </section>
        </div>
      </aside>
    </div>
  );
};
