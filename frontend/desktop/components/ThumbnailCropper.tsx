import React, { useCallback, useEffect, useRef, useState } from 'react';
import { RotateCcw, Check, X } from 'lucide-react';

interface ThumbnailCropperProps {
  imageSrc: string;
  onConfirm: (thumbnailDataUrl: string) => void;
  onCancel: () => void;
  outputSize?: number;
}

interface CropRect {
  x: number; // display px (top-left)
  y: number;
  size: number; // display px (1:1)
}

const MIN_SIZE = 40;

const ThumbnailCropper: React.FC<ThumbnailCropperProps> = ({
  imageSrc,
  onConfirm,
  onCancel,
  outputSize = 112,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const imgRef = useRef<HTMLImageElement>(null);
  const [imgNatural, setImgNatural] = useState<{ w: number; h: number } | null>(null);
  const [displaySize, setDisplaySize] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [crop, setCrop] = useState<CropRect>({ x: 0, y: 0, size: 0 });
  const [dragState, setDragState] = useState<
    | { type: 'move'; startX: number; startY: number; orig: CropRect }
    | { type: 'resize'; handle: 'ne' | 'nw' | 'se' | 'sw'; startX: number; startY: number; orig: CropRect }
    | null
  >(null);

  // Initialize crop box once image dimensions are known
  useEffect(() => {
    if (!imgNatural || displaySize.w === 0) return;
    const minSide = Math.min(displaySize.w, displaySize.h);
    const size = Math.round(minSide * 0.7);
    const x = Math.round((displaySize.w - size) / 2);
    const y = Math.round((displaySize.h - size) / 2);
    setCrop({ x, y, size });
  }, [imgNatural, displaySize]);

  const handleImageLoad = () => {
    const img = imgRef.current;
    if (!img) return;
    setImgNatural({ w: img.naturalWidth, h: img.naturalHeight });
    setDisplaySize({ w: img.clientWidth, h: img.clientHeight });
  };

  // Clamp crop rect within image bounds
  const clampCrop = useCallback(
    (rect: CropRect): CropRect => {
      const maxX = displaySize.w - rect.size;
      const maxY = displaySize.h - rect.size;
      return {
        size: Math.max(MIN_SIZE, Math.min(rect.size, displaySize.w, displaySize.h)),
        x: Math.max(0, Math.min(rect.x, Math.max(0, maxX))),
        y: Math.max(0, Math.min(rect.y, Math.max(0, maxY))),
      };
    },
    [displaySize]
  );

  const onPointerDownMove = (e: React.PointerEvent) => {
    e.preventDefault();
    setDragState({ type: 'move', startX: e.clientX, startY: e.clientY, orig: { ...crop } });
  };

  const onPointerDownResize =
    (handle: 'ne' | 'nw' | 'se' | 'sw') => (e: React.PointerEvent) => {
      e.preventDefault();
      e.stopPropagation();
      setDragState({ type: 'resize', handle, startX: e.clientX, startY: e.clientY, orig: { ...crop } });
    };

  useEffect(() => {
    if (!dragState) return;

    const onMove = (e: PointerEvent) => {
      if (!dragState) return;
      const dx = e.clientX - dragState.startX;
      const dy = e.clientY - dragState.startY;

      if (dragState.type === 'move') {
        setCrop((prev) =>
          clampCrop({
            ...prev,
            x: dragState.orig.x + dx,
            y: dragState.orig.y + dy,
          })
        );
        return;
      }

      // resize: keep 1:1 ratio, use max of |dx|,|dy| direction
      const orig = dragState.orig;
      const handle = dragState.handle;
      // Determine growth sign per handle
      const rightHandles = ['ne', 'se'];
      const bottomHandles = ['sw', 'se'];
      const growX = rightHandles.includes(handle) ? dx : -dx;
      const growY = bottomHandles.includes(handle) ? dy : -dy;
      const delta = Math.max(growX, growY);
      const newSize = Math.max(MIN_SIZE, orig.size + delta);

      let nx = orig.x;
      let ny = orig.y;
      if (handle === 'nw' || handle === 'ne') {
        ny = orig.y + (orig.size - newSize);
      }
      if (handle === 'nw' || handle === 'sw') {
        nx = orig.x + (orig.size - newSize);
      }
      setCrop(clampCrop({ x: nx, y: ny, size: newSize }));
    };

    const onUp = () => setDragState(null);

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragState, clampCrop]);

  const handleConfirm = () => {
    const img = imgRef.current;
    if (!img || !imgNatural) return;

    const scaleX = imgNatural.w / displaySize.w;
    const scaleY = imgNatural.h / displaySize.h;

    const canvas = document.createElement('canvas');
    canvas.width = outputSize;
    canvas.height = outputSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const sx = crop.x * scaleX;
    const sy = crop.y * scaleY;
    const sSize = crop.size * ((scaleX + scaleY) / 2);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, sSize, sSize, 0, 0, outputSize, outputSize);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    onConfirm(dataUrl);
  };

  const handleReset = () => {
    if (!imgNatural || displaySize.w === 0) return;
    const minSide = Math.min(displaySize.w, displaySize.h);
    const size = Math.round(minSide * 0.7);
    setCrop({
      x: Math.round((displaySize.w - size) / 2),
      y: Math.round((displaySize.h - size) / 2),
      size,
    });
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-[110] flex items-center justify-center p-4">
      <div className="bg-white dark:bg-slate-900 rounded-xl shadow-2xl w-full max-w-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-bold text-slate-800 dark:text-slate-100">썸네일 영역 선택</h3>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
            aria-label="닫기"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-5">
          <p className="text-xs text-slate-500 dark:text-slate-400 mb-3">
            사각형 박스를 드래그해 이동하거나 모서리를 잡아 크기를 조절하세요. 비율은 1:1로 고정되며,
            선택 영역이 112×112 썸네일로 저장됩니다.
          </p>

          <div
            ref={containerRef}
            className="relative inline-block mx-auto bg-black rounded-lg overflow-hidden select-none"
            style={{ touchAction: 'none' }}
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="크롭 대상"
              onLoad={handleImageLoad}
              className="block max-w-full max-h-[60vh] object-contain"
              draggable={false}
            />
            {displaySize.w > 0 && (
              <>
                {/* dark overlay outside crop */}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    boxShadow: `0 0 0 9999px rgba(0,0,0,0.55)`,
                    clipPath: `polygon(evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, ${crop.x}px ${crop.y}px, ${crop.x}px ${
                      crop.y + crop.size
                    }px, ${crop.x + crop.size}px ${crop.y + crop.size}px, ${crop.x + crop.size}px ${crop.y}px, ${
                      crop.x
                    }px ${crop.y}px)`,
                  }}
                />
                {/* crop box */}
                <div
                  className="absolute border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,0.5)] cursor-move"
                  style={{
                    left: crop.x,
                    top: crop.y,
                    width: crop.size,
                    height: crop.size,
                  }}
                  onPointerDown={onPointerDownMove}
                >
                  {/* grid lines */}
                  <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/40" />
                    <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/40" />
                    <div className="absolute top-1/3 left-0 right-0 h-px bg-white/40" />
                    <div className="absolute top-2/3 left-0 right-0 h-px bg-white/40" />
                  </div>
                  {/* handles */}
                  {(['nw', 'ne', 'sw', 'se'] as const).map((h) => (
                    <div
                      key={h}
                      onPointerDown={onPointerDownResize(h)}
                      className="absolute w-4 h-4 bg-white border-2 border-orange-500 rounded-sm"
                      style={{
                        ...(h.includes('n') ? { top: -8 } : { bottom: -8 }),
                        ...(h.includes('w') ? { left: -8 } : { right: -8 }),
                        cursor: `${h === 'nw' || h === 'se' ? 'nwse' : 'nesw'}-resize`,
                      }}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

        <div className="px-5 py-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/60">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            출력: <span className="font-bold text-orange-600 dark:text-orange-400">{outputSize}×{outputSize}</span> JPEG
          </div>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1.5 text-sm"
            >
              <RotateCcw size={14} /> 초기화
            </button>
            <button
              type="button"
              onClick={onCancel}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300 font-medium hover:bg-slate-100 dark:hover:bg-slate-800 text-sm"
            >
              취소
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="px-5 py-2 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold flex items-center gap-1.5 text-sm shadow"
            >
              <Check size={16} /> 적용
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ThumbnailCropper;
