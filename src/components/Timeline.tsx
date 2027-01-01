import React, { useRef, useState } from 'react';
import { ClipSegment } from '@shared/types';
import { clamp, formatTime } from '../utils/time';

interface TimelineProps {
  duration: number;
  currentTime: number;
  pointA: number;
  pointB: number;
  segments: ClipSegment[];
  activePreviewSegmentId: string | null;
  onSeek: (time: number) => void;
  onChangeA: (time: number) => void;
  onChangeB: (time: number) => void;
}

type DragTarget = 'playhead' | 'A' | 'B' | null;

export const Timeline: React.FC<TimelineProps> = ({
  duration,
  currentTime,
  pointA,
  pointB,
  segments,
  activePreviewSegmentId,
  onSeek,
  onChangeA,
  onChangeB,
}) => {
  const trackRef = useRef<HTMLDivElement>(null);
  const [dragging, setDragging] = useState<DragTarget>(null);
  const safeDuration = Math.max(0.1, duration);

  const timeFromClientX = (clientX: number): number => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return 0;
    const ratio = clamp((clientX - rect.left) / rect.width, 0, 1);
    return ratio * safeDuration;
  };

  const handlePointerDown = (target: DragTarget, e: React.PointerEvent) => {
    if (duration <= 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setDragging(target);

    const t = timeFromClientX(e.clientX);
    if (target === 'playhead') {
      onSeek(t);
    } else if (target === 'A') {
      const clamped = clamp(t, 0, Math.max(0, pointB - 0.1));
      onChangeA(clamped);
      onSeek(clamped);
    } else if (target === 'B') {
      const clamped = clamp(t, Math.min(safeDuration, pointA + 0.1), safeDuration);
      onChangeB(clamped);
      onSeek(clamped);
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragging || duration <= 0) return;
    const t = timeFromClientX(e.clientX);
    if (dragging === 'playhead') {
      onSeek(t);
    } else if (dragging === 'A') {
      const clamped = clamp(t, 0, Math.max(0, pointB - 0.1));
      onChangeA(clamped);
      onSeek(clamped);
    } else if (dragging === 'B') {
      const clamped = clamp(t, Math.min(safeDuration, pointA + 0.1), safeDuration);
      onChangeB(clamped);
      onSeek(clamped);
    }
  };

  const handlePointerUp = () => {
    setDragging(null);
  };

  const pct = (t: number) => `${clamp((t / safeDuration) * 100, 0, 100)}%`;

  return (
    <div className="select-none space-y-2">
      {/* Time readout row */}
      <div className="flex items-center justify-between text-xs font-mono">
        <div className="flex items-center gap-3">
          <span className="text-white font-semibold bg-surface-800 px-2 py-0.5 rounded border border-surface-700">
            目前 {formatTime(currentTime)}
          </span>
          <span className="text-slate-400">/ {formatTime(duration)}</span>
        </div>

        <div className="flex items-center gap-2 text-[11px]">
          <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
            A {formatTime(pointA)}
          </span>
          <span className="text-slate-500">→</span>
          <span className="px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
            B {formatTime(pointB)}
          </span>
          <span className="text-slate-300 font-semibold">
            範圍 {formatTime(Math.max(0, pointB - pointA))}
          </span>
        </div>
      </div>

      {/* Main interactive track */}
      <div
        ref={trackRef}
        onPointerDown={(e) => handlePointerDown('playhead', e)}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        className="relative h-14 rounded-lg bg-surface-950 border border-surface-700 cursor-pointer touch-none"
      >
        {/* Saved segments visualization (top thin strip) */}
        <div className="absolute inset-x-0 top-1.5 h-2.5 px-0.5 pointer-events-none">
          {segments.map((seg) => {
            const isPreviewing = seg.id === activePreviewSegmentId;
            return (
              <div
                key={seg.id}
                style={{
                  left: pct(seg.start),
                  width: `${clamp(((seg.end - seg.start) / safeDuration) * 100, 0.4, 100)}%`,
                }}
                className={`absolute top-0 h-full rounded-sm transition-colors ${
                  seg.keep
                    ? isPreviewing
                      ? 'bg-emerald-400 ring-1 ring-white'
                      : 'bg-emerald-500/75'
                    : 'bg-rose-500/35 border border-rose-400/40'
                }`}
              />
            );
          })}
        </div>

        {/* Active A-B selection bar */}
        <div
          style={{
            left: pct(pointA),
            width: `${clamp(((pointB - pointA) / safeDuration) * 100, 0, 100)}%`,
          }}
          className="absolute bottom-2 top-5 bg-accent-500/25 border-y border-accent-400/70 pointer-events-none"
        />

        {/* Draggable A Handle */}
        <div
          style={{ left: pct(pointA) }}
          onPointerDown={(e) => handlePointerDown('A', e)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title={`拖曳調整 A 點 (${formatTime(pointA)})`}
          className="absolute top-4 bottom-1 -translate-x-1/2 w-4 cursor-ew-resize flex items-center justify-center group z-20"
        >
          <div className="w-2.5 h-full rounded-sm bg-emerald-400 group-hover:bg-emerald-300 shadow flex items-center justify-center">
            <span className="text-[9px] font-bold text-slate-950 leading-none">A</span>
          </div>
        </div>

        {/* Draggable B Handle */}
        <div
          style={{ left: pct(pointB) }}
          onPointerDown={(e) => handlePointerDown('B', e)}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          title={`拖曳調整 B 點 (${formatTime(pointB)})`}
          className="absolute top-4 bottom-1 -translate-x-1/2 w-4 cursor-ew-resize flex items-center justify-center group z-20"
        >
          <div className="w-2.5 h-full rounded-sm bg-amber-400 group-hover:bg-amber-300 shadow flex items-center justify-center">
            <span className="text-[9px] font-bold text-slate-950 leading-none">B</span>
          </div>
        </div>

        {/* Playhead needle */}
        <div
          style={{ left: pct(currentTime) }}
          className="absolute top-0 bottom-0 -translate-x-1/2 w-0.5 bg-white shadow-[0_0_8px_rgba(255,255,255,0.85)] pointer-events-none z-30"
        >
          <div className="w-2.5 h-2.5 -ml-[4px] -mt-0.5 rounded-full bg-white shadow" />
        </div>
      </div>

      {/* Quick fine-nudge row for A & B */}
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <div className="flex items-center gap-1">
          <span className="text-emerald-400 font-medium mr-1">微調 A：</span>
          {[-1, -0.1, 0.1, 1].map((delta) => (
            <button
              key={`a-${delta}`}
              onClick={() => {
                const next = clamp(pointA + delta, 0, Math.max(0, pointB - 0.1));
                onChangeA(next);
                onSeek(next);
              }}
              className="px-1.5 py-0.5 rounded bg-surface-800 hover:bg-surface-700 text-slate-300 transition-colors"
            >
              {delta > 0 ? `+${delta}s` : `${delta}s`}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <span className="text-amber-400 font-medium mr-1">微調 B：</span>
          {[-1, -0.1, 0.1, 1].map((delta) => (
            <button
              key={`b-${delta}`}
              onClick={() => {
                const next = clamp(pointB + delta, Math.min(safeDuration, pointA + 0.1), safeDuration);
                onChangeB(next);
                onSeek(next);
              }}
              className="px-1.5 py-0.5 rounded bg-surface-800 hover:bg-surface-700 text-slate-300 transition-colors"
            >
              {delta > 0 ? `+${delta}s` : `${delta}s`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
