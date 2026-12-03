import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Crop,
  RotateCw,
  Sparkles,
  Maximize2,
  Check,
  X,
  FileText,
  Sliders,
  Sun,
  Eye,
  RefreshCw,
  Wand2,
  CreditCard,
  Loader2,
} from 'lucide-react';
import { api } from '../lib/api';
import {
  distance,
  cropDocument,
  getInitialCorners,
  rotateImage90Deg,
} from '../utils/documentCropper';

export default function DocumentCropperModal({
  isOpen,
  file,
  onApplyCrop,
  onSkip,
  onClose,
}) {
  const [imageSrc, setImageSrc] = useState(null);
  const [imageObj, setImageObj] = useState(null);
  const [corners, setCorners] = useState([]); // [TL, TR, BR, BL] in image coordinates
  const [activeCornerIdx, setActiveCornerIdx] = useState(null);
  const [activeEdgeIdx, setActiveEdgeIdx] = useState(null);
  const [filterMode, setFilterMode] = useState('magic'); // 'magic', 'whitebg', 'bw', 'original'
  const [qualityPreset, setQualityPreset] = useState('balanced'); // 'light' | 'balanced' | 'hd'
  const [isComparing, setIsComparing] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState(null);
  const [isAiSnapping, setIsAiSnapping] = useState(false);
  const [aiSnapError, setAiSnapError] = useState('');
  const [rotationAngle, setRotationAngle] = useState(0);
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingStatus, setProcessingStatus] = useState('');

  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const loupeCanvasRef = useRef(null);
  const userAdjustedRef = useRef(false);

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const qualityMap = {
    light: { label: 'Light', q: 0.62, estRatio: 0.14 },
    balanced: { label: 'Balanced', q: 0.85, estRatio: 0.25 },
    hd: { label: 'HD', q: 0.94, estRatio: 0.45 },
  };

  // Draw Touch Magnifier Loupe when dragging a corner
  useEffect(() => {
    if (activeCornerIdx === null || !imageObj || !loupeCanvasRef.current || !corners[activeCornerIdx]) return;
    const ctx = loupeCanvasRef.current.getContext('2d');
    const pt = corners[activeCornerIdx];
    const size = 96;
    const zoom = 2.4;
    const srcSize = size / zoom;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#090A0F';
    ctx.fillRect(0, 0, size, size);
    ctx.drawImage(
      imageObj,
      pt.x - srcSize / 2,
      pt.y - srcSize / 2,
      srcSize,
      srcSize,
      0,
      0,
      size,
      size
    );

    // Crosshair
    ctx.strokeStyle = '#38BDF8';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(size / 2, 0);
    ctx.lineTo(size / 2, size);
    ctx.moveTo(0, size / 2);
    ctx.lineTo(size, size / 2);
    ctx.stroke();
  }, [activeCornerIdx, corners, imageObj]);

  // Load image when file changes
  useEffect(() => {
    if (!isOpen || !file) return;
    userAdjustedRef.current = false;

    const url = URL.createObjectURL(file);
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      setImageObj(img);
      setImageSrc(url);
      setRotationAngle(0);
      setFilterMode('magic');
      // Safe 5% margin so text/photo/QR is never cut off; user can drag any corner to straighten
      setCorners(getInitialCorners(img.naturalWidth, img.naturalHeight));
    };
    img.src = url;

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [isOpen, file]);

  // Track container resize to maintain correct coordinate scaling
  useEffect(() => {
    const updateContainerSize = () => {
      if (containerRef.current) {
        setContainerSize({
          width: containerRef.current.clientWidth,
          height: containerRef.current.clientHeight,
        });
      }
    };
    updateContainerSize();
    window.addEventListener('resize', updateContainerSize);
    return () => window.removeEventListener('resize', updateContainerSize);
  }, [isOpen, imageSrc]);

  // Calculate scaling factor between natural image dimensions and displayed dimensions
  const getScaleInfo = useCallback(() => {
    if (!imageObj || containerSize.width === 0 || containerSize.height === 0) {
      return { scale: 1, offsetX: 0, offsetY: 0, displayWidth: 0, displayHeight: 0 };
    }

    const imgWidth = imageObj.naturalWidth;
    const imgHeight = imageObj.naturalHeight;

    const scaleX = (containerSize.width - 48) / imgWidth;
    const scaleY = (containerSize.height - 48) / imgHeight;
    const scale = Math.min(scaleX, scaleY, 1);

    const displayWidth = imgWidth * scale;
    const displayHeight = imgHeight * scale;

    const offsetX = (containerSize.width - displayWidth) / 2;
    const offsetY = (containerSize.height - displayHeight) / 2;

    return { scale, offsetX, offsetY, displayWidth, displayHeight };
  }, [imageObj, containerSize]);

  // Convert natural image coords to display coords
  const toDisplayCoords = useCallback(
    (pt) => {
      const { scale, offsetX, offsetY } = getScaleInfo();
      return {
        x: pt.x * scale + offsetX,
        y: pt.y * scale + offsetY,
      };
    },
    [getScaleInfo]
  );

  // Convert display coords to natural image coords
  const toImageCoords = useCallback(
    (clientX, clientY) => {
      if (!containerRef.current || !imageObj) return { x: 0, y: 0 };
      const rect = containerRef.current.getBoundingClientRect();
      const clickX = clientX - rect.left;
      const clickY = clientY - rect.top;

      const { scale, offsetX, offsetY } = getScaleInfo();
      const naturalX = Math.max(0, Math.min(imageObj.naturalWidth, (clickX - offsetX) / scale));
      const naturalY = Math.max(0, Math.min(imageObj.naturalHeight, (clickY - offsetY) / scale));

      return { x: naturalX, y: naturalY };
    },
    [getScaleInfo, imageObj]
  );

  const edgeStartRef = useRef(null);

  // Pointer event handlers for dragging corners & edge midpoint bars
  const handlePointerDown = (idx) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    userAdjustedRef.current = true;
    setActiveEdgeIdx(null);
    setActiveCornerIdx(idx);
  };

  const handleEdgePointerDown = (edgeIdx) => (e) => {
    e.preventDefault();
    e.stopPropagation();
    userAdjustedRef.current = true;
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    edgeStartRef.current = {
      pt: toImageCoords(clientX, clientY),
      corners: corners.map((c) => ({ ...c })),
    };
    setActiveCornerIdx(null);
    setActiveEdgeIdx(edgeIdx);
  };

  const handlePointerMove = (e) => {
    if ((activeCornerIdx === null && activeEdgeIdx === null) || !imageObj) return;
    e.preventDefault();
    const clientX = e.touches ? e.touches[0].clientX : e.clientX;
    const clientY = e.touches ? e.touches[0].clientY : e.clientY;
    const newPt = toImageCoords(clientX, clientY);

    if (activeCornerIdx !== null) {
      setCorners((prev) => {
        const copy = [...prev];
        copy[activeCornerIdx] = newPt;
        return copy;
      });
      return;
    }

    if (activeEdgeIdx !== null && edgeStartRef.current) {
      const { pt: startPt, corners: orig } = edgeStartRef.current;
      const dx = newPt.x - startPt.x;
      const dy = newPt.y - startPt.y;
      const clampX = (v) => Math.max(0, Math.min(imageObj.naturalWidth, v));
      const clampY = (v) => Math.max(0, Math.min(imageObj.naturalHeight, v));

      // edgeIdx: 0=Top(0,1), 1=Right(1,2), 2=Bottom(2,3), 3=Left(3,0)
      const pairMap = [
        [0, 1],
        [1, 2],
        [2, 3],
        [3, 0],
      ];
      const [i1, i2] = pairMap[activeEdgeIdx];
      setCorners(() => {
        const next = orig.map((c) => ({ ...c }));
        if (activeEdgeIdx === 0 || activeEdgeIdx === 2) {
          next[i1].y = clampY(orig[i1].y + dy);
          next[i2].y = clampY(orig[i2].y + dy);
        } else {
          next[i1].x = clampX(orig[i1].x + dx);
          next[i2].x = clampX(orig[i2].x + dx);
        }
        return next;
      });
    }
  };

  const handlePointerUp = () => {
    setActiveCornerIdx(null);
    setActiveEdgeIdx(null);
    edgeStartRef.current = null;
  };

  // Rotate image 90° clockwise
  const handleRotate = () => {
    if (!imageObj) return;
    const rotatedCanvas = rotateImage90Deg(imageObj);
    const newUrl = rotatedCanvas.toDataURL('image/jpeg', 0.95);

    const rotatedImg = new Image();
    rotatedImg.onload = () => {
      setImageObj(rotatedImg);
      setImageSrc(newUrl);
      userAdjustedRef.current = false;
      setCorners(getInitialCorners(rotatedImg.naturalWidth, rotatedImg.naturalHeight));
    };
    rotatedImg.src = newUrl;
  };

  // Reset corners to safe 5% margin
  const handleResetCorners = () => {
    if (!imageObj) return;
    userAdjustedRef.current = false;
    setCorners(getInitialCorners(imageObj.naturalWidth, imageObj.naturalHeight));
  };

  // Full-frame crop (100% of image)
  const handleFullFrame = () => {
    if (!imageObj) return;
    setCorners([
      { x: 0, y: 0 },
      { x: imageObj.naturalWidth, y: 0 },
      { x: imageObj.naturalWidth, y: imageObj.naturalHeight },
      { x: 0, y: imageObj.naturalHeight },
    ]);
  };

  // Quick Aspect Ratio Presets ('idcard' = 1.586:1, 'a4' = 1:1.414)
  const handleApplyPreset = (preset) => {
    if (!imageObj) return;
    const w = imageObj.naturalWidth;
    const h = imageObj.naturalHeight;
    const targetRatio = preset === 'idcard' ? 1.586 : 1 / 1.414;
    let boxW = w * 0.86;
    let boxH = boxW / targetRatio;
    if (boxH > h * 0.86) {
      boxH = h * 0.86;
      boxW = boxH * targetRatio;
    }
    const x1 = (w - boxW) / 2;
    const y1 = (h - boxH) / 2;
    setCorners([
      { x: x1, y: y1 },
      { x: x1 + boxW, y: y1 },
      { x: x1 + boxW, y: y1 + boxH },
      { x: x1, y: y1 + boxH },
    ]);
  };

  // On-Demand Gemini Vision AI Auto-Snap (360px tiny thumbnail)
  const handleAiAutoSnap = async () => {
    if (!imageObj || isAiSnapping) return;
    setIsAiSnapping(true);
    setAiSnapError('');
    try {
      const targetW = Math.min(360, imageObj.naturalWidth);
      const scale = targetW / imageObj.naturalWidth;
      const targetH = Math.max(60, Math.round(imageObj.naturalHeight * scale));
      const thumb = document.createElement('canvas');
      thumb.width = targetW;
      thumb.height = targetH;
      thumb.getContext('2d').drawImage(imageObj, 0, 0, targetW, targetH);
      const b64 = thumb.toDataURL('image/jpeg', 0.78);

      const res = await api.detectDocumentBounds({ imageBase64: b64, mimeType: 'image/jpeg' });
      const b = res?.bounds;
      if (b) {
        const x1 = (b.xmin / 1000) * imageObj.naturalWidth;
        const y1 = (b.ymin / 1000) * imageObj.naturalHeight;
        const x2 = (b.xmax / 1000) * imageObj.naturalWidth;
        const y2 = (b.ymax / 1000) * imageObj.naturalHeight;
        setCorners([
          { x: x1, y: y1 },
          { x: x2, y: y1 },
          { x: x2, y: y2 },
          { x: x1, y: y2 },
        ]);
      }
    } catch (err) {
      const msg =
        err?.status === 404
          ? 'Backend restart/deploy required for AI Snap'
          : err?.message || 'AI snap unavailable — drag corners manually';
      setAiSnapError(msg);
      setTimeout(() => setAiSnapError(''), 4000);
    } finally {
      setIsAiSnapping(false);
    }
  };

  // Toggle Live Output Preview (straightened + enhanced)
  const handleTogglePreview = () => {
    if (previewDataUrl) {
      setPreviewDataUrl(null);
      return;
    }
    if (!imageObj || corners.length !== 4) return;
    const resultCanvas = cropDocument(imageObj, corners, filterMode);
    setPreviewDataUrl(resultCanvas.toDataURL('image/jpeg', 0.85));
  };

  // Apply native clean crop and generate optimized File
  const handleApply = async () => {
    if (!imageObj || corners.length !== 4) return;
    setIsProcessing(true);

    try {
      // Step 1: Cropping edges
      setProcessingStatus('✂️ Step 1/3: Cutting out background & edges...');
      await new Promise((r) => setTimeout(r, 220));

      // Step 2: Native Crop & Filter
      setProcessingStatus('🎨 Step 2/3: Doxie enhancing clarity & contrast...');
      const resultCanvas = cropDocument(imageObj, corners, filterMode);
      await new Promise((r) => setTimeout(r, 220));

      // Step 3: Smart Compression
      const selectedQuality = qualityMap[qualityPreset]?.q || 0.85;
      setProcessingStatus(`⚡ Step 3/3: Optimizing file size (${qualityMap[qualityPreset]?.label || 'Balanced'})...`);
      await new Promise((r) => setTimeout(r, 160));

      resultCanvas.toBlob(
        (blob) => {
          if (!blob) {
            setIsProcessing(false);
            setProcessingStatus('');
            onSkip();
            return;
          }
          const cleanFileName = file.name.replace(/\.[^.]+$/, '') + '_cropped.jpg';
          const croppedFile = new File([blob], cleanFileName, {
            type: 'image/jpeg',
            lastModified: Date.now(),
          });
          setIsProcessing(false);
          setProcessingStatus('');
          onApplyCrop(croppedFile);
        },
        'image/jpeg',
        selectedQuality
      );
    } catch (err) {
      console.error('Document crop failed:', err);
      setIsProcessing(false);
      setProcessingStatus('');
      onSkip();
    }
  };

  if (!isOpen) return null;

  const { displayWidth, displayHeight, offsetX, offsetY } = getScaleInfo();
  const displayCorners = corners.map(toDisplayCoords);

  // SVG Polygon Points
  const polygonPoints = displayCorners.map((p) => `${p.x},${p.y}`).join(' ');

  const activePresetMeta = qualityMap[qualityPreset] || qualityMap.balanced;
  const estimatedSizeBytes = file?.size
    ? Math.max(45 * 1024, Math.min(file.size * 0.9, Math.round(file.size * activePresetMeta.estRatio)))
    : 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#090A0F]/95 backdrop-blur-md select-none">
      {/* Top Header Bar */}
      <div className="flex items-center justify-between px-3 sm:px-6 py-2.5 sm:py-3.5 border-b border-[#1E293B] bg-[#0B0F19]/95 gap-2">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="w-8 h-8 sm:w-10 sm:h-10 rounded-xl bg-gradient-to-tr from-sky-500 via-indigo-500 to-blue-600 flex items-center justify-center text-white shadow-lg shadow-sky-500/20 shrink-0">
            <Sparkles className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-sm sm:text-base font-bold text-white truncate">Smart Document Scanner</h2>
              <span className="hidden xs:inline-block text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-400 border border-sky-500/30">
                Doxie Enhance
              </span>
            </div>
            <div className="flex items-center gap-2 text-[10px] sm:text-xs text-slate-400 truncate mt-0.5">
              <span>Original: <strong className="text-slate-200">{formatFileSize(file?.size)}</strong></span>
              <span>→</span>
              <span className="text-sky-400 font-semibold">
                Est: ~{formatFileSize(estimatedSizeBytes)}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={onSkip}
            className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-slate-400 hover:text-white rounded-lg hover:bg-[#182030] transition-colors cursor-pointer"
          >
            Skip Crop
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-[#182030] transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Interactive Crop Workspace */}
      <div
        ref={containerRef}
        onMouseMove={handlePointerMove}
        onMouseUp={handlePointerUp}
        onTouchMove={handlePointerMove}
        onTouchEnd={handlePointerUp}
        className="relative flex-1 w-full overflow-hidden bg-[#090A0F] flex items-center justify-center p-3 sm:p-6 touch-none cursor-crosshair"
      >
        {/* Touch Magnifier Loupe when dragging any corner */}
        {activeCornerIdx !== null && (
          <div className="absolute top-3 left-3 z-40 rounded-2xl border-2 border-sky-400 shadow-2xl shadow-sky-500/30 overflow-hidden bg-[#090A0F] pointer-events-none">
            <canvas ref={loupeCanvasRef} width={96} height={96} className="block w-24 h-24" />
            <div className="bg-[#0B0F19]/90 text-[9px] font-bold text-sky-300 text-center py-0.5 uppercase tracking-wider">
              Zoom Precision
            </div>
          </div>
        )}

        {imageSrc && displayWidth > 0 && (
          <div
            className="relative shadow-2xl shadow-black rounded-lg overflow-hidden border border-[#1E293B]"
            style={{
              width: displayWidth,
              height: displayHeight,
            }}
          >
            {/* Live Step-by-Step Processing Overlay */}
            {isProcessing && (
              <div className="absolute inset-0 z-30 bg-[#090A0F]/85 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-sky-500 via-indigo-500 to-blue-600 flex items-center justify-center text-white shadow-xl shadow-sky-500/30 mb-3 animate-bounce">
                  <Sparkles className="w-7 h-7" />
                </div>
                <h4 className="text-base font-bold text-white mb-2">Doxie is Enhancing Your Document</h4>
                <div className="flex items-center gap-2 px-4 py-2 rounded-full bg-sky-500/15 border border-sky-500/30 text-sky-300 font-semibold text-xs shadow-lg">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-sky-400" />
                  <span>{processingStatus}</span>
                </div>
              </div>
            )}

            {/* The Source Image (with live CSS preview of filter unless holding Compare) */}
            <img
              src={imageSrc}
              alt="Document for cropping"
              className="w-full h-full object-contain pointer-events-none transition-all duration-150"
              style={{
                filter: isComparing
                  ? 'none'
                  : filterMode === 'bw'
                  ? 'grayscale(100%) contrast(155%) brightness(108%)'
                  : filterMode === 'whitebg'
                  ? 'contrast(120%) brightness(112%) saturate(108%)'
                  : filterMode === 'magic'
                  ? 'contrast(116%) brightness(106%) saturate(112%)'
                  : 'none',
              }}
            />

            {/* SVG Dark Tint & Highlight Overlay */}
            <svg
              className="absolute inset-0 w-full h-full pointer-events-none"
              style={{ width: displayWidth, height: displayHeight }}
            >
              <defs>
                <mask id="cropMask">
                  <rect x="0" y="0" width="100%" height="100%" fill="white" />
                  <polygon
                    points={displayCorners.map((p) => `${p.x - offsetX},${p.y - offsetY}`).join(' ')}
                    fill="black"
                  />
                </mask>
              </defs>

              <rect
                x="0"
                y="0"
                width="100%"
                height="100%"
                fill={filterMode === 'whitebg' && !isComparing ? 'rgba(255, 255, 255, 0.85)' : 'rgba(9, 10, 15, 0.68)'}
                mask="url(#cropMask)"
              />

              <polygon
                points={displayCorners.map((p) => `${p.x - offsetX},${p.y - offsetY}`).join(' ')}
                fill="none"
                stroke="#38BDF8"
                strokeWidth="2.5"
                strokeDasharray="6 4"
                className="animate-dash"
              />
            </svg>

            {/* 4 Corner Magnetic Drag Handles */}
            {displayCorners.map((pt, idx) => {
              const label = ['Top-Left', 'Top-Right', 'Bottom-Right', 'Bottom-Left'][idx];
              const isHovered = activeCornerIdx === idx;
              return (
                <div
                  key={idx}
                  onMouseDown={handlePointerDown(idx)}
                  onTouchStart={handlePointerDown(idx)}
                  className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 cursor-grab active:cursor-grabbing group transition-transform ${
                    isHovered ? 'scale-125' : 'hover:scale-110'
                  }`}
                  style={{
                    left: pt.x - offsetX,
                    top: pt.y - offsetY,
                  }}
                  title={label}
                >
                  <div className="w-8 h-8 rounded-full bg-sky-400/30 flex items-center justify-center animate-ping absolute inset-0" />
                  <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-sky-500 to-indigo-500 border-2 border-white shadow-xl flex items-center justify-center relative">
                    <div className="w-2.5 h-2.5 bg-white rounded-full shadow" />
                  </div>
                  <div className="absolute top-9 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#0B0F19]/95 text-[10px] font-semibold text-sky-300 border border-sky-500/40 whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none">
                    {label}
                  </div>
                </div>
              );
            })}

            {/* 4 Edge Midpoint Slide Bars (Top, Right, Bottom, Left) */}
            {displayCorners.length === 4 &&
              [
                [0, 1, true],
                [1, 2, false],
                [2, 3, true],
                [3, 0, false],
              ].map(([i1, i2, isHorizontal], eIdx) => {
                const mx = (displayCorners[i1].x + displayCorners[i2].x) / 2 - offsetX;
                const my = (displayCorners[i1].y + displayCorners[i2].y) / 2 - offsetY;
                return (
                  <div
                    key={`edge-${eIdx}`}
                    onMouseDown={handleEdgePointerDown(eIdx)}
                    onTouchStart={handleEdgePointerDown(eIdx)}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 flex items-center justify-center cursor-pointer ${
                      isHorizontal ? 'w-10 h-6 cursor-ns-resize' : 'w-6 h-10 cursor-ew-resize'
                    }`}
                    style={{ left: mx, top: my }}
                    title="Drag edge"
                  >
                    <div
                      className={`rounded-full bg-white border border-sky-500 shadow-md transition-transform ${
                        activeEdgeIdx === eIdx ? 'scale-125 bg-sky-400' : ''
                      } ${isHorizontal ? 'w-6 h-1.5' : 'w-1.5 h-6'}`}
                    />
                  </div>
                );
              })}

            {/* Live Result Preview Overlay */}
            {previewDataUrl && (
              <div
                onClick={() => setPreviewDataUrl(null)}
                className="fixed inset-0 z-40 bg-black/90 flex flex-col items-center justify-center p-4 gap-3"
              >
                <div className="text-xs font-bold text-sky-400 uppercase tracking-wider">
                  Final Output Preview ({filterMode})
                </div>
                <img
                  src={previewDataUrl}
                  alt="Cropped Preview"
                  className="max-w-full max-h-[75vh] rounded-xl border border-slate-700 shadow-2xl object-contain bg-white"
                />
                <button
                  type="button"
                  onClick={() => setPreviewDataUrl(null)}
                  className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold cursor-pointer"
                >
                  Back to Cropper
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Controls & Filters Bar */}
      <div className="px-2.5 sm:px-6 py-2.5 sm:py-3.5 pb-[max(0.75rem,env(safe-area-inset-bottom))] border-t border-[#1E293B] bg-[#0B0F19]/95 backdrop-blur-md">
        <div className="max-w-5xl mx-auto flex flex-col gap-2.5">
          {/* Row 1: Enhancement Filters + Compression Quality */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Filters */}
            <div className="flex items-center flex-wrap gap-1 bg-[#121622] p-1 rounded-xl border border-[#1E293B]">
              <button
                type="button"
                onClick={() => setFilterMode('magic')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                  filterMode === 'magic'
                    ? 'bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-[#182030]'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Magic</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('whitebg')}
                title="Keep full frame & turn outer background pure white"
                className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                  filterMode === 'whitebg'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-[#182030]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>White BG</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('bw')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all flex items-center gap-1 cursor-pointer ${
                  filterMode === 'bw'
                    ? 'bg-slate-700 text-white shadow-sm'
                    : 'text-slate-400 hover:text-white hover:bg-[#182030]'
                }`}
              >
                <FileText className="w-3.5 h-3.5" />
                <span>B&amp;W</span>
              </button>
              <button
                type="button"
                onClick={() => setFilterMode('original')}
                className={`px-2.5 py-1.5 rounded-lg text-[11px] sm:text-xs font-semibold transition-all cursor-pointer ${
                  filterMode === 'original'
                    ? 'bg-slate-700 text-white'
                    : 'text-slate-400 hover:text-white hover:bg-[#182030]'
                }`}
              >
                Original
              </button>
            </div>

            {/* Compression Quality Presets */}
            <div className="flex items-center gap-1 bg-[#121622] p-1 rounded-xl border border-[#1E293B]">
              <span className="text-[10px] font-bold text-slate-400 px-1.5 hidden sm:inline">Size:</span>
              {Object.entries(qualityMap).map(([key, meta]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setQualityPreset(key)}
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer ${
                    qualityPreset === key
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'text-slate-400 hover:text-white hover:bg-[#182030]'
                  }`}
                >
                  {meta.label}
                </button>
              ))}
            </div>
          </div>

          {/* Row 2: Utility Tools & Primary Apply CTA */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={handleRotate}
                className="p-2 rounded-xl bg-[#121622] hover:bg-[#182030] text-slate-300 hover:text-white border border-[#1E293B] transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                title="Rotate 90 degrees"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Rotate</span>
              </button>
              <button
                type="button"
                onClick={handleResetCorners}
                className="p-2 rounded-xl bg-[#121622] hover:bg-[#182030] text-slate-300 hover:text-white border border-[#1E293B] transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                title="Auto frame card boundaries"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Auto Frame</span>
              </button>
              <button
                type="button"
                onClick={handleFullFrame}
                className="p-2 rounded-xl bg-[#121622] hover:bg-[#182030] text-slate-300 hover:text-white border border-[#1E293B] transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                title="Select full photo"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Full</span>
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset('idcard')}
                className="p-2 rounded-xl bg-[#121622] hover:bg-[#182030] text-slate-300 hover:text-white border border-[#1E293B] transition-colors flex items-center gap-1 text-xs font-medium cursor-pointer"
                title="ID Card aspect frame (Aadhaar / PAN / DL)"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">ID Card</span>
              </button>
              <button
                type="button"
                onClick={() => handleApplyPreset('a4')}
                className="p-2 rounded-xl bg-[#121622] hover:bg-[#182030] text-slate-300 hover:text-white border border-[#1E293B] transition-colors flex items-center gap-1 text-xs font-medium cursor-pointer"
                title="A4 Paper frame"
              >
                <FileText className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">A4</span>
              </button>
              <button
                type="button"
                onClick={handleAiAutoSnap}
                disabled={isAiSnapping}
                className="p-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 border border-sky-500/35 transition-colors flex items-center gap-1.5 text-xs font-semibold cursor-pointer disabled:opacity-50"
                title="Detect exact document edges with Gemini AI"
              >
                {isAiSnapping ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                <span>AI Snap</span>
              </button>
              <button
                type="button"
                onClick={handleTogglePreview}
                className="p-2 rounded-xl bg-[#121622] hover:bg-[#182030] text-emerald-300 hover:text-emerald-200 border border-emerald-500/30 transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer"
                title="Preview final straightened & enhanced output"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Preview</span>
              </button>
              {aiSnapError && (
                <span className="text-[11px] text-amber-400 font-medium">{aiSnapError}</span>
              )}
              {filterMode !== 'original' && (
                <button
                  type="button"
                  onMouseDown={() => setIsComparing(true)}
                  onMouseUp={() => setIsComparing(false)}
                  onMouseLeave={() => setIsComparing(false)}
                  onTouchStart={() => setIsComparing(true)}
                  onTouchEnd={() => setIsComparing(false)}
                  className={`p-2 rounded-xl border transition-colors flex items-center gap-1.5 text-xs font-medium cursor-pointer ${
                    isComparing
                      ? 'bg-sky-500/20 text-sky-300 border-sky-500/40'
                      : 'bg-[#121622] hover:bg-[#182030] text-slate-300 border-[#1E293B]'
                  }`}
                  title="Hold to compare with original photo"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span className="hidden xs:inline">Compare</span>
                </button>
              )}
            </div>

            {/* Apply & Finish Button */}
            <button
              type="button"
              onClick={handleApply}
              disabled={isProcessing}
              className="flex-1 sm:flex-none justify-center px-4 sm:px-6 py-2.5 rounded-xl bg-gradient-to-r from-sky-500 via-indigo-500 to-blue-600 hover:from-sky-400 hover:via-indigo-400 hover:to-blue-500 text-white font-bold text-xs shadow-lg shadow-sky-500/25 border border-sky-400/30 flex items-center gap-2 transition-all disabled:opacity-50 active:scale-95 cursor-pointer"
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Processing...</span>
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>Crop &amp; Scan with Doxie</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
