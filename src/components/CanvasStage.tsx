import React, { useCallback, useEffect, useRef } from 'react';
import {
  BrushTool,
  Camera,
  EraserMode,
  ImageItem,
  NotebookPage,
  ShapeItem,
  ShapeKind,
  StrokeItem,
  StrokePoint,
  TextItem,
  ToolType,
  createId,
} from '../types/notebook';
import {
  ImageHandleType,
  clampCamera,
  computeStrokeBounds,
  eraseAreaStrokes,
  eraseShapes,
  eraseWholeStrokes,
  getImageDisplayRect,
  hitTestImage,
  hitTestImageHandle,
  hitTestText,
  screenToPage,
} from '../utils/geometry';
import { renderNotebookPage, subscribeImageLoad } from '../utils/renderPage';

interface CanvasStageProps {
  page: NotebookPage;
  camera: Camera;
  fitScale: number;
  vpW: number;
  vpH: number;
  activeTool: ToolType;
  eraserMode: EraserMode;
  shapeKind: ShapeKind;
  shapeFill: boolean;
  inkColor: string;
  strokeWidthPx: number;
  strokeOpacity: number;
  selectedImageId: string | null;
  selectedTextId: string | null;
  onCameraChange: (cam: Camera) => void;
  onPushUndo: () => void;
  onCommitStroke: (stroke: StrokeItem) => void;
  onEraseUpdate: (strokes: StrokeItem[], shapes: ShapeItem[]) => void;
  onCommitShape: (shape: ShapeItem) => void;
  onSelectImage: (id: string | null) => void;
  onUpdateImageLive: (id: string, patch: Partial<ImageItem>) => void;
  onSelectText: (id: string | null) => void;
  onCreateTextAt: (x: number, y: number) => void;
  onUpdateTextLive: (id: string, patch: Partial<TextItem>) => void;
}

interface PinchState {
  startDist: number;
  startMidX: number;
  startMidY: number;
  startCam: Camera;
  startPageX: number;
  startPageY: number;
}

interface ImageDragState {
  id: string;
  handle: ImageHandleType;
  startSX: number;
  startSY: number;
  startPX: number;
  startPY: number;
  orig: ImageItem;
  startAngle: number;
}

interface TextDragState {
  id: string;
  startPX: number;
  startPY: number;
  origX: number;
  origY: number;
}

function softTintHex(hex: string, alpha = 0.14): string {
  const c = hex.replace('#', '');
  if (c.length !== 6) return 'transparent';
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const CanvasStage: React.FC<CanvasStageProps> = ({
  page,
  camera,
  fitScale,
  vpW,
  vpH,
  activeTool,
  eraserMode,
  shapeKind,
  shapeFill,
  inkColor,
  strokeWidthPx,
  strokeOpacity,
  selectedImageId,
  selectedTextId,
  onCameraChange,
  onPushUndo,
  onCommitStroke,
  onEraseUpdate,
  onCommitShape,
  onSelectImage,
  onUpdateImageLive,
  onSelectText,
  onCreateTextAt,
  onUpdateTextLive,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const rafRef = useRef<number | null>(null);

  // Refs for latest props inside pointer handlers & rAF
  const propsRef = useRef({
    page,
    camera,
    fitScale,
    vpW,
    vpH,
    activeTool,
    eraserMode,
    shapeKind,
    shapeFill,
    inkColor,
    strokeWidthPx,
    strokeOpacity,
    selectedImageId,
    selectedTextId,
  });
  propsRef.current = {
    page,
    camera,
    fitScale,
    vpW,
    vpH,
    activeTool,
    eraserMode,
    shapeKind,
    shapeFill,
    inkColor,
    strokeWidthPx,
    strokeOpacity,
    selectedImageId,
    selectedTextId,
  };

  // Multi-touch pointer tracking
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<PinchState | null>(null);
  const waitAllUpRef = useRef(false);

  // Desktop pan state (middle mouse or alt/space drag)
  const panRef = useRef<{ startSX: number; startSY: number; startCam: Camera } | null>(null);
  const spaceDownRef = useRef(false);

  // Active tool states
  const activeStrokeRef = useRef<StrokeItem | null>(null);
  const activeShapeRef = useRef<ShapeItem | null>(null);
  const eraserCursorRef = useRef<{ x: number; y: number } | null>(null);
  const eraserUndoPushedRef = useRef(false);
  const eraserDirtyRef = useRef(false);
  const eraserWorkRef = useRef<{ strokes: StrokeItem[]; shapes: ShapeItem[] } | null>(null);
  const imageDragRef = useRef<ImageDragState | null>(null);
  const textDragRef = useRef<TextDragState | null>(null);
  const activeDrawPointerRef = useRef<number | null>(null);

  const scheduleDraw = useCallback(() => {
    if (rafRef.current !== null) return;
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = null;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const {
        page: p,
        camera: cam,
        vpW: w,
        vpH: h,
        activeTool: tool,
        selectedImageId: selImg,
        selectedTextId: selTxt,
        strokeWidthPx: swPx,
      } = propsRef.current;

      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const targetW = Math.max(1, Math.round(w * dpr));
      const targetH = Math.max(1, Math.round(h * dpr));
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Use live working arrays during active drag-erasing for instant feedback
      const renderPage: NotebookPage = eraserWorkRef.current
        ? { ...p, strokes: eraserWorkRef.current.strokes, shapes: eraserWorkRef.current.shapes }
        : p;

      renderNotebookPage(ctx, renderPage, cam, w, h, {
        selectedImageId: selImg,
        showImageHandles: tool === 'image-edit',
        selectedTextId: selTxt,
        activeStroke: activeStrokeRef.current,
        activeShape: activeShapeRef.current,
        drawDeskShadow: true,
      });

      // Subtle eraser ring indicator
      if (tool === 'eraser' && eraserCursorRef.current) {
        const ec = eraserCursorRef.current;
        ctx.save();
        ctx.strokeStyle = 'rgba(29, 78, 216, 0.75)';
        ctx.fillStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(ec.x, ec.y, Math.max(4, swPx), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    });
  }, []);

  // Re-render whenever state/props change
  useEffect(() => {
    scheduleDraw();
  }, [page, camera, vpW, vpH, activeTool, selectedImageId, selectedTextId, strokeWidthPx, scheduleDraw]);

  // Re-render when async image loads complete
  useEffect(() => {
    return subscribeImageLoad(scheduleDraw);
  }, [scheduleDraw]);

  // Track Space key for desktop pan
  useEffect(() => {
    const onKD = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        spaceDownRef.current = true;
      }
    };
    const onKU = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        spaceDownRef.current = false;
      }
    };
    window.addEventListener('keydown', onKD);
    window.addEventListener('keyup', onKU);
    return () => {
      window.removeEventListener('keydown', onKD);
      window.removeEventListener('keyup', onKU);
    };
  }, []);

  // Clean up any partial single-finger action when a 2nd finger begins pinch/pan
  const cancelSingleFingerAction = () => {
    activeStrokeRef.current = null;
    activeShapeRef.current = null;
    eraserCursorRef.current = null;
    eraserWorkRef.current = null;
    eraserDirtyRef.current = false;
    eraserUndoPushedRef.current = false;
    imageDragRef.current = null;
    textDragRef.current = null;
    activeDrawPointerRef.current = null;
    scheduleDraw();
  };

  const getLocalPos = (e: React.PointerEvent<HTMLCanvasElement> | React.WheelEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    const pos = getLocalPos(e);
    pointersRef.current.set(e.pointerId, pos);

    // Desktop middle-mouse / Space+click pan
    if (e.button === 1 || (e.button === 0 && (spaceDownRef.current || e.altKey))) {
      panRef.current = {
        startSX: pos.x,
        startSY: pos.y,
        startCam: { ...propsRef.current.camera },
      };
      return;
    }

    // Two or more fingers => direct pinch zoom + 2D pan (NO mode toggle needed!)
    if (pointersRef.current.size >= 2) {
      cancelSingleFingerAction();
      waitAllUpRef.current = true;
      const pts = Array.from(pointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const { camera: cam, vpW: w, vpH: h } = propsRef.current;
      const anchor = screenToPage(midX, midY, cam, w, h);
      pinchRef.current = {
        startDist: dist,
        startMidX: midX,
        startMidY: midY,
        startCam: { ...cam },
        startPageX: anchor.x,
        startPageY: anchor.y,
      };
      return;
    }

    if (waitAllUpRef.current) return;

    const {
      page: p,
      camera: cam,
      vpW: w,
      vpH: h,
      activeTool: tool,
      shapeKind: sk,
      shapeFill: sf,
      inkColor: color,
      strokeWidthPx: swPx,
      strokeOpacity: op,
      selectedImageId: selImgId,
    } = propsRef.current;

    const ptPage = screenToPage(pos.x, pos.y, cam, w, h);
    activeDrawPointerRef.current = e.pointerId;

    // 1. IMAGE EDIT MODE
    if (tool === 'image-edit') {
      const selImg = p.images.find((im) => im.id === selImgId) || null;
      if (selImg) {
        const handle = hitTestImageHandle(selImg, pos.x, pos.y, cam, w, h);
        if (handle) {
          onPushUndo();
          const startAngle = Math.atan2(ptPage.y - selImg.y, ptPage.x - selImg.x);
          imageDragRef.current = {
            id: selImg.id,
            handle,
            startSX: pos.x,
            startSY: pos.y,
            startPX: ptPage.x,
            startPY: ptPage.y,
            orig: JSON.parse(JSON.stringify(selImg)),
            startAngle,
          };
          return;
        }
      }
      // Check if user tapped any other image (top-most first)
      for (let i = p.images.length - 1; i >= 0; i--) {
        if (hitTestImage(p.images[i], ptPage.x, ptPage.y, 10 / cam.scale)) {
          const picked = p.images[i];
          onSelectImage(picked.id);
          onPushUndo();
          imageDragRef.current = {
            id: picked.id,
            handle: 'move',
            startSX: pos.x,
            startSY: pos.y,
            startPX: ptPage.x,
            startPY: ptPage.y,
            orig: JSON.parse(JSON.stringify(picked)),
            startAngle: Math.atan2(ptPage.y - picked.y, ptPage.x - picked.x),
          };
          return;
        }
      }
      onSelectImage(null);
      return;
    }

    // 2. TEXT TOOL
    if (tool === 'text') {
      const ctx = canvas.getContext('2d');
      for (let i = p.texts.length - 1; i >= 0; i--) {
        if (hitTestText(p.texts[i], ptPage.x, ptPage.y, 10 / cam.scale, ctx)) {
          const item = p.texts[i];
          onSelectText(item.id);
          onPushUndo();
          textDragRef.current = {
            id: item.id,
            startPX: ptPage.x,
            startPY: ptPage.y,
            origX: item.x,
            origY: item.y,
          };
          return;
        }
      }
      onCreateTextAt(ptPage.x, ptPage.y);
      return;
    }

    // 3. ERASER
    if (tool === 'eraser') {
      eraserCursorRef.current = pos;
      eraserWorkRef.current = { strokes: p.strokes, shapes: p.shapes };
      eraserDirtyRef.current = false;
      eraserUndoPushedRef.current = false;
      runEraseAt(ptPage.x, ptPage.y);
      scheduleDraw();
      return;
    }

    // 4. SHAPE TOOL
    if (tool === 'shape') {
      const pageLW = Math.max(0.0005, swPx / cam.scale);
      activeShapeRef.current = {
        id: createId('sh'),
        kind: sk,
        x1: ptPage.x,
        y1: ptPage.y,
        x2: ptPage.x,
        y2: ptPage.y,
        strokeColor: color,
        fillColor: sf ? softTintHex(color, 0.14) : 'transparent',
        strokeWidth: pageLW,
        opacity: op,
      };
      scheduleDraw();
      return;
    }

    // 5. BRUSH TOOLS (Pen, Pencil, Paint, Highlighter)
    const brush: BrushTool = tool;
    const basePageWidth =
      brush === 'highlighter'
        ? Math.max(0.001, (swPx * 3.4) / cam.scale)
        : Math.max(0.0004, swPx / cam.scale);

    const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.6;
    const firstPt: StrokePoint = { x: ptPage.x, y: ptPage.y, p: pressure };
    const bounds = computeStrokeBounds([firstPt], basePageWidth * 0.5);

    activeStrokeRef.current = {
      id: createId('st'),
      tool: brush,
      color,
      width: basePageWidth,
      opacity: brush === 'highlighter' ? Math.min(0.42, op) : op,
      points: [firstPt],
      ...bounds,
    };
    scheduleDraw();
  };

  const runEraseAt = (px: number, py: number) => {
    const work = eraserWorkRef.current;
    if (!work) return;
    const { camera: cam, strokeWidthPx: swPx, eraserMode: mode } = propsRef.current;
    const radius = Math.max(0.001, swPx / cam.scale);

    const strokeRes =
      mode === 'stroke'
        ? eraseWholeStrokes(work.strokes, px, py, radius)
        : eraseAreaStrokes(work.strokes, px, py, radius, createId);
    const shapeRes = eraseShapes(work.shapes, px, py, radius);

    if (strokeRes.changed || shapeRes.changed) {
      if (!eraserUndoPushedRef.current) {
        onPushUndo();
        eraserUndoPushedRef.current = true;
      }
      eraserDirtyRef.current = true;
      eraserWorkRef.current = {
        strokes: strokeRes.strokes,
        shapes: shapeRes.shapes,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = getLocalPos(e);
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, pos);
    }

    // Desktop drag pan
    if (panRef.current) {
      const dx = pos.x - panRef.current.startSX;
      const dy = pos.y - panRef.current.startSY;
      const sc = panRef.current.startCam.scale;
      onCameraChange(
        clampCamera(
          {
            cx: panRef.current.startCam.cx - dx / sc,
            cy: panRef.current.startCam.cy - dy / sc,
            scale: sc,
          },
          propsRef.current.fitScale
        )
      );
      return;
    }

    // Active 2-finger pinch zoom + simultaneous 2D scroll
    if (pinchRef.current && pointersRef.current.size >= 2) {
      const pts = Array.from(pointersRef.current.values());
      const p1 = pts[0];
      const p2 = pts[1];
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const dist = Math.max(10, Math.hypot(p2.x - p1.x, p2.y - p1.y));
      const pr = pinchRef.current;
      const { fitScale: fs, vpW: w, vpH: h } = propsRef.current;

      const rawScale = pr.startCam.scale * (dist / pr.startDist);
      const clampedScale = Math.max(fs * 0.55, Math.min(fs * 1000, rawScale));
      const newCX = pr.startPageX - (midX - w / 2) / clampedScale;
      const newCY = pr.startPageY - (midY - h / 2) / clampedScale;
      onCameraChange(clampCamera({ cx: newCX, cy: newCY, scale: clampedScale }, fs));
      return;
    }

    if (waitAllUpRef.current || activeDrawPointerRef.current !== e.pointerId) return;

    const { camera: cam, vpW: w, vpH: h } = propsRef.current;
    const ptPage = screenToPage(pos.x, pos.y, cam, w, h);

    // Image drag / resize / rotate
    if (imageDragRef.current) {
      const d = imageDragRef.current;
      const orig = d.orig;
      if (d.handle === 'move') {
        onUpdateImageLive(d.id, {
          x: orig.x + (ptPage.x - d.startPX),
          y: orig.y + (ptPage.y - d.startPY),
        });
      } else if (d.handle === 'rotate') {
        const currAngle = Math.atan2(ptPage.y - orig.y, ptPage.x - orig.x);
        const deltaDeg = ((currAngle - d.startAngle) * 180) / Math.PI;
        let nextRot = orig.rotation + deltaDeg;
        if (nextRot > 180) nextRot -= 360;
        if (nextRot < -180) nextRot += 360;
        onUpdateImageLive(d.id, { rotation: Math.round(nextRot) });
      } else {
        // Corner resize relative to center in rotated local space
        const dx = ptPage.x - orig.x;
        const dy = ptPage.y - orig.y;
        const rad = (-orig.rotation * Math.PI) / 180;
        const lx = Math.abs(dx * Math.cos(rad) - dy * Math.sin(rad));
        const ly = Math.abs(dx * Math.sin(rad) + dy * Math.cos(rad));
        const cropFactorW = Math.max(0.1, 1 - (orig.crop.left + orig.crop.right) / 100);
        const cropFactorH = Math.max(0.1, 1 - (orig.crop.top + orig.crop.bottom) / 100);

        if (orig.lockAspect) {
          const origRect = getImageDisplayRect(orig);
          const origDist = Math.max(1, Math.hypot(origRect.visW / 2, origRect.visH / 2));
          const currDist = Math.max(1, Math.hypot(lx, ly));
          const ratio = currDist / origDist;
          const nextW = Math.max(0.5, orig.width * ratio);
          const nextH = nextW * (orig.naturalH / Math.max(1, orig.naturalW));
          onUpdateImageLive(d.id, { width: nextW, height: nextH });
        } else {
          const nextW = Math.max(0.5, (lx * 2) / cropFactorW);
          const nextH = Math.max(0.5, (ly * 2) / cropFactorH);
          onUpdateImageLive(d.id, { width: nextW, height: nextH });
        }
      }
      return;
    }

    // Text drag
    if (textDragRef.current) {
      const td = textDragRef.current;
      onUpdateTextLive(td.id, {
        x: td.origX + (ptPage.x - td.startPX),
        y: td.origY + (ptPage.y - td.startPY),
      });
      return;
    }

    // Active eraser sweep
    if (eraserWorkRef.current) {
      eraserCursorRef.current = pos;
      runEraseAt(ptPage.x, ptPage.y);
      scheduleDraw();
      return;
    }

    // Active shape preview
    if (activeShapeRef.current) {
      activeShapeRef.current = {
        ...activeShapeRef.current,
        x2: ptPage.x,
        y2: ptPage.y,
      };
      scheduleDraw();
      return;
    }

    // Active brush stroke
    if (activeStrokeRef.current) {
      const st = activeStrokeRef.current;
      const last = st.points[st.points.length - 1];
      // Threshold in screen pixels so writing at 1000x captures micro curves with zero bloat!
      const distPx = Math.hypot((ptPage.x - last.x) * cam.scale, (ptPage.y - last.y) * cam.scale);
      if (distPx < 1.3) return;
      const pressure = e.pointerType === 'pen' && e.pressure > 0 ? e.pressure : 0.6;
      st.points.push({ x: ptPage.x, y: ptPage.y, p: pressure });
      const pad = st.width * 0.5;
      if (ptPage.x - pad < st.minX) st.minX = ptPage.x - pad;
      if (ptPage.x + pad > st.maxX) st.maxX = ptPage.x + pad;
      if (ptPage.y - pad < st.minY) st.minY = ptPage.y - pad;
      if (ptPage.y + pad > st.maxY) st.maxY = ptPage.y + pad;
      scheduleDraw();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }

    if (panRef.current) {
      panRef.current = null;
      return;
    }

    if (pointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (pointersRef.current.size === 0) {
      waitAllUpRef.current = false;
    }

    if (activeDrawPointerRef.current !== e.pointerId) return;
    activeDrawPointerRef.current = null;

    if (imageDragRef.current) {
      imageDragRef.current = null;
      return;
    }
    if (textDragRef.current) {
      textDragRef.current = null;
      return;
    }

    if (eraserWorkRef.current) {
      if (eraserDirtyRef.current) {
        onEraseUpdate(eraserWorkRef.current.strokes, eraserWorkRef.current.shapes);
      }
      eraserWorkRef.current = null;
      eraserCursorRef.current = null;
      eraserDirtyRef.current = false;
      eraserUndoPushedRef.current = false;
      scheduleDraw();
      return;
    }

    if (activeShapeRef.current) {
      const sh = activeShapeRef.current;
      activeShapeRef.current = null;
      const dist = Math.hypot(sh.x2 - sh.x1, sh.y2 - sh.y1);
      if (dist > 0.001 / Math.max(0.001, propsRef.current.camera.scale) * 3) {
        onCommitShape(sh);
      }
      scheduleDraw();
      return;
    }

    if (activeStrokeRef.current) {
      const finished = activeStrokeRef.current;
      activeStrokeRef.current = null;
      onCommitStroke(finished);
      scheduleDraw();
    }
  };

  // Native non-passive wheel listener for rock-solid laptop trackpad & desktop mouse zoom/pan
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheelNative = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const posX = e.clientX - rect.left;
      const posY = e.clientY - rect.top;
      const { camera: cam, fitScale: fs, vpW: w, vpH: h } = propsRef.current;

      // Laptop trackpad pinch (ctrlKey/metaKey) OR Shift/Alt wheel => smooth zoom around pointer up to 1000x
      // Also zoom on discrete mouse wheel ticks when deltaX === 0 and not a tiny trackpad pan
      const isPinchZoom = e.ctrlKey || e.metaKey || e.altKey;
      const isHorizontalScroll = Math.abs(e.deltaX) > 0;

      if (isPinchZoom || (!isHorizontalScroll && e.deltaMode === 1) || (!isHorizontalScroll && Math.abs(e.deltaY) >= 40 && e.deltaMode === 0 && !e.shiftKey)) {
        const anchor = screenToPage(posX, posY, cam, w, h);
        const sens = e.ctrlKey || e.metaKey ? 0.008 : 0.0022;
        const factor = Math.exp(-e.deltaY * sens);
        const nextScale = Math.max(fs * 0.55, Math.min(fs * 1000, cam.scale * factor));
        const newCX = anchor.x - (posX - w / 2) / nextScale;
        const newCY = anchor.y - (posY - h / 2) / nextScale;
        onCameraChange(clampCamera({ cx: newCX, cy: newCY, scale: nextScale }, fs));
      } else {
        // Trackpad 2-finger smooth pan left/right/up/down
        const dx = e.shiftKey && e.deltaX === 0 ? e.deltaY : e.deltaX;
        const dy = e.shiftKey && e.deltaX === 0 ? 0 : e.deltaY;
        onCameraChange(
          clampCamera(
            {
              cx: cam.cx + dx / cam.scale,
              cy: cam.cy + dy / cam.scale,
              scale: cam.scale,
            },
            fs
          )
        );
      }
    };
    canvas.addEventListener('wheel', onWheelNative, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheelNative);
  }, [onCameraChange]);

  const cursorClass =
    activeTool === 'image-edit'
      ? 'cursor-grab active:cursor-grabbing'
      : activeTool === 'text'
        ? 'cursor-text'
        : activeTool === 'eraser'
          ? 'cursor-none'
          : 'cursor-crosshair';

  return (
    <canvas
      ref={canvasRef}
      style={{ width: vpW, height: vpH }}
      className={`block touch-none select-none ${cursorClass}`}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onContextMenu={(e) => e.preventDefault()}
    />
  );
};
