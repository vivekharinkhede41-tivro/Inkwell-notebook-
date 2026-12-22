import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  EraserMode,
  ImageAdjustments,
  ImageCrop,
  ImageItem,
  NotebookPage,
  PAGE_H,
  PAGE_W,
  PageSnapshot,
  ShapeItem,
  ShapeKind,
  StrokeItem,
  TextItem,
  ToolType,
  ZoomBookmark,
  createBlankPage,
  createId,
  defaultImageAdjustments,
  isDarkColor,
} from './types/notebook';
import { clampCamera, computeFitScale, createFitCamera } from './utils/geometry';
import { clearAllNotebookStorage, loadNotebook, saveNotebook } from './utils/storage';
import {
  renderAllPagesPdfBlob,
  renderFullPageImageBlob,
  renderPageSvgBlob,
  renderSinglePagePdfBlob,
  renderZoomedViewImageBlob,
  renderZoomedViewPdfBlob,
  shareOrDownloadFile,
  triggerDownload,
} from './utils/exportShare';
import { CanvasStage } from './components/CanvasStage';
import { TopBar } from './components/TopBar';
import { ToolsDrawer } from './components/ToolsDrawer';
import { PageMenuDrawer } from './components/PageMenuDrawer';
import { ImageEditorBar } from './components/ImageEditorBar';
import { TextEditorBar } from './components/TextEditorBar';
import { Minimap } from './components/Minimap';

const MAX_UNDO = 40;

function cloneSnapshot(page: NotebookPage): PageSnapshot {
  return {
    strokes: page.strokes.map((s) => ({ ...s, points: [...s.points] })),
    shapes: page.shapes.map((sh) => ({ ...sh })),
    texts: page.texts.map((t) => ({ ...t })),
    images: page.images.map((im) => ({
      ...im,
      crop: { ...im.crop },
      adjustments: { ...im.adjustments },
    })),
  };
}

export default function App() {
  const [viewport, setViewport] = useState({
    w: typeof window !== 'undefined' ? window.innerWidth : 390,
    h: typeof window !== 'undefined' ? window.innerHeight : 844,
  });

  const [pages, setPages] = useState<NotebookPage[]>(() => [createBlankPage('ruled', '#FAF7F0', '#DDD6C7', 44)]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [hydrated, setHydrated] = useState(false);

  const fitScale = computeFitScale(viewport.w, viewport.h);
  const [camera, setCamera] = useState<Camera>(() => createFitCamera(viewport.w, viewport.h));
  const zoomFactor = camera.scale / Math.max(0.0001, fitScale);

  // Tool state
  const [activeTool, setActiveTool] = useState<ToolType>('pen');
  const lastBrushRef = useRef<ToolType>('pen');
  const [eraserMode, setEraserMode] = useState<EraserMode>('area');
  const [shapeKind, setShapeKind] = useState<ShapeKind>('roundRect');
  const [shapeFill, setShapeFill] = useState(false);
  const [inkColor, setInkColor] = useState('#111827');
  const [strokeWidthPx, setStrokeWidthPx] = useState(2.6);
  const [strokeOpacity, setStrokeOpacity] = useState(1);

  // Drawers & active editing items
  const [toolsOpen, setToolsOpen] = useState(false);
  const [pageMenuOpen, setPageMenuOpen] = useState(false);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [selectedTextId, setSelectedTextId] = useState<string | null>(null);
  const [minimapExpanded, setMinimapExpanded] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  // Undo / Redo stacks per page ID
  const undoMapRef = useRef<Map<string, PageSnapshot[]>>(new Map());
  const redoMapRef = useRef<Map<string, PageSnapshot[]>>(new Map());
  const [, bumpHistoryVersion] = useState(0);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const currentPage = pages[Math.min(currentIndex, pages.length - 1)] || pages[0];
  const isDarkPaper = isDarkColor(currentPage.bgColor);

  const showToast = useCallback((msg: string, ms = 2600) => {
    setToast(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), ms);
  }, []);

  // Load persisted notebook from IndexedDB on boot
  useEffect(() => {
    let active = true;
    loadNotebook().then((saved) => {
      if (!active) return;
      if (saved && saved.pages.length > 0) {
        setPages(saved.pages);
        const idx = Math.max(0, Math.min(saved.pages.length - 1, saved.currentPageIndex || 0));
        setCurrentIndex(idx);
      }
      setHydrated(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Debounced autosave to IndexedDB
  useEffect(() => {
    if (!hydrated) return;
    const timer = window.setTimeout(() => {
      saveNotebook({
        pages,
        currentPageIndex: currentIndex,
        updatedAt: Date.now(),
      }).then((res) => {
        if (!res.ok) {
          showToast('Storage full — download pages as PDF to keep them safe.', 4200);
        }
      });
    }, 600);
    return () => window.clearTimeout(timer);
  }, [pages, currentIndex, hydrated, showToast]);

  // Keep viewport size synced cleanly on phone rotate / keyboard / resize
  useEffect(() => {
    const onResize = () => {
      const nw = window.innerWidth;
      const nh = window.innerHeight;
      setViewport({ w: nw, h: nh });
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Track last brush for quick eraser toggle
  useEffect(() => {
    if (
      activeTool === 'pen' ||
      activeTool === 'pencil' ||
      activeTool === 'paint' ||
      activeTool === 'highlighter'
    ) {
      lastBrushRef.current = activeTool;
    }
  }, [activeTool]);

  const updateCurrentPage = useCallback(
    (updater: (p: NotebookPage) => NotebookPage) => {
      setPages((prev) => prev.map((p, idx) => (idx === currentIndex ? updater(p) : p)));
    },
    [currentIndex]
  );

  const pushUndo = useCallback(() => {
    const page = pages[currentIndex];
    if (!page) return;
    const stack = undoMapRef.current.get(page.id) || [];
    stack.push(cloneSnapshot(page));
    if (stack.length > MAX_UNDO) stack.shift();
    undoMapRef.current.set(page.id, stack);
    redoMapRef.current.set(page.id, []);
    bumpHistoryVersion((v) => v + 1);
  }, [pages, currentIndex]);

  const handleUndo = useCallback(() => {
    const page = pages[currentIndex];
    if (!page) return;
    const undoStack = undoMapRef.current.get(page.id) || [];
    if (undoStack.length === 0) return;
    const snap = undoStack.pop()!;
    const redoStack = redoMapRef.current.get(page.id) || [];
    redoStack.push(cloneSnapshot(page));
    redoMapRef.current.set(page.id, redoStack);
    updateCurrentPage((p) => ({
      ...p,
      strokes: snap.strokes,
      shapes: snap.shapes,
      texts: snap.texts,
      images: snap.images,
    }));
    bumpHistoryVersion((v) => v + 1);
  }, [pages, currentIndex, updateCurrentPage]);

  const handleRedo = useCallback(() => {
    const page = pages[currentIndex];
    if (!page) return;
    const redoStack = redoMapRef.current.get(page.id) || [];
    if (redoStack.length === 0) return;
    const snap = redoStack.pop()!;
    const undoStack = undoMapRef.current.get(page.id) || [];
    undoStack.push(cloneSnapshot(page));
    undoMapRef.current.set(page.id, undoStack);
    updateCurrentPage((p) => ({
      ...p,
      strokes: snap.strokes,
      shapes: snap.shapes,
      texts: snap.texts,
      images: snap.images,
    }));
    bumpHistoryVersion((v) => v + 1);
  }, [pages, currentIndex, updateCurrentPage]);

  const canUndo = (undoMapRef.current.get(currentPage.id)?.length || 0) > 0;
  const canRedo = (redoMapRef.current.get(currentPage.id)?.length || 0) > 0;

  const handleFitPage = useCallback(() => {
    setCamera(createFitCamera(viewport.w, viewport.h));
  }, [viewport.w, viewport.h]);

  const handleJumpZoom = useCallback(
    (factor: number) => {
      setCamera((prev) =>
        clampCamera({ cx: prev.cx, cy: prev.cy, scale: fitScale * factor }, fitScale)
      );
    },
    [fitScale]
  );

  const handleZoomIn = useCallback(() => {
    setCamera((prev) => clampCamera({ ...prev, scale: prev.scale * 1.65 }, fitScale));
  }, [fitScale]);

  const handleZoomOut = useCallback(() => {
    setCamera((prev) => clampCamera({ ...prev, scale: prev.scale / 1.65 }, fitScale));
  }, [fitScale]);

  // Keyboard shortcuts for laptop/PC/tablet external keyboards
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        handleRedo();
      } else if (e.key === '+' || e.key === '=') {
        handleZoomIn();
      } else if (e.key === '-') {
        handleZoomOut();
      } else if (e.key === '0') {
        handleFitPage();
      } else if (e.key.toLowerCase() === 'e') {
        setActiveTool('eraser');
      } else if (e.key.toLowerCase() === 'p') {
        setActiveTool('pen');
      } else if (e.key.toLowerCase() === 'h') {
        setActiveTool('highlighter');
      } else if (e.key.toLowerCase() === 's') {
        setActiveTool('shape');
      } else if (e.key.toLowerCase() === 't') {
        e.preventDefault();
        setSelectedImageId(null);
        setActiveTool('text');
      } else if (e.key === 'PageUp') {
        e.preventDefault();
        setCurrentIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'PageDown') {
        e.preventDefault();
        setCurrentIndex((i) => Math.min(pages.length - 1, i + 1));
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        if (selectedTextId) {
          pushUndo();
          updateCurrentPage((p) => ({
            ...p,
            texts: p.texts.filter((t) => t.id !== selectedTextId),
          }));
          setSelectedTextId(null);
        } else if (selectedImageId && activeTool === 'image-edit') {
          handleImageLayerAction(selectedImageId, 'delete');
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUndo, handleRedo, handleZoomIn, handleZoomOut, handleFitPage, pages.length, selectedTextId, selectedImageId, activeTool, pushUndo, updateCurrentPage]);

  // Tool handlers
  const handleCommitStroke = useCallback(
    (stroke: StrokeItem) => {
      pushUndo();
      updateCurrentPage((p) => ({ ...p, strokes: [...p.strokes, stroke] }));
    },
    [pushUndo, updateCurrentPage]
  );

  const handleEraseUpdate = useCallback(
    (strokes: StrokeItem[], shapes: ShapeItem[]) => {
      updateCurrentPage((p) => ({ ...p, strokes, shapes }));
    },
    [updateCurrentPage]
  );

  const handleCommitShape = useCallback(
    (shape: ShapeItem) => {
      pushUndo();
      updateCurrentPage((p) => ({ ...p, shapes: [...p.shapes, shape] }));
    },
    [pushUndo, updateCurrentPage]
  );

  // Image Import & Editing
  const handleAddImageClick = () => {
    fileInputRef.current?.click();
  };

  const handleImageFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const probe = new Image();
      probe.onload = () => {
        const natW = probe.naturalWidth || 800;
        const natH = probe.naturalHeight || 600;
        // Size nicely relative to current viewport so adding an image while zoomed in 100x lands right in view!
        const visPageW = viewport.w / camera.scale;
        const visPageH = viewport.h / camera.scale;
        const targetMaxW = visPageW * 0.62;
        const targetMaxH = visPageH * 0.52;
        const ratio = Math.min(targetMaxW / natW, targetMaxH / natH);
        const w = Math.max(0.5, natW * ratio);
        const h = Math.max(0.5, natH * ratio);

        const newItem: ImageItem = {
          id: createId('img'),
          src: dataUrl,
          naturalW: natW,
          naturalH: natH,
          x: Math.max(w / 2, Math.min(PAGE_W - w / 2, camera.cx)),
          y: Math.max(h / 2, Math.min(PAGE_H - h / 2, camera.cy)),
          width: w,
          height: h,
          rotation: 0,
          flipX: false,
          flipY: false,
          lockAspect: true,
          crispPixels: false,
          borderRadius: 0,
          borderWidth: 0,
          borderColor: '#1a1d21',
          shadow: false,
          crop: { top: 0, right: 0, bottom: 0, left: 0 },
          adjustments: defaultImageAdjustments(),
        };

        pushUndo();
        updateCurrentPage((p) => ({ ...p, images: [...p.images, newItem] }));
        setSelectedImageId(newItem.id);
        setSelectedTextId(null);
        setActiveTool('image-edit');
        showToast('Drag to position, adjust, then tap OK, done.');
      };
      probe.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const handleEditImageClick = () => {
    if (currentPage.images.length === 0) {
      showToast('Add an image first.');
      return;
    }
    const lastImg = currentPage.images[currentPage.images.length - 1];
    setSelectedImageId(lastImg.id);
    setSelectedTextId(null);
    setActiveTool('image-edit');
  };

  const handleUpdateImage = useCallback(
    (id: string, patch: Partial<ImageItem>) => {
      updateCurrentPage((p) => ({
        ...p,
        images: p.images.map((im) => (im.id === id ? { ...im, ...patch } : im)),
      }));
    },
    [updateCurrentPage]
  );

  const handleUpdateAdjustments = useCallback(
    (id: string, patch: Partial<ImageAdjustments>) => {
      updateCurrentPage((p) => ({
        ...p,
        images: p.images.map((im) =>
          im.id === id ? { ...im, adjustments: { ...im.adjustments, ...patch } } : im
        ),
      }));
    },
    [updateCurrentPage]
  );

  const handleUpdateCrop = useCallback(
    (id: string, patch: Partial<ImageCrop>) => {
      updateCurrentPage((p) => ({
        ...p,
        images: p.images.map((im) =>
          im.id === id ? { ...im, crop: { ...im.crop, ...patch } } : im
        ),
      }));
    },
    [updateCurrentPage]
  );

  const handleCenterImage = useCallback(
    (id: string) => {
      pushUndo();
      handleUpdateImage(id, { x: camera.cx, y: camera.cy });
    },
    [pushUndo, handleUpdateImage, camera.cx, camera.cy]
  );

  const handleImageLayerAction = useCallback(
    (id: string, action: 'front' | 'back' | 'up' | 'down' | 'duplicate' | 'delete') => {
      pushUndo();
      updateCurrentPage((p) => {
        const idx = p.images.findIndex((im) => im.id === id);
        if (idx === -1) return p;
        const arr = [...p.images];
        const [item] = arr.splice(idx, 1);

        if (action === 'delete') {
          setSelectedImageId(arr.length > 0 ? arr[arr.length - 1].id : null);
          if (arr.length === 0) setActiveTool(lastBrushRef.current);
          return { ...p, images: arr };
        }
        if (action === 'duplicate') {
          const offset = Math.max(0.5, item.width * 0.08);
          const dup: ImageItem = {
            ...item,
            id: createId('img'),
            x: item.x + offset,
            y: item.y + offset,
            crop: { ...item.crop },
            adjustments: { ...item.adjustments },
          };
          setSelectedImageId(dup.id);
          return { ...p, images: [...p.images, dup] };
        }
        if (action === 'front') arr.push(item);
        else if (action === 'back') arr.unshift(item);
        else if (action === 'up') arr.splice(Math.min(arr.length, idx + 1), 0, item);
        else if (action === 'down') arr.splice(Math.max(0, idx - 1), 0, item);
        return { ...p, images: arr };
      });
    },
    [pushUndo, updateCurrentPage]
  );

  // Text editing
  const handleCreateTextAt = useCallback(
    (x: number, y: number) => {
      const fontSize = Math.max(0.02, 22 / camera.scale);
      const item: TextItem = {
        id: createId('txt'),
        text: 'New note',
        x,
        y,
        fontSize,
        fontFamily: 'sans',
        color: inkColor,
        bgColor: 'transparent',
        borderColor: 'transparent',
        bold: false,
        italic: false,
        align: 'left',
        rotation: 0,
        maxWidth: 0,
      };
      pushUndo();
      updateCurrentPage((p) => ({ ...p, texts: [...p.texts, item] }));
      setSelectedTextId(item.id);
    },
    [camera.scale, inkColor, pushUndo, updateCurrentPage]
  );

  const handleUpdateText = useCallback(
    (id: string, patch: Partial<TextItem>) => {
      updateCurrentPage((p) => ({
        ...p,
        texts: p.texts.map((t) => (t.id === id ? { ...t, ...patch } : t)),
      }));
    },
    [updateCurrentPage]
  );

  const handleDeleteSelectedText = useCallback(() => {
    if (!selectedTextId) return;
    pushUndo();
    updateCurrentPage((p) => ({
      ...p,
      texts: p.texts.filter((t) => t.id !== selectedTextId),
    }));
    setSelectedTextId(null);
  }, [selectedTextId, pushUndo, updateCurrentPage]);

  // Page management
  const handleAddPage = () => {
    const newPage = createBlankPage(
      currentPage.paperStyle,
      currentPage.bgColor,
      currentPage.lineColor,
      currentPage.lineSpacing
    );
    const nextIdx = currentIndex + 1;
    setPages((prev) => [...prev.slice(0, nextIdx), newPage, ...prev.slice(nextIdx)]);
    setCurrentIndex(nextIdx);
    setSelectedImageId(null);
    setSelectedTextId(null);
    setActiveTool(lastBrushRef.current);
    handleFitPage();
    showToast(`Page ${nextIdx + 1} added`);
  };

  const handleDuplicatePage = () => {
    const copy: NotebookPage = {
      ...currentPage,
      id: createId('page'),
      ...cloneSnapshot(currentPage),
      bookmarks: currentPage.bookmarks.map((b) => ({ ...b, id: createId('bm') })),
      createdAt: Date.now(),
    };
    const nextIdx = currentIndex + 1;
    setPages((prev) => [...prev.slice(0, nextIdx), copy, ...prev.slice(nextIdx)]);
    setCurrentIndex(nextIdx);
    showToast(`Duplicated to page ${nextIdx + 1}`);
  };

  const handleClearPage = () => {
    pushUndo();
    updateCurrentPage((p) => ({ ...p, strokes: [], shapes: [], texts: [], images: [] }));
    setSelectedImageId(null);
    setSelectedTextId(null);
    showToast('Page cleared');
  };

  const handleDeletePage = () => {
    if (pages.length <= 1) return;
    const nextPages = pages.filter((_, idx) => idx !== currentIndex);
    setPages(nextPages);
    setCurrentIndex(Math.min(currentIndex, nextPages.length - 1));
    setSelectedImageId(null);
    setSelectedTextId(null);
    handleFitPage();
    showToast('Page deleted');
  };

  // Zoom bookmarks
  const handleSaveBookmark = (label: string) => {
    const bm: ZoomBookmark = {
      id: createId('bm'),
      label,
      cx: camera.cx,
      cy: camera.cy,
      zoomFactor,
    };
    updateCurrentPage((p) => ({ ...p, bookmarks: [...p.bookmarks, bm] }));
    showToast(`Pinned "${label}"`);
  };

  const handleJumpBookmark = (bm: ZoomBookmark) => {
    setCamera(clampCamera({ cx: bm.cx, cy: bm.cy, scale: fitScale * bm.zoomFactor }, fitScale));
  };

  const handleDeleteBookmark = (id: string) => {
    updateCurrentPage((p) => ({
      ...p,
      bookmarks: p.bookmarks.filter((b) => b.id !== id),
    }));
  };

  // Export & Share actions
  const runExport = async (fn: () => Promise<void>) => {
    setIsExporting(true);
    try {
      await fn();
    } catch {
      showToast('Could not export file. Please try again.');
    } finally {
      setIsExporting(false);
    }
  };

  const selectedText = currentPage.texts.find((t) => t.id === selectedTextId) || null;

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden select-none touch-none">
      {/* Hidden photo picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleImageFileSelected}
        className="hidden"
      />

      {/* Full-bleed HD 1000x Vector Canvas */}
      <CanvasStage
        page={currentPage}
        camera={camera}
        fitScale={fitScale}
        vpW={viewport.w}
        vpH={viewport.h}
        activeTool={activeTool}
        eraserMode={eraserMode}
        shapeKind={shapeKind}
        shapeFill={shapeFill}
        inkColor={inkColor}
        strokeWidthPx={strokeWidthPx}
        strokeOpacity={strokeOpacity}
        selectedImageId={selectedImageId}
        selectedTextId={selectedTextId}
        onCameraChange={setCamera}
        onPushUndo={pushUndo}
        onCommitStroke={handleCommitStroke}
        onEraseUpdate={handleEraseUpdate}
        onCommitShape={handleCommitShape}
        onSelectImage={setSelectedImageId}
        onUpdateImageLive={handleUpdateImage}
        onSelectText={setSelectedTextId}
        onCreateTextAt={handleCreateTextAt}
        onUpdateTextLive={handleUpdateText}
      />

      {/* Ultra-compact top-corner bar (☰ left, direct Pen / Text / Eraser / Undo / Redo, Page/Zoom, ⋮ right) */}
      <TopBar
        activeTool={activeTool}
        inkColor={inkColor}
        pageIndex={currentIndex}
        pageCount={pages.length}
        zoomFactor={zoomFactor}
        canUndo={canUndo}
        canRedo={canRedo}
        isDarkPaper={isDarkPaper}
        onOpenTools={() => setToolsOpen(true)}
        onOpenPageMenu={() => setPageMenuOpen(true)}
        onQuickSelectPen={() => {
          setActiveTool(lastBrushRef.current);
          setSelectedImageId(null);
          setSelectedTextId(null);
        }}
        onQuickTypeText={() => {
          setSelectedImageId(null);
          setActiveTool('text');
          if (!selectedTextId) {
            handleCreateTextAt(
              Math.max(10, Math.min(PAGE_W - 10, camera.cx)),
              Math.max(10, Math.min(PAGE_H - 10, camera.cy))
            );
          }
        }}
        onQuickToggleEraser={() => {
          if (activeTool === 'eraser') setActiveTool(lastBrushRef.current);
          else setActiveTool('eraser');
          setSelectedImageId(null);
          setSelectedTextId(null);
        }}
        onQuickAddImage={handleAddImageClick}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFitPage={handleFitPage}
      />

      {/* Collapsible Minimap when zoomed in (hidden while Image/Text sheets are open) */}
      {zoomFactor > 1.35 && activeTool !== 'image-edit' && !selectedText && (
        <Minimap
          page={currentPage}
          camera={camera}
          vpW={viewport.w}
          vpH={viewport.h}
          expanded={minimapExpanded}
          onToggleExpand={() => setMinimapExpanded((v) => !v)}
          onNavigate={(cx, cy) =>
            setCamera((prev) => clampCamera({ cx, cy, scale: prev.scale }, fitScale))
          }
          onFitPage={handleFitPage}
        />
      )}

      {/* Left Tools Drawer (☰) */}
      <ToolsDrawer
        open={toolsOpen}
        onClose={() => setToolsOpen(false)}
        activeTool={activeTool}
        setActiveTool={(t) => {
          setActiveTool(t);
          if (t !== 'image-edit') setSelectedImageId(null);
          if (t !== 'text') setSelectedTextId(null);
        }}
        eraserMode={eraserMode}
        setEraserMode={setEraserMode}
        shapeKind={shapeKind}
        setShapeKind={setShapeKind}
        shapeFill={shapeFill}
        setShapeFill={setShapeFill}
        inkColor={inkColor}
        setInkColor={setInkColor}
        strokeWidthPx={strokeWidthPx}
        setStrokeWidthPx={setStrokeWidthPx}
        strokeOpacity={strokeOpacity}
        setStrokeOpacity={setStrokeOpacity}
        zoomFactor={zoomFactor}
        imageCount={currentPage.images.length}
        onAddImageClick={handleAddImageClick}
        onEditImageClick={handleEditImageClick}
      />

      {/* Right Page / Zoom / Export / Share Drawer (⋮) */}
      <PageMenuDrawer
        open={pageMenuOpen}
        onClose={() => setPageMenuOpen(false)}
        pages={pages}
        currentIndex={currentIndex}
        zoomFactor={zoomFactor}
        onPrevPage={() => {
          setCurrentIndex((i) => Math.max(0, i - 1));
          setSelectedImageId(null);
          setSelectedTextId(null);
          handleFitPage();
        }}
        onNextPage={() => {
          setCurrentIndex((i) => Math.min(pages.length - 1, i + 1));
          setSelectedImageId(null);
          setSelectedTextId(null);
          handleFitPage();
        }}
        onGoToPage={(idx) => {
          setCurrentIndex(idx);
          setSelectedImageId(null);
          setSelectedTextId(null);
          handleFitPage();
        }}
        onAddPage={handleAddPage}
        onDuplicatePage={handleDuplicatePage}
        onClearPage={handleClearPage}
        onDeletePage={handleDeletePage}
        onUpdatePageStyle={(patch) => updateCurrentPage((p) => ({ ...p, ...patch }))}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onFitPage={handleFitPage}
        onJumpZoom={handleJumpZoom}
        onSaveBookmark={handleSaveBookmark}
        onJumpBookmark={handleJumpBookmark}
        onDeleteBookmark={handleDeleteBookmark}
        isExporting={isExporting}
        onExportFullSvg={() =>
          runExport(async () => {
            const blob = renderPageSvgBlob(currentPage, 'full');
            triggerDownload(blob, `notebook-page-${currentIndex + 1}-hd.svg`);
            showToast('Infinite-HD SVG downloaded');
          })
        }
        onExportZoomedSvg={() =>
          runExport(async () => {
            const blob = renderPageSvgBlob(currentPage, 'view', camera, viewport.w, viewport.h);
            triggerDownload(blob, `notebook-page-${currentIndex + 1}-view.svg`);
            showToast('Zoomed View SVG downloaded');
          })
        }
        onExportZoomedPng={() =>
          runExport(async () => {
            const blob = await renderZoomedViewImageBlob(currentPage, camera, viewport.w, viewport.h, 'png', 3.5);
            triggerDownload(blob, `notebook-page-${currentIndex + 1}-view-hd.png`);
            showToast('Lossless HD PNG downloaded');
          })
        }
        onExportZoomedJpg={() =>
          runExport(async () => {
            const blob = await renderZoomedViewImageBlob(currentPage, camera, viewport.w, viewport.h, 'jpeg', 3.5);
            triggerDownload(blob, `notebook-page-${currentIndex + 1}-view-hd.jpg`);
            showToast('Ultra-HD JPG downloaded');
          })
        }
        onExportZoomedPdf={() =>
          runExport(async () => {
            const blob = await renderZoomedViewPdfBlob(currentPage, camera, viewport.w, viewport.h);
            triggerDownload(blob, `notebook-page-${currentIndex + 1}-view.pdf`);
            showToast('Zoomed View PDF downloaded');
          })
        }
        onExportFullPng={() =>
          runExport(async () => {
            const blob = await renderFullPageImageBlob(currentPage, 'png', 3);
            triggerDownload(blob, `notebook-page-${currentIndex + 1}-full.png`);
            showToast('Full page HD PNG downloaded');
          })
        }
        onExportFullJpg={() =>
          runExport(async () => {
            const blob = await renderFullPageImageBlob(currentPage, 'jpeg', 3);
            triggerDownload(blob, `notebook-page-${currentIndex + 1}-full.jpg`);
            showToast('Full page HD JPG downloaded');
          })
        }
        onExportPagePdf={() =>
          runExport(async () => {
            const blob = await renderSinglePagePdfBlob(currentPage);
            triggerDownload(blob, `notebook-page-${currentIndex + 1}.pdf`);
            showToast('Page PDF downloaded');
          })
        }
        onExportAllPdf={() =>
          runExport(async () => {
            const blob = await renderAllPagesPdfBlob(pages);
            triggerDownload(blob, `notebook-${pages.length}-pages.pdf`);
            showToast('All pages PDF downloaded');
          })
        }
        onShareZoomedPng={() =>
          runExport(async () => {
            const blob = await renderZoomedViewImageBlob(currentPage, camera, viewport.w, viewport.h, 'png', 3.5);
            const res = await shareOrDownloadFile(
              blob,
              `notebook-page-${currentIndex + 1}-view-hd.png`,
              'image/png',
              `Notebook Page ${currentIndex + 1}`
            );
            showToast(res === 'shared' ? 'Ready to share' : 'Direct share unavailable — HD PNG downloaded instead');
          })
        }
        onSharePagePdf={() =>
          runExport(async () => {
            const blob = await renderSinglePagePdfBlob(currentPage);
            const res = await shareOrDownloadFile(
              blob,
              `notebook-page-${currentIndex + 1}.pdf`,
              'application/pdf',
              `Notebook Page ${currentIndex + 1}`
            );
            showToast(res === 'shared' ? 'Ready to share' : 'Direct share unavailable — PDF downloaded instead');
          })
        }
        onShareAllPdf={() =>
          runExport(async () => {
            const blob = await renderAllPagesPdfBlob(pages);
            const res = await shareOrDownloadFile(
              blob,
              `notebook-${pages.length}-pages.pdf`,
              'application/pdf',
              'My Notebook'
            );
            showToast(res === 'shared' ? 'Ready to share' : 'Direct share unavailable — PDF downloaded instead');
          })
        }
        onCopyAppLink={() => {
          const cleanUrl = `${window.location.origin}${window.location.pathname}`;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard
              .writeText(cleanUrl)
              .then(() => showToast('Clean app link copied — no notes included'))
              .catch(() => showToast('Copy URL from your browser address bar'));
          } else {
            showToast('Copy URL from your browser address bar');
          }
        }}
        onResetAllData={() => {
          clearAllNotebookStorage().then(() => {
            undoMapRef.current.clear();
            redoMapRef.current.clear();
            const fresh = createBlankPage('ruled', '#FAF7F0', '#DDD6C7', 44);
            setPages([fresh]);
            setCurrentIndex(0);
            setSelectedImageId(null);
            setSelectedTextId(null);
            setActiveTool('pen');
            setCamera(createFitCamera(viewport.w, viewport.h));
            showToast('Notebook reset to a blank page');
          });
        }}
      />

      {/* Image Studio Editor Bar (only shown during Add/Edit Image; dismissed cleanly by OK, done!) */}
      {activeTool === 'image-edit' && (
        <ImageEditorBar
          images={currentPage.images}
          selectedId={selectedImageId}
          onSelectImage={setSelectedImageId}
          onUpdateImage={handleUpdateImage}
          onUpdateAdjustments={handleUpdateAdjustments}
          onUpdateCrop={handleUpdateCrop}
          onCenterImage={handleCenterImage}
          onLayerAction={handleImageLayerAction}
          onDone={() => {
            setSelectedImageId(null);
            setActiveTool(lastBrushRef.current);
          }}
        />
      )}

      {/* Text Studio Editor Bar (dismissed cleanly by OK, done!) */}
      {selectedText && activeTool !== 'image-edit' && (
        <TextEditorBar
          item={selectedText}
          onUpdate={(patch) => handleUpdateText(selectedText.id, patch)}
          onDelete={handleDeleteSelectedText}
          onDone={() => {
            setSelectedTextId(null);
            setActiveTool(lastBrushRef.current);
          }}
        />
      )}

      {/* Subtle transient toast message */}
      {toast && (
        <div className="pointer-events-none fixed left-1/2 top-14 z-50 -translate-x-1/2 max-w-[88vw] rounded-xl bg-stone-900/92 px-3.5 py-2 text-center text-[11px] font-medium text-white shadow-lg backdrop-blur-md">
          {toast}
        </div>
      )}
    </div>
  );
}
