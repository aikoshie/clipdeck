import React from 'react';
import { Play, Square, Trash2, Check, X, ListVideo, Crosshair } from 'lucide-react';
import { ClipSegment } from '@shared/types';
import { formatTime } from '../utils/time';

interface SegmentListProps {
  segments: ClipSegment[];
  activePreviewSegmentId: string | null;
  isSequencePreviewing: boolean;
  onToggleKeep: (id: string) => void;
  onRemoveSegment: (id: string) => void;
  onPlaySegment: (seg: ClipSegment) => void;
  onLoadSegmentToAB: (seg: ClipSegment) => void;
  onUpdateSubtitle: (id: string, subtitleText: string) => void;
  onToggleSequencePreview: () => void;
  onClearAll: () => void;
}

export const SegmentList: React.FC<SegmentListProps> = ({
  segments,
  activePreviewSegmentId,
  isSequencePreviewing,
  onToggleKeep,
  onRemoveSegment,
  onPlaySegment,
  onLoadSegmentToAB,
  onUpdateSubtitle,
  onToggleSequencePreview,
  onClearAll,
}) => {
  const keptSegments = segments.filter((s) => s.keep);
  const keptDuration = keptSegments.reduce((acc, s) => acc + Math.max(0, s.end - s.start), 0);

  return (
    <section className="flex-1 min-h-0 flex flex-col">
      <div className="p-3 pb-2 space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <ListVideo className="w-3.5 h-3.5 text-emerald-400" />
            <span>保留 / 刪除片段</span>
          </h3>
          <div className="flex items-center gap-2 text-[11px]">
            <span className="text-emerald-400 font-medium">
              保留 {keptSegments.length} 段 · {formatTime(keptDuration)}
            </span>
            {segments.length > 0 && (
              <button
                onClick={onClearAll}
                className="text-slate-500 hover:text-rose-400 transition-colors"
                title="清空全部片段"
              >
                清空
              </button>
            )}
          </div>
        </div>

        <button
          disabled={keptSegments.length === 0}
          onClick={onToggleSequencePreview}
          className={`w-full py-1.5 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40 ${
            isSequencePreviewing
              ? 'bg-emerald-600 text-white'
              : 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-300 border border-emerald-500/40'
          }`}
        >
          {isSequencePreviewing ? (
            <>
              <Square className="w-3.5 h-3.5" />
              <span>停止依序預覽</span>
            </>
          ) : (
            <>
              <Play className="w-3.5 h-3.5" />
              <span>依序預覽全部保留片段 ({keptSegments.length})</span>
            </>
          )}
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-3 space-y-1.5">
        {segments.length === 0 ? (
          <div className="text-center py-6 px-3 text-[11px] text-slate-500 bg-surface-950/50 rounded-lg border border-dashed border-surface-700 leading-relaxed">
            拖曳時間軸 A / B 範圍後
            <br />
            按「加入片段」可累積多段並直接輸入片段字幕
            <br />
            <span className="text-slate-400">（若未加入清單，匯出時將直接剪輯目前 A→B）</span>
          </div>
        ) : (
          segments.map((seg, idx) => {
            const isPlayingThis = seg.id === activePreviewSegmentId;
            return (
              <div
                key={seg.id}
                className={`p-2 rounded-lg border space-y-1.5 transition-colors ${
                  isPlayingThis
                    ? 'bg-emerald-500/15 border-emerald-400'
                    : seg.keep
                      ? 'bg-surface-850 border-surface-700'
                      : 'bg-surface-950/60 border-surface-800 opacity-65'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="text-[11px] font-bold text-slate-400">#{idx + 1}</span>
                    <span className="text-xs font-mono text-slate-100">
                      {formatTime(seg.start)} → {formatTime(seg.end)}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      ({formatTime(seg.end - seg.start)})
                    </span>
                  </div>

                  {/* Keep / Drop direct toggle */}
                  <button
                    onClick={() => onToggleKeep(seg.id)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold flex items-center gap-0.5 transition-colors ${
                      seg.keep
                        ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                        : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                    }`}
                  >
                    {seg.keep ? <Check className="w-3 h-3" /> : <X className="w-3 h-3" />}
                    <span>{seg.keep ? '保留' : '刪除'}</span>
                  </button>
                </div>

                {/* Direct per-segment subtitle input */}
                <input
                  type="text"
                  value={seg.subtitleText ?? ''}
                  onChange={(e) => onUpdateSubtitle(seg.id, e.target.value)}
                  placeholder="此片段專屬字幕（選填，整段顯示）..."
                  className="w-full px-2 py-1 text-[11px] rounded bg-surface-950 border border-surface-700/90 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-accent-500"
                />

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => onPlaySegment(seg)}
                    className="flex-1 py-1 rounded bg-surface-800 hover:bg-surface-700 text-[11px] text-slate-200 flex items-center justify-center gap-1"
                  >
                    <Play className="w-3 h-3" />
                    <span>播放此段</span>
                  </button>
                  <button
                    onClick={() => onLoadSegmentToAB(seg)}
                    title="載回時間軸 A/B 微調"
                    className="px-2 py-1 rounded bg-surface-800 hover:bg-surface-700 text-[11px] text-slate-300 flex items-center gap-1"
                  >
                    <Crosshair className="w-3 h-3" />
                    <span>微調</span>
                  </button>
                  <button
                    onClick={() => onRemoveSegment(seg.id)}
                    title="從清單移除"
                    className="p-1 rounded bg-surface-800 hover:bg-rose-500/25 text-slate-400 hover:text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
