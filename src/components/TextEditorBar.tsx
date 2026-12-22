import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  Check,
  Italic,
  Trash2,
} from 'lucide-react';
import { TextFontFamily, TextItem } from '../types/notebook';

interface TextEditorBarProps {
  item: TextItem;
  onUpdate: (patch: Partial<TextItem>) => void;
  onDelete: () => void;
  onDone: () => void;
}

const FONTS: { id: TextFontFamily; label: string }[] = [
  { id: 'sans', label: 'Sans' },
  { id: 'serif', label: 'Serif' },
  { id: 'mono', label: 'Code' },
  { id: 'hand', label: 'Script' },
];

export const TextEditorBar: React.FC<TextEditorBarProps> = ({
  item,
  onUpdate,
  onDelete,
  onDone,
}) => {
  return (
    <div
      className="fixed bottom-0 left-0 right-0 z-40 mx-auto w-full max-w-[520px] px-2 pb-2"
      style={{ paddingBottom: 'max(8px, env(safe-area-inset-bottom))' }}
    >
      <div className="rounded-2xl border border-stone-200 bg-white/95 shadow-2xl backdrop-blur-md p-3 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-stone-900">Edit Text</span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onDelete}
              aria-label="Delete text"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onDone}
              className="flex h-8 items-center gap-1 rounded-lg bg-blue-600 px-3 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <Check className="w-3.5 h-3.5" />
              <span>OK, done</span>
            </button>
          </div>
        </div>

        <textarea
          autoFocus
          rows={2}
          value={item.text}
          onChange={(e) => onUpdate({ text: e.target.value })}
          placeholder="Type notes, headings, poster text, or Java code..."
          className="w-full resize-none rounded-xl border border-stone-200 bg-stone-50 px-3 py-2 text-sm text-stone-900 focus:border-blue-500 focus:bg-white focus:outline-none"
        />

        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {FONTS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => onUpdate({ fontFamily: f.id })}
              className={`rounded-lg border px-2.5 py-1 text-[10px] font-semibold whitespace-nowrap ${
                item.fontFamily === f.id
                  ? 'border-blue-600 bg-blue-50 text-blue-700'
                  : 'border-stone-200 bg-white text-stone-600'
              }`}
            >
              {f.label}
            </button>
          ))}
          <div className="h-5 w-px bg-stone-200 mx-0.5 shrink-0" />
          <button
            type="button"
            onClick={() => onUpdate({ bold: !item.bold })}
            aria-label="Bold"
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
              item.bold ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-stone-200 text-stone-600'
            }`}
          >
            <Bold className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ italic: !item.italic })}
            aria-label="Italic"
            className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border ${
              item.italic ? 'border-blue-600 bg-blue-50 text-blue-700' : 'border-stone-200 text-stone-600'
            }`}
          >
            <Italic className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => onUpdate({ align: item.align === 'left' ? 'center' : item.align === 'center' ? 'right' : 'left' })}
            aria-label="Alignment"
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-stone-200 text-stone-600"
          >
            {item.align === 'left' && <AlignLeft className="w-3.5 h-3.5" />}
            {item.align === 'center' && <AlignCenter className="w-3.5 h-3.5" />}
            {item.align === 'right' && <AlignRight className="w-3.5 h-3.5" />}
          </button>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1.5 flex-1">
            <span className="text-[10px] font-medium text-stone-500">Size</span>
            <input
              type="range"
              min={Math.max(0.01, item.fontSize * 0.25)}
              max={Math.max(item.fontSize < 5 ? item.fontSize * 3 : 120, item.fontSize * 2.5)}
              step={item.fontSize < 2 ? 0.01 : item.fontSize < 10 ? 0.1 : 1}
              value={item.fontSize}
              onChange={(e) => onUpdate({ fontSize: parseFloat(e.target.value) })}
              className="studio-slider flex-1"
            />
          </div>
          <label className="flex items-center gap-1 text-[10px] text-stone-600 shrink-0">
            <span>Ink</span>
            <input
              type="color"
              value={item.color}
              onChange={(e) => onUpdate({ color: e.target.value })}
              className="h-6 w-6 cursor-pointer rounded border border-stone-300"
            />
          </label>
          <label className="flex items-center gap-1 text-[10px] text-stone-600 shrink-0">
            <span>BG</span>
            <input
              type="color"
              value={item.bgColor === 'transparent' ? '#fef08a' : item.bgColor}
              onChange={(e) => onUpdate({ bgColor: e.target.value })}
              className="h-6 w-6 cursor-pointer rounded border border-stone-300"
            />
          </label>
          {item.bgColor !== 'transparent' && (
            <button
              type="button"
              onClick={() => onUpdate({ bgColor: 'transparent' })}
              className="text-[10px] font-medium text-stone-500 hover:text-stone-900"
            >
              No BG
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
