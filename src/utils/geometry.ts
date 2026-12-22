import {
  Camera,
  ImageItem,
  MAX_ZOOM_FACTOR,
  MIN_ZOOM_FACTOR,
  PAGE_H,
  PAGE_W,
  ShapeItem,
  StrokeItem,
  StrokePoint,
  TextItem,
} from '../types/notebook';

export function computeFitScale(vpW: number, vpH: number): number {
  const padX = Math.max(12, Math.min(28, vpW * 0.03));
  const padTop = 58; // leaves clean room below compact top corner bar
  const padBottom = Math.max(16, Math.min(30, vpH * 0.03));
  const availW = Math.max(120, vpW - padX * 2);
  const availH = Math.max(160, vpH - padTop - padBottom);
  return Math.min(availW / PAGE_W, availH / PAGE_H);
}

export function createFitCamera(vpW: number, vpH: number): Camera {
  const fitScale = computeFitScale(vpW, vpH);
  // Shift center slightly down so page clears the compact top bar visually
  const topOffsetPage = (58 - Math.max(16, Math.min(30, vpH * 0.03))) / 2 / fitScale;
  return {
    cx: PAGE_W / 2,
    cy: PAGE_H / 2 - topOffsetPage,
    scale: fitScale,
  };
}

export function clampCamera(cam: Camera, fitScale: number): Camera {
  const minScale = fitScale * MIN_ZOOM_FACTOR;
  const maxScale = fitScale * MAX_ZOOM_FACTOR;
  const scale = Math.max(minScale, Math.min(maxScale, cam.scale));
  // Allow slight overscroll beyond page borders so corners are easy to write in
  const marginX = PAGE_W * 0.45;
  const marginY = PAGE_H * 0.45;
  return {
    cx: Math.max(-marginX, Math.min(PAGE_W + marginX, cam.cx)),
    cy: Math.max(-marginY, Math.min(PAGE_H + marginY, cam.cy)),
    scale,
  };
}

export function screenToPage(
  sx: number,
  sy: number,
  cam: Camera,
  vpW: number,
  vpH: number
): { x: number; y: number } {
  return {
    x: (sx - vpW / 2) / cam.scale + cam.cx,
    y: (sy - vpH / 2) / cam.scale + cam.cy,
  };
}

export function pageToScreen(
  px: number,
  py: number,
  cam: Camera,
  vpW: number,
  vpH: number
): { x: number; y: number } {
  return {
    x: (px - cam.cx) * cam.scale + vpW / 2,
    y: (py - cam.cy) * cam.scale + vpH / 2,
  };
}

export function computeStrokeBounds(points: StrokePoint[], pad = 0) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (pt.x < minX) minX = pt.x;
    if (pt.y < minY) minY = pt.y;
    if (pt.x > maxX) maxX = pt.x;
    if (pt.y > maxY) maxY = pt.y;
  }
  return {
    minX: minX - pad,
    minY: minY - pad,
    maxX: maxX + pad,
    maxY: maxY + pad,
  };
}

function pointToSegmentDistSq(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ex = px - x1;
    const ey = py - y1;
    return ex * ex + ey * ey;
  }
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  if (t < 0) t = 0;
  else if (t > 1) t = 1;
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  const ex = px - projX;
  const ey = py - projY;
  return ex * ex + ey * ey;
}

/**
 * Checks whether a point is inside the stroke bbox + radius
 */
function hitsStroke(s: StrokeItem, x: number, y: number, r: number): boolean {
  const pad = r + s.width * 0.6;
  if (x < s.minX - pad || x > s.maxX + pad || y < s.minY - pad || y > s.maxY + pad) {
    return false;
  }
  const rSq = pad * pad;
  if (s.points.length === 1) {
    const dx = x - s.points[0].x;
    const dy = y - s.points[0].y;
    return dx * dx + dy * dy <= rSq;
  }
  for (let i = 1; i < s.points.length; i++) {
    const a = s.points[i - 1];
    const b = s.points[i];
    if (pointToSegmentDistSq(x, y, a.x, a.y, b.x, b.y) <= rSq) {
      return true;
    }
  }
  return false;
}

/**
 * Whole-stroke eraser: removes strokes intersected by eraser circle
 */
export function eraseWholeStrokes(
  strokes: StrokeItem[],
  x: number,
  y: number,
  radius: number
): { strokes: StrokeItem[]; changed: boolean } {
  let changed = false;
  const next = strokes.filter((s) => {
    const hit = hitsStroke(s, x, y, radius);
    if (hit) changed = true;
    return !hit;
  });
  return { strokes: changed ? next : strokes, changed };
}

/**
 * Fine vector area eraser: splits polylines cleanly around the eraser circle
 * Works identically at 1x zoom and 1000x zoom!
 */
export function eraseAreaStrokes(
  strokes: StrokeItem[],
  x: number,
  y: number,
  radius: number,
  idGen: (p: string) => string
): { strokes: StrokeItem[]; changed: boolean } {
  let changed = false;
  const out: StrokeItem[] = [];

  for (let si = 0; si < strokes.length; si++) {
    const s = strokes[si];
    const pad = radius + s.width * 0.5;
    if (x < s.minX - pad || x > s.maxX + pad || y < s.minY - pad || y > s.maxY + pad) {
      out.push(s);
      continue;
    }

    const rSq = pad * pad;
    if (s.points.length === 1) {
      const dx = x - s.points[0].x;
      const dy = y - s.points[0].y;
      if (dx * dx + dy * dy <= rSq) {
        changed = true;
        continue;
      }
      out.push(s);
      continue;
    }

    // Check if any point or segment intersects
    let anyHit = false;
    for (let i = 0; i < s.points.length; i++) {
      const p = s.points[i];
      if ((p.x - x) ** 2 + (p.y - y) ** 2 <= rSq) {
        anyHit = true;
        break;
      }
      if (i > 0) {
        const prev = s.points[i - 1];
        if (pointToSegmentDistSq(x, y, prev.x, prev.y, p.x, p.y) <= rSq) {
          anyHit = true;
          break;
        }
      }
    }

    if (!anyHit) {
      out.push(s);
      continue;
    }

    changed = true;
    const segments: StrokePoint[][] = [];
    let current: StrokePoint[] = [];

    const isInside = (px: number, py: number) => (px - x) ** 2 + (py - y) ** 2 <= rSq;

    for (let i = 0; i < s.points.length; i++) {
      const curr = s.points[i];
      const currIn = isInside(curr.x, curr.y);
      if (i > 0) {
        const prev = s.points[i - 1];
        const prevIn = isInside(prev.x, prev.y);
        // Subdivide long segment crossing the eraser circle so cuts are ultra-clean
        if (!prevIn && !currIn && pointToSegmentDistSq(x, y, prev.x, prev.y, curr.x, curr.y) <= rSq) {
          if (current.length > 0) {
            segments.push(current);
            current = [];
          }
          current.push(curr);
          continue;
        }
      }
      if (currIn) {
        if (current.length > 0) {
          segments.push(current);
          current = [];
        }
      } else {
        current.push(curr);
      }
    }
    if (current.length > 0) segments.push(current);

    for (const seg of segments) {
      if (seg.length === 0) continue;
      const b = computeStrokeBounds(seg, s.width * 0.5);
      out.push({
        ...s,
        id: segments.length === 1 ? s.id : idGen('st'),
        points: seg,
        ...b,
      });
    }
  }

  return { strokes: changed ? out : strokes, changed };
}

export function eraseShapes(
  shapes: ShapeItem[],
  x: number,
  y: number,
  radius: number
): { shapes: ShapeItem[]; changed: boolean } {
  let changed = false;
  const next = shapes.filter((sh) => {
    const minX = Math.min(sh.x1, sh.x2) - radius - sh.strokeWidth;
    const maxX = Math.max(sh.x1, sh.x2) + radius + sh.strokeWidth;
    const minY = Math.min(sh.y1, sh.y2) - radius - sh.strokeWidth;
    const maxY = Math.max(sh.y1, sh.y2) + radius + sh.strokeWidth;
    if (x < minX || x > maxX || y < minY || y > maxY) return true;

    let hit = false;
    if (sh.kind === 'line' || sh.kind === 'arrow') {
      hit = pointToSegmentDistSq(x, y, sh.x1, sh.y1, sh.x2, sh.y2) <= (radius + sh.strokeWidth) ** 2;
    } else {
      const tol = radius + sh.strokeWidth;
      const lx1 = Math.min(sh.x1, sh.x2);
      const lx2 = Math.max(sh.x1, sh.x2);
      const ly1 = Math.min(sh.y1, sh.y2);
      const ly2 = Math.max(sh.y1, sh.y2);
      const onEdge =
        Math.abs(x - lx1) <= tol ||
        Math.abs(x - lx2) <= tol ||
        Math.abs(y - ly1) <= tol ||
        Math.abs(y - ly2) <= tol;
      hit = onEdge || sh.fillColor !== 'transparent';
    }
    if (hit) changed = true;
    return !hit;
  });
  return { shapes: changed ? next : shapes, changed };
}

export type ImageHandleType = 'move' | 'tl' | 'tr' | 'bl' | 'br' | 'rotate';

export function getImageDisplayRect(img: ImageItem) {
  const cTop = img.crop.top / 100;
  const cRight = img.crop.right / 100;
  const cBottom = img.crop.bottom / 100;
  const cLeft = img.crop.left / 100;
  const visW = Math.max(4, img.width * (1 - cLeft - cRight));
  const visH = Math.max(4, img.height * (1 - cTop - cBottom));
  return { visW, visH };
}

export function hitTestImage(img: ImageItem, px: number, py: number, extraPad = 0): boolean {
  const { visW, visH } = getImageDisplayRect(img);
  const dx = px - img.x;
  const dy = py - img.y;
  const rad = (-img.rotation * Math.PI) / 180;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  return Math.abs(lx) <= visW / 2 + extraPad && Math.abs(ly) <= visH / 2 + extraPad;
}

export function hitTestImageHandle(
  img: ImageItem,
  sx: number,
  sy: number,
  cam: Camera,
  vpW: number,
  vpH: number
): ImageHandleType | null {
  const { visW, visH } = getImageDisplayRect(img);
  const center = pageToScreen(img.x, img.y, cam, vpW, vpH);
  const halfW = (visW * cam.scale) / 2;
  const halfH = (visH * cam.scale) / 2;
  const rad = (img.rotation * Math.PI) / 180;

  const toScreenLocal = (lx: number, ly: number) => ({
    x: center.x + lx * Math.cos(rad) - ly * Math.sin(rad),
    y: center.y + lx * Math.sin(rad) + ly * Math.cos(rad),
  });

  const hitRadius = 22; // comfortable Android touch target
  const rotKnob = toScreenLocal(0, -halfH - 28);
  if (Math.hypot(sx - rotKnob.x, sy - rotKnob.y) <= hitRadius) return 'rotate';

  const corners: { id: ImageHandleType; lx: number; ly: number }[] = [
    { id: 'tl', lx: -halfW, ly: -halfH },
    { id: 'tr', lx: halfW, ly: -halfH },
    { id: 'bl', lx: -halfW, ly: halfH },
    { id: 'br', lx: halfW, ly: halfH },
  ];
  for (const c of corners) {
    const pt = toScreenLocal(c.lx, c.ly);
    if (Math.hypot(sx - pt.x, sy - pt.y) <= hitRadius) return c.id;
  }

  // Fallback inside box => move
  const dx = sx - center.x;
  const dy = sy - center.y;
  const unRad = -rad;
  const lx = dx * Math.cos(unRad) - dy * Math.sin(unRad);
  const ly = dx * Math.sin(unRad) + dy * Math.cos(unRad);
  if (Math.abs(lx) <= halfW + 10 && Math.abs(ly) <= halfH + 10) return 'move';
  return null;
}

export const TEXT_REF_FONT = 64;

export function getTextApproxBox(item: TextItem, ctx?: CanvasRenderingContext2D | null) {
  const lines = (item.text || 'Text').split('\n');
  let maxChars = 4;
  let measuredMax = 0;
  const fontFamilyMap = {
    sans: '"Plus Jakarta Sans", system-ui, sans-serif',
    serif: '"Lora", Georgia, serif',
    mono: '"JetBrains Mono", monospace',
    hand: '"Caveat", cursive',
  };
  if (ctx) {
    ctx.save();
    ctx.font = `${item.italic ? 'italic ' : ''}${item.bold ? '700 ' : '400 '}${TEXT_REF_FONT}px ${fontFamilyMap[item.fontFamily]}`;
    for (const line of lines) {
      const w = ctx.measureText(line || ' ').width;
      if (w > measuredMax) measuredMax = w;
    }
    ctx.restore();
    measuredMax *= item.fontSize / TEXT_REF_FONT;
  }
  for (const l of lines) if (l.length > maxChars) maxChars = l.length;
  const w = measuredMax > 0 ? measuredMax + item.fontSize * 0.8 : maxChars * item.fontSize * 0.62 + item.fontSize * 0.8;
  const h = lines.length * item.fontSize * 1.32 + item.fontSize * 0.5;
  return { w, h };
}

export function hitTestText(
  item: TextItem,
  px: number,
  py: number,
  extraPad = 0,
  ctx?: CanvasRenderingContext2D | null
): boolean {
  const { w, h } = getTextApproxBox(item, ctx);
  const dx = px - item.x;
  const dy = py - item.y;
  const rad = (-item.rotation * Math.PI) / 180;
  const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
  const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
  return Math.abs(lx) <= w / 2 + extraPad && Math.abs(ly) <= h / 2 + extraPad;
}
