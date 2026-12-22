import {
  Camera,
  ImageAdjustments,
  ImageItem,
  NotebookPage,
  PAGE_H,
  PAGE_W,
  ShapeItem,
  StrokeItem,
  TextItem,
  isDarkColor,
} from '../types/notebook';
import { TEXT_REF_FONT, getImageDisplayRect, getTextApproxBox } from './geometry';

// Persistent image cache so high-res images draw at 60fps during pinch/pan
const imageCache = new Map<string, HTMLImageElement>();
const onImageLoadCallbacks = new Set<() => void>();

export function subscribeImageLoad(cb: () => void): () => void {
  onImageLoadCallbacks.add(cb);
  return () => onImageLoadCallbacks.delete(cb);
}

export function getCachedImage(src: string): HTMLImageElement | null {
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      onImageLoadCallbacks.forEach((fn) => fn());
    };
    img.src = src;
    imageCache.set(src, img);
  }
  if (img.complete && img.naturalWidth > 0) {
    return img;
  }
  return null;
}

export function waitForImage(src: string): Promise<HTMLImageElement> {
  const existing = getCachedImage(src);
  if (existing) return Promise.resolve(existing);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      imageCache.set(src, img);
      resolve(img);
    };
    img.onerror = reject;
    img.src = src;
  });
}

export function buildImageFilterString(adj: ImageAdjustments): string {
  // Combine exposure (-100..100) cleanly with brightness
  const expFactor = Math.max(10, adj.brightness + adj.exposure * 0.8);
  let brightness = expFactor;
  let contrast = adj.contrast;
  let saturation = adj.saturation;
  let sepia = adj.sepia;
  let grayscale = adj.grayscale;
  let invert = adj.invert;
  let hue = adj.hue;

  switch (adj.preset) {
    case 'bw':
      grayscale = 100;
      contrast = Math.min(280, contrast * 1.45);
      brightness = Math.min(220, brightness * 1.05);
      break;
    case 'scan':
      grayscale = 100;
      contrast = Math.min(300, contrast * 1.75);
      brightness = Math.min(230, brightness * 1.22);
      break;
    case 'grayscale':
      grayscale = Math.max(grayscale, 100);
      break;
    case 'sepia':
      sepia = Math.max(sepia, 90);
      break;
    case 'vintage':
      sepia = Math.max(sepia, 42);
      contrast = contrast * 0.92;
      brightness = brightness * 1.04;
      saturation = saturation * 0.82;
      break;
    case 'cool':
      hue += -14;
      saturation *= 0.95;
      brightness *= 1.03;
      break;
    case 'warm':
      sepia = Math.max(sepia, 22);
      saturation *= 1.15;
      brightness *= 1.03;
      break;
    case 'invert':
      invert = invert === 0 ? 100 : invert;
      break;
    default:
      break;
  }

  const parts: string[] = [];
  if (brightness !== 100) parts.push(`brightness(${brightness.toFixed(0)}%)`);
  if (contrast !== 100) parts.push(`contrast(${contrast.toFixed(0)}%)`);
  if (saturation !== 100) parts.push(`saturate(${saturation.toFixed(0)}%)`);
  if (hue !== 0) parts.push(`hue-rotate(${hue.toFixed(0)}deg)`);
  if (adj.blur > 0) parts.push(`blur(${adj.blur.toFixed(1)}px)`);
  if (sepia > 0) parts.push(`sepia(${sepia.toFixed(0)}%)`);
  if (grayscale > 0) parts.push(`grayscale(${grayscale.toFixed(0)}%)`);
  if (invert > 0) parts.push(`invert(${invert.toFixed(0)}%)`);
  return parts.length > 0 ? parts.join(' ') : 'none';
}

function drawPaperPattern(
  ctx: CanvasRenderingContext2D,
  page: NotebookPage,
  cam: Camera,
  vpW: number,
  vpH: number,
  visLeft: number,
  visTop: number,
  visRight: number,
  visBottom: number
) {
  const { paperStyle, lineColor, lineSpacing, adaptiveSubLines, bgColor } = page;
  if (paperStyle === 'blank') return;

  const dark = isDarkColor(bgColor);
  const toSX = (px: number) => (px - cam.cx) * cam.scale + vpW / 2;
  const toSY = (py: number) => (py - cam.cy) * cam.scale + vpH / 2;

  const drawHGrid = (step: number, startY: number, color: string, lineW: number, alpha: number) => {
    const pxGap = step * cam.scale;
    if (pxGap < 5) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    const firstIdx = Math.max(0, Math.floor((visTop - startY) / step));
    const lastIdx = Math.min(Math.floor((PAGE_H - startY) / step), Math.ceil((visBottom - startY) / step));
    const sx1 = toSX(Math.max(0, visLeft));
    const sx2 = toSX(Math.min(PAGE_W, visRight));
    for (let i = firstIdx; i <= lastIdx; i++) {
      const py = startY + i * step;
      if (py < 0 || py > PAGE_H) continue;
      const sy = Math.round(toSY(py)) + 0.5;
      ctx.moveTo(sx1, sy);
      ctx.lineTo(sx2, sy);
    }
    ctx.stroke();
    ctx.restore();
  };

  const drawVGrid = (step: number, startX: number, color: string, lineW: number, alpha: number) => {
    const pxGap = step * cam.scale;
    if (pxGap < 5) return;
    ctx.save();
    ctx.strokeStyle = color;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = lineW;
    ctx.beginPath();
    const firstIdx = Math.max(0, Math.floor((visLeft - startX) / step));
    const lastIdx = Math.min(Math.floor((PAGE_W - startX) / step), Math.ceil((visRight - startX) / step));
    const sy1 = toSY(Math.max(0, visTop));
    const sy2 = toSY(Math.min(PAGE_H, visBottom));
    for (let i = firstIdx; i <= lastIdx; i++) {
      const px = startX + i * step;
      if (px < 0 || px > PAGE_W) continue;
      const sx = Math.round(toSX(px)) + 0.5;
      ctx.moveTo(sx, sy1);
      ctx.lineTo(sx, sy2);
    }
    ctx.stroke();
    ctx.restore();
  };

  if (paperStyle === 'ruled' || paperStyle === 'cornell') {
    const headerY = paperStyle === 'cornell' ? 132 : 92;
    const baseGapPx = lineSpacing * cam.scale;

    // Adaptive sub-lines so micro-writing at 10x / 100x / 1000x ALWAYS has crisp lines!
    if (adaptiveSubLines) {
      let step = lineSpacing;
      const tiers: { step: number; alpha: number }[] = [];
      for (let d = 0; d < 5; d++) {
        step /= 4;
        const pxGap = step * cam.scale;
        if (pxGap >= 14 && pxGap <= 600) {
          const fade = Math.min(1, (pxGap - 14) / 26);
          tiers.push({ step, alpha: (dark ? 0.28 : 0.34) * fade });
        }
      }
      for (const t of tiers) {
        drawHGrid(t.step, headerY, lineColor, 0.75, t.alpha);
      }
    }

    // Primary lines stay crisp 1px screen width
    if (baseGapPx >= 5) {
      drawHGrid(lineSpacing, headerY, lineColor, 1, 0.92);
    }

    // Header rule
    if (headerY >= visTop && headerY <= visBottom) {
      ctx.save();
      ctx.strokeStyle = dark ? '#3D4759' : '#B8C4D4';
      ctx.lineWidth = 1.25;
      const sy = Math.round(toSY(headerY)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(toSX(Math.max(0, visLeft)), sy);
      ctx.lineTo(toSX(Math.min(PAGE_W, visRight)), sy);
      ctx.stroke();
      ctx.restore();
    }

    // Margin line (red/coral subtle notebook rule)
    const marginX = paperStyle === 'cornell' ? 250 : 96;
    if (marginX >= visLeft && marginX <= visRight) {
      ctx.save();
      ctx.strokeStyle = dark ? 'rgba(248, 113, 113, 0.38)' : 'rgba(220, 82, 82, 0.38)';
      ctx.lineWidth = 1;
      const sx = Math.round(toSX(marginX)) + 0.5;
      ctx.beginPath();
      ctx.moveTo(sx, toSY(Math.max(0, visTop)));
      ctx.lineTo(sx, toSY(Math.min(PAGE_H, visBottom)));
      ctx.stroke();
      ctx.restore();
    }
  } else if (paperStyle === 'grid') {
    if (adaptiveSubLines) {
      let step = lineSpacing;
      for (let d = 0; d < 5; d++) {
        step /= 4;
        const pxGap = step * cam.scale;
        if (pxGap >= 14 && pxGap <= 600) {
          const fade = Math.min(1, (pxGap - 14) / 26);
          const alpha = (dark ? 0.24 : 0.28) * fade;
          drawHGrid(step, 0, lineColor, 0.75, alpha);
          drawVGrid(step, 0, lineColor, 0.75, alpha);
        }
      }
    }
    drawHGrid(lineSpacing, 0, lineColor, 1, 0.88);
    drawVGrid(lineSpacing, 0, lineColor, 1, 0.88);
  } else if (paperStyle === 'dots') {
    const drawDotTier = (step: number, radiusPx: number, alpha: number) => {
      const pxGap = step * cam.scale;
      if (pxGap < 9) return;
      const i0 = Math.max(1, Math.floor(visLeft / step));
      const i1 = Math.min(Math.floor((PAGE_W - 1) / step), Math.ceil(visRight / step));
      const j0 = Math.max(1, Math.floor(visTop / step));
      const j1 = Math.min(Math.floor((PAGE_H - 1) / step), Math.ceil(visBottom / step));
      // Cap total dots drawn in one frame for performance
      if ((i1 - i0) * (j1 - j0) > 6000) return;

      ctx.save();
      ctx.fillStyle = lineColor;
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      for (let j = j0; j <= j1; j++) {
        const sy = toSY(j * step);
        for (let i = i0; i <= i1; i++) {
          const sx = toSX(i * step);
          ctx.moveTo(sx + radiusPx, sy);
          ctx.arc(sx, sy, radiusPx, 0, Math.PI * 2);
        }
      }
      ctx.fill();
      ctx.restore();
    };

    if (adaptiveSubLines) {
      let step = lineSpacing;
      for (let d = 0; d < 5; d++) {
        step /= 4;
        const pxGap = step * cam.scale;
        if (pxGap >= 16 && pxGap <= 600) {
          const fade = Math.min(1, (pxGap - 16) / 26);
          drawDotTier(step, 1.0, (dark ? 0.45 : 0.42) * fade);
        }
      }
    }
    drawDotTier(lineSpacing, Math.max(1.15, Math.min(2.2, 1.4)), 0.92);
  }
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

function drawImageItem(
  ctx: CanvasRenderingContext2D,
  item: ImageItem,
  cam: Camera,
  vpW: number,
  vpH: number,
  isSelected: boolean,
  showHandles: boolean,
  overrideEl?: HTMLImageElement
) {
  const el = overrideEl || getCachedImage(item.src);
  const { visW, visH } = getImageDisplayRect(item);
  const sw = visW * cam.scale;
  const sh = visH * cam.scale;
  const cx = (item.x - cam.cx) * cam.scale + vpW / 2;
  const cy = (item.y - cam.cy) * cam.scale + vpH / 2;

  // Quick screen-space culling
  const diag = Math.hypot(sw, sh) * 0.6 + 60;
  if (cx + diag < 0 || cx - diag > vpW || cy + diag < 0 || cy - diag > vpH) return;

  ctx.save();
  ctx.translate(cx, cy);
  if (item.rotation !== 0) {
    ctx.rotate((item.rotation * Math.PI) / 180);
  }

  const radPx = (Math.min(sw, sh) * Math.min(50, Math.max(0, item.borderRadius))) / 100;

  if (item.shadow) {
    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.22)';
    ctx.shadowBlur = Math.min(36, Math.max(6, 12 * cam.scale));
    ctx.shadowOffsetY = Math.min(18, Math.max(2, 4 * cam.scale));
    drawRoundedRectPath(ctx, -sw / 2, -sh / 2, sw, sh, radPx);
    ctx.fillStyle = 'rgba(255,255,255,1)';
    ctx.fill();
    ctx.restore();
  }

  // Clip rounded corners
  ctx.save();
  drawRoundedRectPath(ctx, -sw / 2, -sh / 2, sw, sh, radPx);
  ctx.clip();

  if (el) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, item.adjustments.opacity / 100));
    const filterStr = buildImageFilterString(item.adjustments);
    if (filterStr !== 'none') {
      ctx.filter = filterStr;
    }
    ctx.imageSmoothingEnabled = !item.crispPixels;
    if (!item.crispPixels) {
      ctx.imageSmoothingQuality = 'high';
    }
    ctx.scale(item.flipX ? -1 : 1, item.flipY ? -1 : 1);

    const sx = (item.crop.left / 100) * el.naturalWidth;
    const sy = (item.crop.top / 100) * el.naturalHeight;
    const cropW = Math.max(1, el.naturalWidth * (1 - (item.crop.left + item.crop.right) / 100));
    const cropH = Math.max(1, el.naturalHeight * (1 - (item.crop.top + item.crop.bottom) / 100));

    ctx.drawImage(el, sx, sy, cropW, cropH, -sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  } else {
    ctx.fillStyle = '#E5E7EB';
    ctx.fillRect(-sw / 2, -sh / 2, sw, sh);
  }
  ctx.restore();

  // Optional frame border
  if (item.borderWidth > 0 && item.borderColor !== 'transparent') {
    drawRoundedRectPath(ctx, -sw / 2, -sh / 2, sw, sh, radPx);
    ctx.strokeStyle = item.borderColor;
    ctx.lineWidth = Math.max(1, item.borderWidth * cam.scale);
    ctx.stroke();
  }

  // Selection outline + transform handles
  if (isSelected && showHandles) {
    ctx.save();
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 1.75;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(-sw / 2, -sh / 2, sw, sh);
    ctx.setLineDash([]);

    // Rotation stem & knob
    ctx.beginPath();
    ctx.moveTo(0, -sh / 2);
    ctx.lineTo(0, -sh / 2 - 28);
    ctx.stroke();

    ctx.fillStyle = '#FFFFFF';
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -sh / 2 - 28, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4 Corner resize knobs
    const corners = [
      [-sw / 2, -sh / 2],
      [sw / 2, -sh / 2],
      [-sw / 2, sh / 2],
      [sw / 2, sh / 2],
    ];
    for (const [kx, ky] of corners) {
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = '#1D4ED8';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(kx, ky, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  } else if (showHandles) {
    // Subtle selectable frame for unselected images while in Edit Image mode
    ctx.save();
    ctx.strokeStyle = 'rgba(29, 78, 216, 0.45)';
    ctx.lineWidth = 1.25;
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(-sw / 2, -sh / 2, sw, sh);
    ctx.restore();
  }

  ctx.restore();
}

function drawStrokeItem(
  ctx: CanvasRenderingContext2D,
  stroke: StrokeItem,
  cam: Camera,
  vpW: number,
  vpH: number,
  visLeft: number,
  visTop: number,
  visRight: number,
  visBottom: number
) {
  const pad = stroke.width + 2;
  if (
    stroke.maxX + pad < visLeft ||
    stroke.minX - pad > visRight ||
    stroke.maxY + pad < visTop ||
    stroke.minY - pad > visBottom
  ) {
    return;
  }

  const pts = stroke.points;
  if (pts.length === 0) return;

  const scale = cam.scale;
  const cx = cam.cx;
  const cy = cam.cy;
  const hw = vpW / 2;
  const hh = vpH / 2;
  const lw = Math.max(0.55, stroke.width * scale);

  const sx = (px: number) => (px - cx) * scale + hw;
  const sy = (py: number) => (py - cy) * scale + hh;

  ctx.save();
  ctx.strokeStyle = stroke.color;
  ctx.fillStyle = stroke.color;
  ctx.lineWidth = lw;

  if (stroke.tool === 'highlighter') {
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = Math.min(0.45, stroke.opacity);
  } else if (stroke.tool === 'pencil') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = Math.min(0.82, stroke.opacity * 0.78);
    // Subtle crisp graphite edge feel without bitmap blur
    ctx.setLineDash([Math.max(1.2, lw * 0.9), Math.max(0.08, lw * 0.14)]);
  } else if (stroke.tool === 'paint') {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = stroke.opacity * 0.92;
  } else {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.globalAlpha = stroke.opacity;
  }

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(sx(pts[0].x), sy(pts[0].y), Math.max(0.6, lw / 2), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Decimate tiny sub-pixel segments when zoomed way out for blistering performance
  const buildPath = () => {
    ctx.beginPath();
    let lastX = sx(pts[0].x);
    let lastY = sy(pts[0].y);
    ctx.moveTo(lastX, lastY);

    let prevX = lastX;
    let prevY = lastY;
    for (let i = 1; i < pts.length - 1; i++) {
      const px = sx(pts[i].x);
      const py = sy(pts[i].y);
      if (Math.hypot(px - prevX, py - prevY) < 0.75) continue;
      const mx = (prevX + px) / 2;
      const my = (prevY + py) / 2;
      ctx.quadraticCurveTo(prevX, prevY, mx, my);
      prevX = px;
      prevY = py;
      lastX = px;
      lastY = py;
    }
    const endX = sx(pts[pts.length - 1].x);
    const endY = sy(pts[pts.length - 1].y);
    if (lastX !== endX || lastY !== endY) {
      ctx.quadraticCurveTo(prevX, prevY, endX, endY);
    } else {
      ctx.lineTo(endX, endY);
    }
    ctx.stroke();
  };

  if (stroke.tool === 'paint' && lw >= 3) {
    // Rich dual-pass painterly stroke: wide soft halo + crisp core
    ctx.globalAlpha = stroke.opacity * 0.28;
    ctx.lineWidth = lw * 1.48;
    buildPath();
    ctx.globalAlpha = stroke.opacity * 0.86;
    ctx.lineWidth = lw * 0.92;
    buildPath();
  } else {
    buildPath();
    if (stroke.tool === 'pencil') {
      // Secondary micro-graphite pass for authentic pencil grain
      ctx.setLineDash([]);
      ctx.globalAlpha = stroke.opacity * 0.36;
      ctx.lineWidth = Math.max(0.45, lw * 0.55);
      buildPath();
    }
  }

  ctx.restore();
}

function drawShapeItem(
  ctx: CanvasRenderingContext2D,
  sh: ShapeItem,
  cam: Camera,
  vpW: number,
  vpH: number
) {
  const sx1 = (sh.x1 - cam.cx) * cam.scale + vpW / 2;
  const sy1 = (sh.y1 - cam.cy) * cam.scale + vpH / 2;
  const sx2 = (sh.x2 - cam.cx) * cam.scale + vpW / 2;
  const sy2 = (sh.y2 - cam.cy) * cam.scale + vpH / 2;

  const left = Math.min(sx1, sx2);
  const top = Math.min(sy1, sy2);
  const w = Math.abs(sx2 - sx1);
  const h = Math.abs(sy2 - sy1);

  if (left + w < -40 || left > vpW + 40 || top + h < -40 || top > vpH + 40) return;

  ctx.save();
  ctx.globalAlpha = sh.opacity;
  ctx.strokeStyle = sh.strokeColor;
  ctx.lineWidth = Math.max(0.8, sh.strokeWidth * cam.scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const hasFill = sh.fillColor && sh.fillColor !== 'transparent';
  if (hasFill) ctx.fillStyle = sh.fillColor;

  if (sh.kind === 'rect') {
    if (hasFill) ctx.fillRect(left, top, w, h);
    ctx.strokeRect(left, top, w, h);
  } else if (sh.kind === 'roundRect') {
    drawRoundedRectPath(ctx, left, top, w, h, Math.min(w, h) * 0.16);
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (sh.kind === 'ellipse') {
    ctx.beginPath();
    ctx.ellipse(left + w / 2, top + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (sh.kind === 'diamond') {
    ctx.beginPath();
    ctx.moveTo(left + w / 2, top);
    ctx.lineTo(left + w, top + h / 2);
    ctx.lineTo(left + w / 2, top + h);
    ctx.lineTo(left, top + h / 2);
    ctx.closePath();
    if (hasFill) ctx.fill();
    ctx.stroke();
  } else if (sh.kind === 'line') {
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();
  } else if (sh.kind === 'arrow') {
    ctx.beginPath();
    ctx.moveTo(sx1, sy1);
    ctx.lineTo(sx2, sy2);
    ctx.stroke();

    const angle = Math.atan2(sy2 - sy1, sx2 - sx1);
    const headLen = Math.max(8, Math.min(34, ctx.lineWidth * 4.5));
    ctx.beginPath();
    ctx.moveTo(sx2, sy2);
    ctx.lineTo(sx2 - headLen * Math.cos(angle - Math.PI / 6), sy2 - headLen * Math.sin(angle - Math.PI / 6));
    ctx.moveTo(sx2, sy2);
    ctx.lineTo(sx2 - headLen * Math.cos(angle + Math.PI / 6), sy2 - headLen * Math.sin(angle + Math.PI / 6));
    ctx.stroke();
  }

  ctx.restore();
}

function drawTextItem(
  ctx: CanvasRenderingContext2D,
  item: TextItem,
  cam: Camera,
  vpW: number,
  vpH: number,
  isSelected: boolean
) {
  const sx = (item.x - cam.cx) * cam.scale + vpW / 2;
  const sy = (item.y - cam.cy) * cam.scale + vpH / 2;
  const fontSizePx = item.fontSize * cam.scale;

  // Don't waste cycles rendering sub-pixel microscopic text below 0.5px height
  if (fontSizePx < 0.45 && !isSelected) return;

  const fontFamilyMap = {
    sans: '"Plus Jakarta Sans", system-ui, sans-serif',
    serif: '"Lora", Georgia, serif',
    mono: '"JetBrains Mono", monospace',
    hand: '"Caveat", cursive',
  };

  const { w, h } = getTextApproxBox(item, ctx);
  const bw = w * cam.scale;
  const bh = h * cam.scale;
  const diag = Math.hypot(bw, bh) * 0.65 + 40;
  if (sx + diag < 0 || sx - diag > vpW || sy + diag < 0 || sy - diag > vpH) return;

  ctx.save();
  ctx.translate(sx, sy);
  if (item.rotation !== 0) ctx.rotate((item.rotation * Math.PI) / 180);

  if (item.bgColor && item.bgColor !== 'transparent') {
    drawRoundedRectPath(ctx, -bw / 2, -bh / 2, bw, bh, Math.min(12, fontSizePx * 0.3));
    ctx.fillStyle = item.bgColor;
    ctx.fill();
  }
  if (item.borderColor && item.borderColor !== 'transparent') {
    drawRoundedRectPath(ctx, -bw / 2, -bh / 2, bw, bh, Math.min(12, fontSizePx * 0.3));
    ctx.strokeStyle = item.borderColor;
    ctx.lineWidth = Math.max(1, fontSizePx * 0.08);
    ctx.stroke();
  }

  // Render text at a healthy 64px reference size and scale down/up cleanly.
  // This prevents browser minimum-font clamping & blur when zooming 1000x or exporting!
  const textScale = fontSizePx / TEXT_REF_FONT;
  const lines = (item.text || '').split('\n');
  const lineHRef = TEXT_REF_FONT * 1.32;
  const startYRef = -((lines.length - 1) * lineHRef) / 2;
  const bwRef = bw / Math.max(1e-9, textScale);
  let anchorXRef = 0;
  if (item.align === 'left') anchorXRef = -bwRef / 2 + TEXT_REF_FONT * 0.4;
  else if (item.align === 'right') anchorXRef = bwRef / 2 - TEXT_REF_FONT * 0.4;

  ctx.save();
  ctx.scale(textScale, textScale);
  ctx.font = `${item.italic ? 'italic ' : ''}${item.bold ? '700 ' : '400 '}${TEXT_REF_FONT}px ${fontFamilyMap[item.fontFamily]}`;
  ctx.fillStyle = item.color;
  ctx.textBaseline = 'middle';
  ctx.textAlign = item.align;

  for (let i = 0; i < lines.length; i++) {
    ctx.fillText(lines[i], anchorXRef, startYRef + i * lineHRef);
  }
  ctx.restore();

  if (isSelected) {
    ctx.strokeStyle = '#1D4ED8';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(-bw / 2 - 4, -bh / 2 - 4, bw + 8, bh + 8);
  }

  ctx.restore();
}

export interface RenderOptions {
  selectedImageId?: string | null;
  showImageHandles?: boolean;
  selectedTextId?: string | null;
  activeStroke?: StrokeItem | null;
  activeShape?: ShapeItem | null;
  drawDeskShadow?: boolean;
  imageOverrides?: Map<string, HTMLImageElement>;
}

export function renderNotebookPage(
  ctx: CanvasRenderingContext2D,
  page: NotebookPage,
  cam: Camera,
  vpW: number,
  vpH: number,
  opts: RenderOptions = {}
) {
  const {
    selectedImageId = null,
    showImageHandles = false,
    selectedTextId = null,
    activeStroke = null,
    activeShape = null,
    drawDeskShadow = true,
    imageOverrides,
  } = opts;

  const pageLeft = (0 - cam.cx) * cam.scale + vpW / 2;
  const pageTop = (0 - cam.cy) * cam.scale + vpH / 2;
  const pageW = PAGE_W * cam.scale;
  const pageH = PAGE_H * cam.scale;

  const visLeft = Math.max(0, (0 - vpW / 2) / cam.scale + cam.cx);
  const visTop = Math.max(0, (0 - vpH / 2) / cam.scale + cam.cy);
  const visRight = Math.min(PAGE_W, (vpW / 2) / cam.scale + cam.cx);
  const visBottom = Math.min(PAGE_H, (vpH / 2) / cam.scale + cam.cy);

  // Subtle desk backdrop matched to paper brightness
  if (drawDeskShadow) {
    ctx.fillStyle = isDarkColor(page.bgColor) ? '#0D1016' : '#E5E7EB';
    ctx.fillRect(0, 0, vpW, vpH);

    // Soft single-elevation paper drop shadow
    ctx.save();
    ctx.shadowColor = isDarkColor(page.bgColor) ? 'rgba(0,0,0,0.5)' : 'rgba(15,23,42,0.14)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = page.bgColor;
    ctx.fillRect(pageLeft, pageTop, pageW, pageH);
    ctx.restore();
  } else {
    ctx.fillStyle = page.bgColor;
    ctx.fillRect(0, 0, vpW, vpH);
  }

  // Clip all page content cleanly to paper boundaries
  ctx.save();
  ctx.beginPath();
  ctx.rect(pageLeft, pageTop, pageW, pageH);
  ctx.clip();

  // Fill paper background inside clipped region
  ctx.fillStyle = page.bgColor;
  ctx.fillRect(
    Math.max(0, pageLeft),
    Math.max(0, pageTop),
    Math.min(vpW, pageLeft + pageW) - Math.max(0, pageLeft),
    Math.min(vpH, pageTop + pageH) - Math.max(0, pageTop)
  );

  // 1. Adaptive HD paper template lines
  drawPaperPattern(ctx, page, cam, vpW, vpH, visLeft, visTop, visRight, visBottom);

  // 2. Images layer
  for (const img of page.images) {
    drawImageItem(
      ctx,
      img,
      cam,
      vpW,
      vpH,
      img.id === selectedImageId,
      showImageHandles,
      imageOverrides?.get(img.src)
    );
  }

  // 3. Highlighter strokes behind regular ink
  for (const st of page.strokes) {
    if (st.tool === 'highlighter') {
      drawStrokeItem(ctx, st, cam, vpW, vpH, visLeft, visTop, visRight, visBottom);
    }
  }
  if (activeStroke && activeStroke.tool === 'highlighter') {
    drawStrokeItem(ctx, activeStroke, cam, vpW, vpH, visLeft, visTop, visRight, visBottom);
  }

  // 4. Vector shapes
  for (const sh of page.shapes) {
    drawShapeItem(ctx, sh, cam, vpW, vpH);
  }
  if (activeShape) {
    drawShapeItem(ctx, activeShape, cam, vpW, vpH);
  }

  // 5. Pen, Pencil, Paint vector strokes (razor crisp at 1000x!)
  for (const st of page.strokes) {
    if (st.tool !== 'highlighter') {
      drawStrokeItem(ctx, st, cam, vpW, vpH, visLeft, visTop, visRight, visBottom);
    }
  }
  if (activeStroke && activeStroke.tool !== 'highlighter') {
    drawStrokeItem(ctx, activeStroke, cam, vpW, vpH, visLeft, visTop, visRight, visBottom);
  }

  // 6. Vector text items
  for (const txt of page.texts) {
    drawTextItem(ctx, txt, cam, vpW, vpH, txt.id === selectedTextId);
  }

  ctx.restore();

  // Crisp subtle paper edge hairline
  if (drawDeskShadow) {
    ctx.strokeStyle = isDarkColor(page.bgColor) ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.12)';
    ctx.lineWidth = 1;
    ctx.strokeRect(pageLeft, pageTop, pageW, pageH);
  }
}
