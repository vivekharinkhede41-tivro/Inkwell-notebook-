export const PAGE_W = 1000;
export const PAGE_H = 1414; // A4 portrait ratio (1 : sqrt(2))
export const MIN_ZOOM_FACTOR = 0.55;
export const MAX_ZOOM_FACTOR = 1000;

export type ToolType =
  | 'pen'
  | 'pencil'
  | 'paint'
  | 'highlighter'
  | 'eraser'
  | 'shape'
  | 'text'
  | 'image-edit';

export type BrushTool = 'pen' | 'pencil' | 'paint' | 'highlighter';

export type EraserMode = 'area' | 'stroke';

export type ShapeKind = 'rect' | 'roundRect' | 'ellipse' | 'line' | 'arrow' | 'diamond';

export type PaperStyle = 'ruled' | 'blank' | 'grid' | 'dots' | 'cornell';

export type TextFontFamily = 'sans' | 'serif' | 'mono' | 'hand';

export type ImageFilterPreset =
  | 'none'
  | 'bw'
  | 'scan'
  | 'vintage'
  | 'cool'
  | 'warm'
  | 'sepia'
  | 'grayscale'
  | 'invert';

export interface StrokePoint {
  x: number;
  y: number;
  p: number; // pressure 0.1..1
}

export interface StrokeItem {
  id: string;
  tool: BrushTool;
  color: string;
  width: number; // in page units (scales down automatically when zoomed in!)
  opacity: number;
  points: StrokePoint[];
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface ShapeItem {
  id: string;
  kind: ShapeKind;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  strokeColor: string;
  fillColor: string; // 'transparent' or hex
  strokeWidth: number; // in page units
  opacity: number;
}

export interface TextItem {
  id: string;
  text: string;
  x: number;
  y: number;
  fontSize: number; // in page units
  fontFamily: TextFontFamily;
  color: string;
  bgColor: string; // 'transparent' or hex
  borderColor: string; // 'transparent' or hex
  bold: boolean;
  italic: boolean;
  align: 'left' | 'center' | 'right';
  rotation: number; // degrees
  maxWidth: number; // in page units, 0 for auto
}

export interface ImageAdjustments {
  brightness: number; // 0..200 (default 100)
  contrast: number; // 0..200 (default 100)
  saturation: number; // 0..200 (default 100)
  exposure: number; // -100..100 (default 0)
  hue: number; // -180..180 (default 0)
  blur: number; // 0..12 (px at render)
  sepia: number; // 0..100
  grayscale: number; // 0..100
  invert: number; // 0..100
  opacity: number; // 0..100 (default 100)
  preset: ImageFilterPreset;
}

export interface ImageCrop {
  top: number; // 0..45 (%)
  right: number;
  bottom: number;
  left: number;
}

export interface ImageItem {
  id: string;
  src: string; // full-res data URL stored in IndexedDB
  naturalW: number;
  naturalH: number;
  x: number; // center x in page coords
  y: number; // center y in page coords
  width: number; // display width in page coords (before crop)
  height: number; // display height in page coords (before crop)
  rotation: number; // degrees
  flipX: boolean;
  flipY: boolean;
  lockAspect: boolean;
  crispPixels: boolean; // true = pixelated sharp diagram pixels, false = smooth HD
  borderRadius: number; // 0..50 (%)
  borderWidth: number; // page units (0..12)
  borderColor: string;
  shadow: boolean;
  crop: ImageCrop;
  adjustments: ImageAdjustments;
}

export interface ZoomBookmark {
  id: string;
  label: string;
  cx: number;
  cy: number;
  zoomFactor: number; // relative to fitZoom
}

export interface NotebookPage {
  id: string;
  paperStyle: PaperStyle;
  bgColor: string;
  lineColor: string;
  lineSpacing: number; // base spacing in page units (e.g. 42)
  adaptiveSubLines: boolean;
  strokes: StrokeItem[];
  shapes: ShapeItem[];
  texts: TextItem[];
  images: ImageItem[];
  bookmarks: ZoomBookmark[];
  createdAt: number;
}

export interface Camera {
  cx: number; // page coordinate at center of viewport
  cy: number;
  scale: number; // screen CSS pixels per 1 page unit
}

export interface PageSnapshot {
  strokes: StrokeItem[];
  shapes: ShapeItem[];
  texts: TextItem[];
  images: ImageItem[];
}

export const INK_COLORS = [
  '#111827', // Deep Charcoal
  '#1D4ED8', // Royal Ink Blue
  '#DC2626', // Crimson Red
  '#059669', // Emerald Green
  '#7C3AED', // Violet
  '#D97706', // Amber
  '#0891B2', // Teal
  '#BE185D', // Magenta
  '#4B5563', // Graphite
  '#FFFFFF', // White (for dark paper)
];

export const PAPER_COLORS = [
  { label: 'Warm Ivory', bg: '#FAF7F0', line: '#DDD6C7' },
  { label: 'Pure White', bg: '#FFFFFF', line: '#D9E1EC' },
  { label: 'Soft Cream', bg: '#F4ECDC', line: '#D6C8AF' },
  { label: 'Mist Blue', bg: '#EEF4FA', line: '#C7D8EB' },
  { label: 'Soft Sage', bg: '#EFF5F0', line: '#C8DACB' },
  { label: 'Night Slate', bg: '#181C24', line: '#2C3442' },
];

export const IMAGE_FILTER_PRESETS: { id: ImageFilterPreset; label: string }[] = [
  { id: 'none', label: 'Original' },
  { id: 'scan', label: 'Doc Scan' },
  { id: 'bw', label: 'B&W' },
  { id: 'grayscale', label: 'Gray' },
  { id: 'vintage', label: 'Vintage' },
  { id: 'cool', label: 'Cool' },
  { id: 'warm', label: 'Warm' },
  { id: 'sepia', label: 'Sepia' },
  { id: 'invert', label: 'Invert' },
];

export function defaultImageAdjustments(): ImageAdjustments {
  return {
    brightness: 100,
    contrast: 100,
    saturation: 100,
    exposure: 0,
    hue: 0,
    blur: 0,
    sepia: 0,
    grayscale: 0,
    invert: 0,
    opacity: 100,
    preset: 'none',
  };
}

export function createId(prefix = 'id'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

export function isDarkColor(hex: string): boolean {
  const c = hex.replace('#', '');
  if (c.length !== 6) return false;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return 0.299 * r + 0.587 * g + 0.114 * b < 130;
}

export function defaultLineColorForBg(bg: string): string {
  return isDarkColor(bg) ? '#2C3442' : '#D5DDE8';
}

export function createBlankPage(
  paperStyle: PaperStyle = 'ruled',
  bgColor = '#FAF7F0',
  lineColor = '#DDD6C7',
  lineSpacing = 44
): NotebookPage {
  return {
    id: createId('page'),
    paperStyle,
    bgColor,
    lineColor,
    lineSpacing,
    adaptiveSubLines: true,
    strokes: [],
    shapes: [],
    texts: [],
    images: [],
    bookmarks: [],
    createdAt: Date.now(),
  };
}
