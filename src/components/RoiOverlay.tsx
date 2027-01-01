import React, { useEffect, useRef, useState } from 'react';
import { NormalizedRect } from '@shared/types';
import { clamp } from '../utils/time';

interface RoiOverlayProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  selecting: boolean;
  visible: boolean;
  roi: NormalizedRect | null;
  onFinishSelect: (rect: NormalizedRect) => void;
}

interface BoxMetrics {
  left: number;
  top: number;
  width: number;
  height: number;
}

export const RoiOverlay: React.FC<RoiOverlayProps> = ({
  videoRef,
  selecting,
  visible,
  roi,
  onFinishSelect,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [videoBox, setVideoBox] = useState<BoxMetrics | null>(null);
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null);

  // Keep overlay aligned with the exact rendered <video> rectangle (portrait & landscape)
  useEffect(() => {
    if (!visible && !selecting) return;

    const measure = () => {
      const video = videoRef.current;
      const container = containerRef.current;
      if (!video || !container) return;
      const vRect = video.getBoundingClientRect();
      const cRect = container.getBoundingClientRect();
      if (vRect.width <= 0 || vRect.height <= 0) return;
      setVideoBox({
        left: vRect.left - cRect.left,
        top: vRect.top - cRect.top,
        width: vRect.width,
        height: vRect.height,
      });
    };

    measure();
    window.addEventListener('resize', measure);
    const timer = window.setInterval(measure, 300);
    return () => {
      window.removeEventListener('resize', measure);
      window.clearInterval(timer);
    };
  }, [videoRef, visible, selecting]);

  if (!visible && !selecting) return null;

  const toNormalizedPoint = (clientX: number, clientY: number) => {
    const video = videoRef.current;
    if (!video) return null;
    const rect = video.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: clamp((clientX - rect.left) / rect.width, 0, 1),
      y: clamp((clientY - rect.top) / rect.height, 0, 1),
    };
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (!selecting) return;
    e.stopPropagation();
    e.preventDefault();
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (!pt) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragStart(pt);
    setDragCurrent(pt);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!selecting || !dragStart) return;
    const pt = toNormalizedPoint(e.clientX, e.clientY);
    if (pt) setDragCurrent(pt);
  };

  const handlePointerUp = () => {
    if (!selecting || !dragStart || !dragCurrent) return;
    const x = Math.min(dragStart.x, dragCurrent.x);
    const y = Math.min(dragStart.y, dragCurrent.y);
    const width = Math.abs(dragCurrent.x - dragStart.x);
    const height = Math.abs(dragCurrent.y - dragStart.y);
    setDragStart(null);
    setDragCurrent(null);

    if (width >= 0.02 && height >= 0.02) {
      onFinishSelect({ x, y, width, height });
    }
  };

  const activeRect: NormalizedRect | null =
    dragStart && dragCurrent
      ? {
          x: Math.min(dragStart.x, dragCurrent.x),
          y: Math.min(dragStart.y, dragCurrent.y),
          width: Math.abs(dragCurrent.x - dragStart.x),
          height: Math.abs(dragCurrent.y - dragStart.y),
        }
      : roi;

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      className={`absolute inset-0 z-20 ${
        selecting ? 'cursor-crosshair bg-black/25' : 'pointer-events-none'
      }`}
    >
      {selecting && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-full bg-amber-500 text-slate-950 text-xs font-bold shadow-lg pointer-events-none">
          按住滑鼠拖曳框出「禮物清單」所在區域
        </div>
      )}

      {videoBox && activeRect && (
        <div
          style={{
            left: videoBox.left + activeRect.x * videoBox.width,
            top: videoBox.top + activeRect.y * videoBox.height,
            width: activeRect.width * videoBox.width,
            height: activeRect.height * videoBox.height,
          }}
          className="absolute border-2 border-dashed border-amber-400 bg-amber-400/15 shadow-[0_0_0_1px_rgba(0,0,0,0.6)] pointer-events-none"
        >
          <span className="absolute -top-5 left-0 px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[10px] font-bold whitespace-nowrap">
            偵測區域
          </span>
        </div>
      )}
    </div>
  );
};
