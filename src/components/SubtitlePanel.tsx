import React, { useEffect, useState } from 'react';
import { Captions, Plus, FileUp, Trash2, Play, Clock } from 'lucide-react';
import {
  SubtitleCue,
  SubtitleFontPreset,
  SubtitlePosition,
  SubtitleStyle,
} from '@shared/types';
import { formatTime, parseTimeInput } from '../utils/time';

interface TimeEditBoxProps {
  value: number;
  label: string;
  onCommit: (seconds: number) => void;
  onSnapCurrent: () => void;
}

const TimeEditBox: React.FC<TimeEditBoxProps> = ({
  value,
  label,
  onCommit,
  onSnapCurrent,
}) => {
  const [draft, setDraft] = useState(formatTime(value));

  useEffect(() => {
    setDraft(formatTime(value));
  }, [value]);

  const commit = () => {
    const parsed = parseTimeInput(draft);
    if (parsed !== null) {
      onCommit(parsed);
    } else {
      setDraft(formatTime(value));
    }
  };

  return (
    <div className="flex items-center gap-1 bg-surface-950 rounded px-1.5 py-0.5 border border-surface-700/80">
      <span className="text-[10px] text-slate-500">{label}</span>
      <button
        type="button"
        onClick={() => onCommit(Math.max(0, value - 0.2))}
        title="提早 0.2 秒"
        className="text-[10px] text-slate-400 hover:text-white px-0.5"
      >
        -
      </button>
      <input
        type="text"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit();
            (e.currentTarget as HTMLInputElement).blur();
          }
        }}
        title="可直接手動輸入時間（例如 01:12.5 或 72.5）"
        className="w-[54px] bg-transparent text-[11px] font-mono text-slate-100 text-center focus:outline-none focus:text-accent-300"
      />
      <button
        type="button"
        onClick={() => onCommit(value + 0.2)}
        title="延後 0.2 秒"
        className="text-[10px] text-slate-400 hover:text-white px-0.5"
      >
        +
      </button>
      <button
        type="button"
        onClick={onSnapCurrent}
        title="套用目前播放時間"
        className="text-[10px] text-accent-400 hover:text-accent-300 pl-0.5 border-l border-surface-700"
      >
        目前
      </button>
    </div>
  );
};

interface SubtitlePanelProps {
  cues: SubtitleCue[];
  style: SubtitleStyle;
  currentTime: number;
  disabled: boolean;
  onChangeStyle: (next: SubtitleStyle) => void;
  onAddCueFromAB: () => void;
  onAddCueAtCurrent: () => void;
  onImportSrt: () => void;
  onUpdateCue: (id: string, patch: Partial<SubtitleCue>) => void;
  onRemoveCue: (id: string) => void;
  onClearCues: () => void;
  onSeekTo: (time: number) => void;
}

const FONT_PRESETS: Array<{ value: SubtitleFontPreset; label: string; sampleClass: string }> = [
  { value: 'hei', label: '黑體', sampleClass: 'font-sans' },
  { value: 'serif', label: '明體', sampleClass: 'font-serif' },
  { value: 'kai', label: '楷體', sampleClass: 'font-serif' },
  { value: 'round', label: '圓體', sampleClass: 'font-sans' },
];

const SIZE_PRESETS: Array<{ px: number; label: string }> = [
  { px: 32, label: '小' },
  { px: 48, label: '中' },
  { px: 64, label: '大' },
  { px: 80, label: '特大' },
];

const POSITIONS: Array<{ value: SubtitlePosition; label: string }> = [
  { value: 'bottom', label: '下方' },
  { value: 'center', label: '置中' },
  { value: 'top', label: '上方' },
];

export const SubtitlePanel: React.FC<SubtitlePanelProps> = ({
  cues,
  style,
  currentTime,
  disabled,
  onChangeStyle,
  onAddCueFromAB,
  onAddCueAtCurrent,
  onImportSrt,
  onUpdateCue,
  onRemoveCue,
  onClearCues,
  onSeekTo,
}) => {
  const clampPx = (v: number) => Math.max(20, Math.min(96, Math.round(v)));

  return (
    <section className="flex-1 min-h-0 flex flex-col">
      {/* Style & Quick Add Controls (zero dropdowns) */}
      <div className="p-3 pb-2 space-y-2 border-b border-surface-800/80">
        {/* Font Family Direct Pills + Bold Toggle */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300 font-medium">字形選擇</span>
            <button
              onClick={() => onChangeStyle({ ...style, bold: !style.bold })}
              className={`px-2 py-0.5 rounded text-[10px] font-bold border transition-colors ${
                style.bold
                  ? 'bg-accent-600/25 text-accent-300 border-accent-500/50'
                  : 'bg-surface-800 text-slate-400 border-surface-700 hover:text-slate-200'
              }`}
            >
              {style.bold ? '✓ 粗體' : '細體'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1">
            {FONT_PRESETS.map((f) => {
              const active = !style.customFontName?.trim() && style.fontPreset === f.value;
              return (
                <button
                  key={f.value}
                  onClick={() =>
                    onChangeStyle({ ...style, fontPreset: f.value, customFontName: '' })
                  }
                  className={`py-1 rounded-md text-[11px] font-medium border transition-colors ${f.sampleClass} ${
                    active
                      ? 'bg-accent-600 text-white border-accent-400'
                      : 'bg-surface-800 text-slate-300 border-surface-700 hover:bg-surface-700'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <input
            type="text"
            value={style.customFontName ?? ''}
            onChange={(e) => onChangeStyle({ ...style, customFontName: e.target.value })}
            placeholder="或輸入電腦已安裝字體名稱（如 思源黑體、Noto Sans TC）"
            className="w-full px-2 py-1 text-[11px] rounded bg-surface-950 border border-surface-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-accent-500"
          />
        </div>

        {/* Font Size Slider + Direct Presets */}
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300 font-medium">字體大小</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() =>
                  onChangeStyle({ ...style, fontSizePx: clampPx(style.fontSizePx - 4) })
                }
                className="px-1.5 py-0.5 rounded bg-surface-800 hover:bg-surface-700 text-[10px] text-slate-300"
              >
                -4
              </button>
              <span className="font-mono text-accent-300 font-semibold w-10 text-center">
                {style.fontSizePx}px
              </span>
              <button
                onClick={() =>
                  onChangeStyle({ ...style, fontSizePx: clampPx(style.fontSizePx + 4) })
                }
                className="px-1.5 py-0.5 rounded bg-surface-800 hover:bg-surface-700 text-[10px] text-slate-300"
              >
                +4
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <input
              type="range"
              min={20}
              max={96}
              step={2}
              value={style.fontSizePx}
              onChange={(e) =>
                onChangeStyle({ ...style, fontSizePx: clampPx(Number(e.target.value)) })
              }
              className="flex-1 accent-accent-500 cursor-pointer"
            />
            <div className="flex items-center gap-0.5">
              {SIZE_PRESETS.map((s) => (
                <button
                  key={s.px}
                  onClick={() => onChangeStyle({ ...style, fontSizePx: s.px })}
                  className={`px-1.5 py-0.5 rounded text-[10px] font-medium transition-colors ${
                    style.fontSizePx === s.px
                      ? 'bg-accent-600 text-white'
                      : 'bg-surface-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Position Pills */}
        <div className="flex items-center gap-1.5 bg-surface-950 p-0.5 rounded-lg border border-surface-700">
          <span className="text-[10px] text-slate-400 pl-2">字幕位置</span>
          <div className="flex-1 grid grid-cols-3 gap-0.5">
            {POSITIONS.map((p) => (
              <button
                key={p.value}
                onClick={() => onChangeStyle({ ...style, position: p.value })}
                className={`py-0.5 rounded text-[11px] font-medium transition-colors ${
                  style.position === p.value
                    ? 'bg-accent-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        {/* Direct Add / Import Buttons */}
        <div className="grid grid-cols-3 gap-1">
          <button
            disabled={disabled}
            onClick={onAddCueFromAB}
            title="建立一條與目前 A→B 範圍相同的字幕"
            className="py-1.5 px-1.5 rounded-lg bg-accent-600/20 hover:bg-accent-600/35 text-accent-300 border border-accent-500/40 text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40"
          >
            <Plus className="w-3 h-3" />
            <span>依 A→B 加</span>
          </button>
          <button
            disabled={disabled}
            onClick={onAddCueAtCurrent}
            title="從目前播放時間建立 3 秒字幕"
            className="py-1.5 px-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-200 border border-surface-700 text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40"
          >
            <Clock className="w-3 h-3" />
            <span>目前 +3s</span>
          </button>
          <button
            disabled={disabled}
            onClick={onImportSrt}
            title="匯入現有的 .srt 字幕檔"
            className="py-1.5 px-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-200 border border-surface-700 text-[11px] font-medium flex items-center justify-center gap-1 disabled:opacity-40"
          >
            <FileUp className="w-3 h-3" />
            <span>匯入 .srt</span>
          </button>
        </div>

        {cues.length > 0 && (
          <div className="flex items-center justify-between text-[11px] text-slate-400">
            <span>共 {cues.length} 句時間軸字幕（僅匯出落在保留片段內的句子）</span>
            <button
              onClick={onClearCues}
              className="text-slate-500 hover:text-rose-400 transition-colors shrink-0 ml-2"
            >
              清空
            </button>
          </div>
        )}
      </div>

      {/* Cue List */}
      <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1.5">
        {cues.length === 0 ? (
          <div className="text-center py-5 px-3 text-[11px] text-slate-500 bg-surface-950/50 rounded-lg border border-dashed border-surface-700 leading-relaxed space-y-1">
            <Captions className="w-6 h-6 mx-auto opacity-40" />
            <p>
              點上方「依 A→B 加」、「目前 +3s」或「匯入 .srt」
              <br />
              即可依時間點加上多句字幕
            </p>
            <p className="text-slate-400">
              （上方字形與字體大小設定也會同步套用到「多段剪輯」的片段字幕）
            </p>
          </div>
        ) : (
          cues.map((cue, idx) => {
            const isActive = currentTime >= cue.start && currentTime <= cue.end;
            return (
              <div
                key={cue.id}
                className={`p-2 rounded-lg border space-y-1.5 transition-colors ${
                  isActive
                    ? 'bg-accent-500/15 border-accent-400/70'
                    : 'bg-surface-850 border-surface-700'
                }`}
              >
                <div className="flex items-center justify-between gap-1 text-[11px]">
                  <button
                    onClick={() => onSeekTo(cue.start)}
                    title="跳轉到此句開頭預覽"
                    className="flex items-center gap-1 font-semibold text-slate-200 hover:text-accent-300"
                  >
                    <Play className="w-3 h-3 text-accent-400" />
                    <span>字幕 #{idx + 1}</span>
                  </button>

                  <button
                    onClick={() => onRemoveCue(cue.id)}
                    title="刪除此句字幕"
                    className="p-0.5 rounded text-slate-400 hover:text-rose-300"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Direct manual start/end time correction */}
                <div className="flex flex-wrap items-center gap-1">
                  <TimeEditBox
                    label="起"
                    value={cue.start}
                    onCommit={(sec) =>
                      onUpdateCue(cue.id, {
                        start: Math.min(sec, Math.max(0, cue.end - 0.1)),
                      })
                    }
                    onSnapCurrent={() =>
                      onUpdateCue(cue.id, {
                        start: Math.min(currentTime, Math.max(0, cue.end - 0.1)),
                      })
                    }
                  />
                  <TimeEditBox
                    label="迄"
                    value={cue.end}
                    onCommit={(sec) =>
                      onUpdateCue(cue.id, {
                        end: Math.max(sec, cue.start + 0.1),
                      })
                    }
                    onSnapCurrent={() =>
                      onUpdateCue(cue.id, {
                        end: Math.max(currentTime, cue.start + 0.1),
                      })
                    }
                  />
                </div>

                <textarea
                  rows={2}
                  value={cue.text}
                  onChange={(e) => onUpdateCue(cue.id, { text: e.target.value })}
                  placeholder="輸入字幕內容（支援換行）..."
                  className="w-full px-2 py-1 text-xs rounded bg-surface-950 border border-surface-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-accent-500 resize-none"
                />
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
