import { jsPDF } from 'jspdf';
import { Camera, NotebookPage, PAGE_H, PAGE_W } from '../types/notebook';
import { renderNotebookPage, waitForImage } from './renderPage';
import { buildPageSvgBlob } from './exportSvg';

const MAX_CANVAS_SIDE = 4096; // safe ultra-HD limit across mobile Safari/Chrome & desktop

async function preloadPageImages(pages: NotebookPage[]): Promise<Map<string, HTMLImageElement>> {
  const map = new Map<string, HTMLImageElement>();
  const srcs = new Set<string>();
  for (const p of pages) {
    for (const im of p.images) srcs.add(im.src);
  }
  await Promise.all(
    Array.from(srcs).map(async (src) => {
      try {
        const el = await waitForImage(src);
        map.set(src, el);
      } catch {
        // Skip broken images gracefully
      }
    })
  );
  return map;
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality = 0.98): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Failed to create image file'));
      },
      mime,
      quality
    );
  });
}

function safeScaleForDimensions(baseW: number, baseH: number, desiredScale: number): number {
  const maxDim = Math.max(baseW, baseH);
  const clamped = Math.min(desiredScale, MAX_CANVAS_SIDE / Math.max(1, maxDim));
  return Math.max(1, clamped);
}

export function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1500);
}

export async function renderFullPageImageBlob(
  page: NotebookPage,
  format: 'png' | 'jpeg' = 'png',
  desiredScale = 3
): Promise<Blob> {
  const overrides = await preloadPageImages([page]);
  const pixelScale = safeScaleForDimensions(PAGE_W, PAGE_H, desiredScale);
  const w = Math.round(PAGE_W * pixelScale);
  const h = Math.round(PAGE_H * pixelScale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const cam: Camera = { cx: PAGE_W / 2, cy: PAGE_H / 2, scale: pixelScale };
  renderNotebookPage(ctx, page, cam, w, h, {
    drawDeskShadow: false,
    imageOverrides: overrides,
  });
  return canvasToBlob(canvas, format === 'png' ? 'image/png' : 'image/jpeg', 0.98);
}

export async function renderZoomedViewImageBlob(
  page: NotebookPage,
  cam: Camera,
  vpW: number,
  vpH: number,
  format: 'png' | 'jpeg' = 'png',
  desiredScale = 3.5
): Promise<Blob> {
  const overrides = await preloadPageImages([page]);
  const pixelScale = safeScaleForDimensions(vpW, vpH, desiredScale);
  const w = Math.max(400, Math.round(vpW * pixelScale));
  const h = Math.max(400, Math.round(vpH * pixelScale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const scaledCam: Camera = {
    cx: cam.cx,
    cy: cam.cy,
    scale: cam.scale * pixelScale,
  };
  renderNotebookPage(ctx, page, scaledCam, w, h, {
    drawDeskShadow: false,
    imageOverrides: overrides,
  });
  return canvasToBlob(canvas, format === 'png' ? 'image/png' : 'image/jpeg', 0.98);
}

export function renderPageSvgBlob(
  page: NotebookPage,
  mode: 'full' | 'view',
  cam?: Camera,
  vpW = PAGE_W,
  vpH = PAGE_H
): Blob {
  return buildPageSvgBlob(page, mode, cam, vpW, vpH);
}

// Keep convenient backward-compatible names used by App.tsx
export async function renderFullPageJpgBlob(page: NotebookPage): Promise<Blob> {
  return renderFullPageImageBlob(page, 'jpeg', 3);
}

export async function renderZoomedViewJpgBlob(
  page: NotebookPage,
  cam: Camera,
  vpW: number,
  vpH: number
): Promise<Blob> {
  return renderZoomedViewImageBlob(page, cam, vpW, vpH, 'jpeg', 3.5);
}

export async function renderZoomedViewPdfBlob(
  page: NotebookPage,
  cam: Camera,
  vpW: number,
  vpH: number
): Promise<Blob> {
  const overrides = await preloadPageImages([page]);
  const pixelScale = safeScaleForDimensions(vpW, vpH, 3.5);
  const w = Math.max(400, Math.round(vpW * pixelScale));
  const h = Math.max(400, Math.round(vpH * pixelScale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  renderNotebookPage(ctx, page, { cx: cam.cx, cy: cam.cy, scale: cam.scale * pixelScale }, w, h, {
    drawDeskShadow: false,
    imageOverrides: overrides,
  });
  const dataUrl = canvas.toDataURL('image/png');
  const orientation = w >= h ? 'landscape' : 'portrait';
  const pdf = new jsPDF({ orientation, unit: 'px', format: [vpW, vpH] });
  pdf.addImage(dataUrl, 'PNG', 0, 0, vpW, vpH, undefined, 'FAST');
  return pdf.output('blob');
}

export async function renderSinglePagePdfBlob(page: NotebookPage): Promise<Blob> {
  const overrides = await preloadPageImages([page]);
  const pixelScale = safeScaleForDimensions(PAGE_W, PAGE_H, 2.8);
  const w = Math.round(PAGE_W * pixelScale);
  const h = Math.round(PAGE_H * pixelScale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  renderNotebookPage(ctx, page, { cx: PAGE_W / 2, cy: PAGE_H / 2, scale: pixelScale }, w, h, {
    drawDeskShadow: false,
    imageOverrides: overrides,
  });
  const dataUrl = canvas.toDataURL('image/png');
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  pdf.addImage(dataUrl, 'PNG', 0, 0, 210, 297, undefined, 'FAST');
  return pdf.output('blob');
}

export async function renderAllPagesPdfBlob(pages: NotebookPage[]): Promise<Blob> {
  const overrides = await preloadPageImages(pages);
  const pixelScale = safeScaleForDimensions(PAGE_W, PAGE_H, 2.2);
  const w = Math.round(PAGE_W * pixelScale);
  const h = Math.round(PAGE_H * pixelScale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  for (let i = 0; i < pages.length; i++) {
    if (i > 0) pdf.addPage('a4', 'portrait');
    ctx.clearRect(0, 0, w, h);
    renderNotebookPage(ctx, pages[i], { cx: PAGE_W / 2, cy: PAGE_H / 2, scale: pixelScale }, w, h, {
      drawDeskShadow: false,
      imageOverrides: overrides,
    });
    const dataUrl = canvas.toDataURL('image/jpeg', 0.96);
    pdf.addImage(dataUrl, 'JPEG', 0, 0, 210, 297, undefined, 'FAST');
  }
  return pdf.output('blob');
}

export async function shareOrDownloadFile(
  blob: Blob,
  filename: string,
  mimeType: string,
  title: string
): Promise<'shared' | 'downloaded'> {
  const file = new File([blob], filename, { type: mimeType });
  try {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({
        title,
        files: [file],
      });
      return 'shared';
    }
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') {
      return 'shared';
    }
  }
  triggerDownload(blob, filename);
  return 'downloaded';
}
