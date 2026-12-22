import React, { useState } from 'react';
import {
  AlignCenter,
  ArrowDownToLine,
  ArrowUpToLine,
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  FlipHorizontal2,
  FlipVertical2,
  Lock,
  RotateCcw,
  RotateCw,
  Trash2,
  Unlock,
} from 'lucide-react';
import {
  IMAGE_FILTER_PRESETS,
  ImageAdjustments,
  ImageCrop,
  ImageItem,
  defaultImageAdjustments,
} from '../types/notebook';

interface ImageEditorBarProps {
  images: ImageItem[];
  selectedId: string | null;
  onSelectImage: (id: string) => void;
  onUpdateImage: (id: string, patch: Partial<ImageItem>) => void;
  onUpdateAdjustments: (id: string, patch: Partial<ImageAdjustments>) => void;
  onUpdateCrop: (id: string, patch: Partial<ImageCrop>) => void;
  onCenterImage: (id: string) => void;
  onLayerAction: (id: string, action: 'front' | 'back' | 'up' | 'down' | 'duplicate' | 'delete') => void;
  onDone: () => void;
}

type EditorTab = 'transform' | 'adjust' | 'filter' | 'crop' | 'layer';

function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  unit = '',
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="w-[74px] shrink-0 text-[11px] font-medium text-stone-600">{label}</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="studio-slider flex-1"
      />
      <span className="w-11 shrink-0 text-right font-mono text-[10px] text-stone-700 tabular-nums">
        {Number.isInteger(step) ? Math.round(value) : value.toFixed(1)}
        {unit}
      </span>
    </div>
  );
}

export const ImageEditorBar: React.FC<ImageEditorBarProps> = ({
  images,
  selectedId,
  onSelectImage,
  onUpdateImage,
  onUpdateAdjustments,
  onUpdateCrop,
  onCenterImage,
  onLayerAction,
  onDone,
}) => {
  const [tab, setTab] = useState<EditorTab>('transform');
  const [collapsed, setCollapsed] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const selected = images.find((i) => i.id === selectedId) || null;

  const handleScaleChange = (newWidth: number) => {
    if (!selected) return;
    if (selected.lockAspect) {
      const ratio = selected.naturalH / Math.max(1, selected.naturalW);
      onUpdateImage(selected.id, { width: newWidth, height: newWidth * ratio });
    } else {
      onUpdateImage(selected.id, { width: newWidth });
    }
  };

  const handleDelete = () => {
    if (!selected) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      setTimeout(() => setConfirmDelete(false), 3000);
      return;
    }
    setConfirmDelete(false);
    onLayerAction(selected.id, 'delete');
  };

  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 mx-auto w-full max-w-[540px] px-2 pb-2"
      style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }}
    >
      <div className="rounded-2xl border border-stone-200 bg-white/95 shadow-2xl backdrop-blur-md overflow-hidden">
        {/* Top strip: thumbnail switcher (if multiple images) + collapse + OK done */}
        <div className="flex items-center justify-between gap-2 border-b border-stone-100 px-3 py-2">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto no-scrollbar">
            {images.length > 1 ? (
              images.map((im, idx) => (
                <button
                  key={im.id}
                  type="button"
                  onClick={() => onSelectImage(im.id)}
                  title={`Select image ${idx + 1}`}
                  className={`relative h-8 w-8 shrink-0 overflow-hidden rounded-lg border-2 transition ${
                    im.id === selectedId ? 'border-blue-600 scale-105' : 'border-stone-200 opacity-75'
                  }`}
                >
                  <img
                    src={im.src}
                    alt={`Image ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute bottom-0 right-0 bg-black/65 px-1 text-[8px] font-mono text-white leading-tight">
                    {idx + 1}
                  </span>
                </button>
              ))
            ) : (
              <div className="min-w-0">
                <div className="text-xs font-semibold text-stone-900 truncate">Edit Image</div>
                {selected && (
                  <div className="text-[10px] text-stone-400 font-mono tabular-nums">
                    {selected.naturalW}×{selected.naturalH} px
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setCollapsed((v) => !v)}
              aria-label={collapsed ? 'Expand image controls' : 'Minimize image controls'}
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 text-stone-600 hover:bg-stone-100"
            >
              {collapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={onDone}
              className="flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700 active:scale-[0.98] transition"
            >
              <Check className="w-3.5 h-3.5" />
              <span className="whitespace-nowrap">OK, done</span>
            </button>
          </div>
        </div>

        {/* Body */}
        {!collapsed && !selected && (
          <div className="px-4 py-4 text-center text-xs text-stone-500">
            Tap any image on the page to select and edit it, or tap <strong className="text-stone-700">OK, done</strong> to return to writing.
          </div>
        )}

        {!collapsed && selected && (
          <div className="px-3 pt-2 pb-3">
            {/* Compact Tab Bar */}
            <div className="grid grid-cols-5 gap-1 rounded-xl bg-stone-100 p-1 mb-3">
              {(['transform', 'adjust', 'filter', 'crop', 'layer'] as EditorTab[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTab(t)}
                  className={`rounded-lg py-1.5 text-[10px] font-semibold capitalize transition-colors ${
                    tab === t ? 'bg-white text-blue-700 shadow-sm' : 'text-stone-600 hover:text-stone-900'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="max-h-[175px] overflow-y-auto pr-0.5 space-y-2.5 no-scrollbar">
              {tab === 'transform' && (
                <>
                  <SliderRow
                    label="Size"
                    value={selected.width}
                    min={Math.max(0.05, Math.min(1, selected.width * 0.2))}
                    max={Math.max(1400, selected.width * 3)}
                    step={selected.width < 2 ? 0.02 : selected.width < 20 ? 0.2 : 4}
                    onChange={handleScaleChange}
                  />
                  {!selected.lockAspect && (
                    <SliderRow
                      label="Height"
                      value={selected.height}
                      min={Math.max(0.05, Math.min(1, selected.height * 0.2))}
                      max={Math.max(1600, selected.height * 3)}
                      step={selected.height < 2 ? 0.02 : selected.height < 20 ? 0.2 : 4}
                      onChange={(h) => onUpdateImage(selected.id, { height: h })}
                    />
                  )}
                  <SliderRow
                    label="Rotate"
                    value={selected.rotation}
                    min={-180}
                    max={180}
                    step={1}
                    unit="°"
                    onChange={(r) => onUpdateImage(selected.id, { rotation: r })}
                  />
                  <div className="grid grid-cols-5 gap-1.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onUpdateImage(selected.id, { rotation: ((selected.rotation + 90 + 180) % 360) - 180 })}
                      className="flex flex-col items-center gap-0.5 rounded-lg border border-stone-200 bg-white py-1.5 text-[9px] font-medium text-stone-700 hover:bg-stone-50"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                      <span>90°</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateImage(selected.id, { flipX: !selected.flipX })}
                      className={`flex flex-col items-center gap-0.5 rounded-lg border py-1.5 text-[9px] font-medium ${
                        selected.flipX ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      <FlipHorizontal2 className="w-3.5 h-3.5" />
                      <span>Flip H</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateImage(selected.id, { flipY: !selected.flipY })}
                      className={`flex flex-col items-center gap-0.5 rounded-lg border py-1.5 text-[9px] font-medium ${
                        selected.flipY ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      <FlipVertical2 className="w-3.5 h-3.5" />
                      <span>Flip V</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateImage(selected.id, { lockAspect: !selected.lockAspect })}
                      className={`flex flex-col items-center gap-0.5 rounded-lg border py-1.5 text-[9px] font-medium ${
                        selected.lockAspect ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-stone-200 bg-white text-stone-700'
                      }`}
                    >
                      {selected.lockAspect ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      <span>Ratio</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onCenterImage(selected.id)}
                      className="flex flex-col items-center gap-0.5 rounded-lg border border-stone-200 bg-white py-1.5 text-[9px] font-medium text-stone-700 hover:bg-stone-50"
                    >
                      <AlignCenter className="w-3.5 h-3.5" />
                      <span>Center</span>
                    </button>
                  </div>
                </>
              )}

              {tab === 'adjust' && (
                <>
                  <SliderRow
                    label="Brightness"
                    value={selected.adjustments.brightness}
                    min={20}
                    max={200}
                    unit="%"
                    onChange={(v) => onUpdateAdjustments(selected.id, { brightness: v })}
                  />
                  <SliderRow
                    label="Contrast"
                    value={selected.adjustments.contrast}
                    min={20}
                    max={220}
                    unit="%"
                    onChange={(v) => onUpdateAdjustments(selected.id, { contrast: v })}
                  />
                  <SliderRow
                    label="Color"
                    value={selected.adjustments.saturation}
                    min={0}
                    max={240}
                    unit="%"
                    onChange={(v) => onUpdateAdjustments(selected.id, { saturation: v })}
                  />
                  <SliderRow
                    label="Exposure"
                    value={selected.adjustments.exposure}
                    min={-80}
                    max={80}
                    onChange={(v) => onUpdateAdjustments(selected.id, { exposure: v })}
                  />
                  <SliderRow
                    label="Hue"
                    value={selected.adjustments.hue}
                    min={-180}
                    max={180}
                    unit="°"
                    onChange={(v) => onUpdateAdjustments(selected.id, { hue: v })}
                  />
                  <SliderRow
                    label="Opacity"
                    value={selected.adjustments.opacity}
                    min={5}
                    max={100}
                    unit="%"
                    onChange={(v) => onUpdateAdjustments(selected.id, { opacity: v })}
                  />
                  <SliderRow
                    label="Blur"
                    value={selected.adjustments.blur}
                    min={0}
                    max={10}
                    step={0.5}
                    unit="px"
                    onChange={(v) => onUpdateAdjustments(selected.id, { blur: v })}
                  />
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2 text-[11px] text-stone-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selected.crispPixels}
                        onChange={(e) => onUpdateImage(selected.id, { crispPixels: e.target.checked })}
                        className="h-3.5 w-3.5 accent-blue-600"
                      />
                      <span>Sharp diagram pixels (disable blur smoothing)</span>
                    </label>
                    <button
                      type="button"
                      onClick={() => onUpdateImage(selected.id, { adjustments: defaultImageAdjustments() })}
                      className="flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-medium text-stone-600 hover:bg-stone-100"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Reset
                    </button>
                  </div>
                </>
              )}

              {tab === 'filter' && (
                <div className="grid grid-cols-3 gap-1.5">
                  {IMAGE_FILTER_PRESETS.map((p) => {
                    const active = selected.adjustments.preset === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => onUpdateAdjustments(selected.id, { preset: p.id })}
                        className={`rounded-lg border py-2 text-[11px] font-medium transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-700'
                            : 'border-stone-200 bg-white text-stone-700 hover:bg-stone-50'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {tab === 'crop' && (
                <>
                  <SliderRow
                    label="Top"
                    value={selected.crop.top}
                    min={0}
                    max={45}
                    unit="%"
                    onChange={(v) => onUpdateCrop(selected.id, { top: Math.min(v, 90 - selected.crop.bottom) })}
                  />
                  <SliderRow
                    label="Bottom"
                    value={selected.crop.bottom}
                    min={0}
                    max={45}
                    unit="%"
                    onChange={(v) => onUpdateCrop(selected.id, { bottom: Math.min(v, 90 - selected.crop.top) })}
                  />
                  <SliderRow
                    label="Left"
                    value={selected.crop.left}
                    min={0}
                    max={45}
                    unit="%"
                    onChange={(v) => onUpdateCrop(selected.id, { left: Math.min(v, 90 - selected.crop.right) })}
                  />
                  <SliderRow
                    label="Right"
                    value={selected.crop.right}
                    min={0}
                    max={45}
                    unit="%"
                    onChange={(v) => onUpdateCrop(selected.id, { right: Math.min(v, 90 - selected.crop.left) })}
                  />
                  <SliderRow
                    label="Corners"
                    value={selected.borderRadius}
                    min={0}
                    max={50}
                    unit="%"
                    onChange={(v) => onUpdateImage(selected.id, { borderRadius: v })}
                  />
                  <SliderRow
                    label="Border"
                    value={selected.borderWidth}
                    min={0}
                    max={12}
                    step={0.5}
                    onChange={(v) => onUpdateImage(selected.id, { borderWidth: v })}
                  />
                  <div className="flex items-center justify-between pt-1">
                    <label className="flex items-center gap-2 text-[11px] text-stone-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selected.shadow}
                        onChange={(e) => onUpdateImage(selected.id, { shadow: e.target.checked })}
                        className="h-3.5 w-3.5 accent-blue-600"
                      />
                      <span>Drop shadow</span>
                    </label>
                    <label className="flex items-center gap-1.5 text-[11px] text-stone-700">
                      <span>Border</span>
                      <input
                        type="color"
                        value={selected.borderColor}
                        onChange={(e) => onUpdateImage(selected.id, { borderColor: e.target.value })}
                        className="h-6 w-6 cursor-pointer rounded border border-stone-300"
                      />
                    </label>
                  </div>
                </>
              )}

              {tab === 'layer' && (
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onLayerAction(selected.id, 'front')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                  >
                    <ArrowUpToLine className="w-3.5 h-3.5" />
                    <span>Bring to front</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLayerAction(selected.id, 'back')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                  >
                    <ArrowDownToLine className="w-3.5 h-3.5" />
                    <span>Send to back</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLayerAction(selected.id, 'up')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                    <span>Move forward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLayerAction(selected.id, 'down')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                    <span>Move backward</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onLayerAction(selected.id, 'duplicate')}
                    className="flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 bg-white py-2 text-[11px] font-medium text-stone-700 hover:bg-stone-50"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Duplicate</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className={`flex items-center justify-center gap-1.5 rounded-lg border py-2 text-[11px] font-medium transition-colors ${
                      confirmDelete
                        ? 'border-red-600 bg-red-600 text-white'
                        : 'border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>{confirmDelete ? 'Tap again!' : 'Remove'}</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
