import {
  Camera,
  ImageItem,
  NotebookPage,
  PAGE_H,
  PAGE_W,
  ShapeItem,
  StrokeItem,
  TextItem,
  isDarkColor,
} from '../types/notebook';
import { getImageDisplayRect } from './geometry';
import { buildImageFilterString } from './renderPage';

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function fmt(n: number): string {
  // Keep 6 decimal digits so 1000x micro-notes remain mathematically exact!
  if (Math.abs(n) < 1e-6) return '0';
  return Number(n.toFixed(6)).toString();
}

function buildStrokePath(stroke: StrokeItem, tx: (x: number) => number, ty: (y: number) => number): string {
  const pts = stroke.points;
  if (pts.length === 0) return '';
  if (pts.length === 1) {
    const x = fmt(tx(pts[0].x));
    const y = fmt(ty(pts[0].y));
    return `M ${x} ${y} L ${x} ${y}`;
  }
  let d = `M ${fmt(tx(pts[0].x))} ${fmt(ty(pts[0].y))}`;
  let prevX = tx(pts[0].x);
  let prevY = ty(pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const px = tx(pts[i].x);
    const py = ty(pts[i].y);
    const mx = (prevX + px) / 2;
    const my = (prevY + py) / 2;
    d += ` Q ${fmt(prevX)} ${fmt(prevY)} ${fmt(mx)} ${fmt(my)}`;
    prevX = px;
    prevY = py;
  }
  const last = pts[pts.length - 1];
  d += ` Q ${fmt(prevX)} ${fmt(prevY)} ${fmt(tx(last.x))} ${fmt(ty(last.y))}`;
  return d;
}

function renderSvgStroke(
  st: StrokeItem,
  tx: (x: number) => number,
  ty: (y: number) => number,
  scale: number
): string {
  const d = buildStrokePath(st, tx, ty);
  if (!d) return '';
  const sw = Math.max(0.001, st.width * scale);
  const cap = st.tool === 'highlighter' ? 'butt' : 'round';
  const opacity =
    st.tool === 'highlighter'
      ? Math.min(0.45, st.opacity)
      : st.tool === 'pencil'
        ? Math.min(0.82, st.opacity * 0.78)
        : st.opacity;

  return `<path d="${d}" fill="none" stroke="${escapeXml(st.color)}" stroke-width="${fmt(sw)}" stroke-linecap="${cap}" stroke-linejoin="round" stroke-opacity="${fmt(opacity)}" />`;
}

function renderSvgShape(
  sh: ShapeItem,
  tx: (x: number) => number,
  ty: (y: number) => number,
  scale: number
): string {
  const x1 = tx(sh.x1);
  const y1 = ty(sh.y1);
  const x2 = tx(sh.x2);
  const y2 = ty(sh.y2);
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  const w = Math.abs(x2 - x1);
  const h = Math.abs(y2 - y1);
  const sw = Math.max(0.01, sh.strokeWidth * scale);
  const fill = sh.fillColor && sh.fillColor !== 'transparent' ? escapeXml(sh.fillColor) : 'none';
  const stroke = escapeXml(sh.strokeColor);
  const op = fmt(sh.opacity);

  if (sh.kind === 'rect') {
    return `<rect x="${fmt(left)}" y="${fmt(top)}" width="${fmt(w)}" height="${fmt(h)}" fill="${fill}" stroke="${stroke}" stroke-width="${fmt(sw)}" opacity="${op}" />`;
  }
  if (sh.kind === 'roundRect') {
    const r = Math.min(w, h) * 0.16;
    return `<rect x="${fmt(left)}" y="${fmt(top)}" width="${fmt(w)}" height="${fmt(h)}" rx="${fmt(r)}" ry="${fmt(r)}" fill="${fill}" stroke="${stroke}" stroke-width="${fmt(sw)}" opacity="${op}" />`;
  }
  if (sh.kind === 'ellipse') {
    return `<ellipse cx="${fmt(left + w / 2)}" cy="${fmt(top + h / 2)}" rx="${fmt(w / 2)}" ry="${fmt(h / 2)}" fill="${fill}" stroke="${stroke}" stroke-width="${fmt(sw)}" opacity="${op}" />`;
  }
  if (sh.kind === 'diamond') {
    const pts = `${fmt(left + w / 2)},${fmt(top)} ${fmt(left + w)},${fmt(top + h / 2)} ${fmt(left + w / 2)},${fmt(top + h)} ${fmt(left)},${fmt(top + h / 2)}`;
    return `<polygon points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${fmt(sw)}" stroke-linejoin="round" opacity="${op}" />`;
  }
  if (sh.kind === 'line') {
    return `<line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" stroke="${stroke}" stroke-width="${fmt(sw)}" stroke-linecap="round" opacity="${op}" />`;
  }
  if (sh.kind === 'arrow') {
    const angle = Math.atan2(y2 - y1, x2 - x1);
    const headLen = Math.max(0.2, sw * 4.5);
    const ax1 = x2 - headLen * Math.cos(angle - Math.PI / 6);
    const ay1 = y2 - headLen * Math.sin(angle - Math.PI / 6);
    const ax2 = x2 - headLen * Math.cos(angle + Math.PI / 6);
    const ay2 = y2 - headLen * Math.sin(angle + Math.PI / 6);
    return `<g stroke="${stroke}" stroke-width="${fmt(sw)}" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="${op}">
      <line x1="${fmt(x1)}" y1="${fmt(y1)}" x2="${fmt(x2)}" y2="${fmt(y2)}" />
      <polyline points="${fmt(ax1)},${fmt(ay1)} ${fmt(x2)},${fmt(y2)} ${fmt(ax2)},${fmt(ay2)}" />
    </g>`;
  }
  return '';
}

function renderSvgImage(
  img: ImageItem,
  idx: number,
  tx: (x: number) => number,
  ty: (y: number) => number,
  scale: number
): { defs: string; el: string } {
  const { visW, visH } = getImageDisplayRect(img);
  const sw = visW * scale;
  const sh = visH * scale;
  const cx = tx(img.x);
  const cy = ty(img.y);
  const rad = (Math.min(sw, sh) * Math.min(50, Math.max(0, img.borderRadius))) / 100;
  const clipId = `img_clip_${idx}`;

  const cropFracW = Math.max(0.05, 1 - (img.crop.left + img.crop.right) / 100);
  const cropFracH = Math.max(0.05, 1 - (img.crop.top + img.crop.bottom) / 100);
  const fullW = sw / cropFracW;
  const fullH = sh / cropFracH;
  const offsetX = -sw / 2 - (img.crop.left / 100) * fullW;
  const offsetY = -sh / 2 - (img.crop.top / 100) * fullH;

  const filterCss = buildImageFilterString(img.adjustments);
  const styleParts: string[] = [];
  if (filterCss !== 'none') styleParts.push(`filter: ${filterCss}`);
  if (img.crispPixels) styleParts.push(`image-rendering: pixelated`);
  const styleAttr = styleParts.length ? ` style="${escapeXml(styleParts.join('; '))}"` : '';

  const defs = `<clipPath id="${clipId}"><rect x="${fmt(-sw / 2)}" y="${fmt(-sh / 2)}" width="${fmt(sw)}" height="${fmt(sh)}" rx="${fmt(rad)}" ry="${fmt(rad)}" /></clipPath>`;

  const flipScale = `scale(${img.flipX ? -1 : 1} ${img.flipY ? -1 : 1})`;
  const borderEl =
    img.borderWidth > 0 && img.borderColor !== 'transparent'
      ? `<rect x="${fmt(-sw / 2)}" y="${fmt(-sh / 2)}" width="${fmt(sw)}" height="${fmt(sh)}" rx="${fmt(rad)}" ry="${fmt(rad)}" fill="none" stroke="${escapeXml(img.borderColor)}" stroke-width="${fmt(Math.max(0.1, img.borderWidth * scale))}" />`
      : '';

  const el = `<g transform="translate(${fmt(cx)} ${fmt(cy)}) rotate(${fmt(img.rotation)})">
    <g clip-path="url(#${clipId})" opacity="${fmt(img.adjustments.opacity / 100)}">
      <g transform="${flipScale}">
        <image href="${img.src}" x="${fmt(offsetX)}" y="${fmt(offsetY)}" width="${fmt(fullW)}" height="${fmt(fullH)}" preserveAspectRatio="none"${styleAttr} />
      </g>
    </g>
    ${borderEl}
  </g>`;

  return { defs, el };
}

function renderSvgText(
  t: TextItem,
  tx: (x: number) => number,
  ty: (y: number) => number,
  scale: number
): string {
  const sx = tx(t.x);
  const sy = ty(t.y);
  const fs = Math.max(0.005, t.fontSize * scale);
  const fontMap = {
    sans: 'Plus Jakarta Sans, system-ui, sans-serif',
    serif: 'Lora, Georgia, serif',
    mono: 'JetBrains Mono, monospace',
    hand: 'Caveat, cursive',
  };
  const lines = (t.text || '').split('\n');
  const lineH = fs * 1.32;
  const startY = -((lines.length - 1) * lineH) / 2;
  const anchor = t.align === 'left' ? 'start' : t.align === 'right' ? 'end' : 'middle';
  const maxChars = Math.max(1, ...lines.map((l) => l.length));
  const estW = maxChars * fs * 0.62 + fs * 0.8;
  const estH = lines.length * lineH + fs * 0.5;
  const textX = t.align === 'left' ? -estW / 2 + fs * 0.4 : t.align === 'right' ? estW / 2 - fs * 0.4 : 0;

  const bgRect =
    t.bgColor && t.bgColor !== 'transparent'
      ? `<rect x="${fmt(-estW / 2)}" y="${fmt(-estH / 2)}" width="${fmt(estW)}" height="${fmt(estH)}" rx="${fmt(fs * 0.25)}" fill="${escapeXml(t.bgColor)}" />`
      : '';
  const borderRect =
    t.borderColor && t.borderColor !== 'transparent'
      ? `<rect x="${fmt(-estW / 2)}" y="${fmt(-estH / 2)}" width="${fmt(estW)}" height="${fmt(estH)}" rx="${fmt(fs * 0.25)}" fill="none" stroke="${escapeXml(t.borderColor)}" stroke-width="${fmt(Math.max(0.02, fs * 0.08))}" />`
      : '';

  const tspans = lines
    .map(
      (line, i) =>
        `<tspan x="${fmt(textX)}" y="${fmt(startY + i * lineH)}" dominant-baseline="central">${escapeXml(line || ' ')}</tspan>`
    )
    .join('');

  return `<g transform="translate(${fmt(sx)} ${fmt(sy)}) rotate(${fmt(t.rotation)})">
    ${bgRect}${borderRect}
    <text font-family="${fontMap[t.fontFamily]}" font-size="${fmt(fs)}" font-weight="${t.bold ? 700 : 400}" font-style="${t.italic ? 'italic' : 'normal'}" fill="${escapeXml(t.color)}" text-anchor="${anchor}">${tspans}</text>
  </g>`;
}

function renderSvgPaperLines(
  page: NotebookPage,
  tx: (x: number) => number,
  ty: (y: number) => number,
  scale: number,
  outW: number,
  outH: number
): string {
  const { paperStyle, lineColor, lineSpacing, bgColor } = page;
  if (paperStyle === 'blank') return '';
  const dark = isDarkColor(bgColor);
  const parts: string[] = [];

  if (paperStyle === 'ruled' || paperStyle === 'cornell') {
    const headerY = paperStyle === 'cornell' ? 132 : 92;
    const marginX = paperStyle === 'cornell' ? 250 : 96;
    const step = lineSpacing;
    if (step * scale >= 6) {
      for (let y = headerY; y <= PAGE_H; y += step) {
        const sy = ty(y);
        if (sy < -10 || sy > outH + 10) continue;
        parts.push(
          `<line x1="${fmt(Math.max(0, tx(0)))}" y1="${fmt(sy)}" x2="${fmt(Math.min(outW, tx(PAGE_W)))}" y2="${fmt(sy)}" stroke="${escapeXml(lineColor)}" stroke-width="1" />`
        );
      }
    }
    const hsy = ty(headerY);
    if (hsy >= 0 && hsy <= outH) {
      parts.push(
        `<line x1="0" y1="${fmt(hsy)}" x2="${fmt(outW)}" y2="${fmt(hsy)}" stroke="${dark ? '#3D4759' : '#B8C4D4'}" stroke-width="1.25" />`
      );
    }
    const msx = tx(marginX);
    if (msx >= 0 && msx <= outW) {
      parts.push(
        `<line x1="${fmt(msx)}" y1="0" x2="${fmt(msx)}" y2="${fmt(outH)}" stroke="${dark ? 'rgba(248,113,113,0.4)' : 'rgba(220,82,82,0.4)'}" stroke-width="1" />`
      );
    }
  } else if (paperStyle === 'grid') {
    if (lineSpacing * scale >= 6) {
      for (let y = 0; y <= PAGE_H; y += lineSpacing) {
        const sy = ty(y);
        if (sy < -10 || sy > outH + 10) continue;
        parts.push(`<line x1="0" y1="${fmt(sy)}" x2="${fmt(outW)}" y2="${fmt(sy)}" stroke="${escapeXml(lineColor)}" stroke-width="1" />`);
      }
      for (let x = 0; x <= PAGE_W; x += lineSpacing) {
        const sx = tx(x);
        if (sx < -10 || sx > outW + 10) continue;
        parts.push(`<line x1="${fmt(sx)}" y1="0" x2="${fmt(sx)}" y2="${fmt(outH)}" stroke="${escapeXml(lineColor)}" stroke-width="1" />`);
      }
    }
  }
  return parts.join('\n');
}

export function buildPageSvgBlob(
  page: NotebookPage,
  mode: 'full' | 'view',
  cam?: Camera,
  vpW = PAGE_W,
  vpH = PAGE_H
): Blob {
  const outW = mode === 'full' ? PAGE_W : Math.max(400, Math.round(vpW));
  const outH = mode === 'full' ? PAGE_H : Math.max(400, Math.round(vpH));
  const activeCam: Camera =
    mode === 'full' || !cam ? { cx: PAGE_W / 2, cy: PAGE_H / 2, scale: 1 } : cam;

  const tx = (px: number) => (px - activeCam.cx) * activeCam.scale + outW / 2;
  const ty = (py: number) => (py - activeCam.cy) * activeCam.scale + outH / 2;

  const defs: string[] = [];
  const imgEls: string[] = [];
  page.images.forEach((im, idx) => {
    const res = renderSvgImage(im, idx, tx, ty, activeCam.scale);
    defs.push(res.defs);
    imgEls.push(res.el);
  });

  const highlightEls = page.strokes
    .filter((s) => s.tool === 'highlighter')
    .map((s) => renderSvgStroke(s, tx, ty, activeCam.scale))
    .join('\n');

  const shapeEls = page.shapes.map((sh) => renderSvgShape(sh, tx, ty, activeCam.scale)).join('\n');

  const inkEls = page.strokes
    .filter((s) => s.tool !== 'highlighter')
    .map((s) => renderSvgStroke(s, tx, ty, activeCam.scale))
    .join('\n');

  const textEls = page.texts.map((t) => renderSvgText(t, tx, ty, activeCam.scale)).join('\n');

  const paperLines = renderSvgPaperLines(page, tx, ty, activeCam.scale, outW, outH);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${outW} ${outH}" width="${outW}" height="${outH}">
  <defs>${defs.join('\n')}</defs>
  <rect x="0" y="0" width="${outW}" height="${outH}" fill="${escapeXml(page.bgColor)}" />
  ${paperLines}
  ${imgEls.join('\n')}
  ${highlightEls}
  ${shapeEls}
  ${inkEls}
  ${textEls}
</svg>`;

  return new Blob([svg], { type: 'image/svg+xml;charset=utf-8' });
}
