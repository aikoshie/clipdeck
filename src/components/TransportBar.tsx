import React from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Scissors,
  Plus,
  Repeat,
  Volume2,
  VolumeX,
} from 'lucide-react';

interface TransportBarProps {
  disabled: boolean;
  isPlaying: boolean;
  isPlayingAB: boolean;
  playbackRate: number;
  volume: number;
  muted: boolean;
  onTogglePlay: () => void;
  onStepSeconds: (delta: number) => void;
  onSetA: () => void;
  onSetB: () => void;
  onPlayAB: () => void;
  onAddSegment: () => void;
  onChangeRate: (rate: number) => void;
  onChangeVolume: (vol: number) => void;
  onToggleMute: () => void;
}

const RATES = [0.5, 1, 1.5, 2];

export const TransportBar: React.FC<TransportBarProps> = ({
  disabled,
  isPlaying,
  isPlayingAB,
  playbackRate,
  volume,
  muted,
  onTogglePlay,
  onStepSeconds,
  onSetA,
  onSetB,
  onPlayAB,
  onAddSegment,
  onChangeRate,
  onChangeVolume,
  onToggleMute,
}) => {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
      {/* Left: Playback & Frame/Second step */}
      <div className="flex items-center gap-1.5">
        <button
          disabled={disabled}
          onClick={() => onStepSeconds(-5)}
          title="倒退 5 秒"
          className="px-2 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-300 text-xs flex items-center gap-1 disabled:opacity-40"
        >
          <SkipBack className="w-3.5 h-3.5" />
          <span>-5s</span>
        </button>

        <button
          disabled={disabled}
          onClick={() => onStepSeconds(-1 / 30)}
          title="上一畫格"
          className="px-2 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-300 text-xs disabled:opacity-40"
        >
          ◀ 畫格
        </button>

        <button
          disabled={disabled}
          onClick={onTogglePlay}
          title="播放 / 暫停 (Space)"
          className="px-3.5 py-1.5 rounded-lg bg-white hover:bg-slate-200 text-slate-950 font-semibold text-xs flex items-center gap-1.5 disabled:opacity-40 transition-colors"
        >
          {isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          <span>{isPlaying ? '暫停' : '播放'}</span>
        </button>

        <button
          disabled={disabled}
          onClick={() => onStepSeconds(1 / 30)}
          title="下一畫格"
          className="px-2 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-300 text-xs disabled:opacity-40"
        >
          畫格 ▶
        </button>

        <button
          disabled={disabled}
          onClick={() => onStepSeconds(5)}
          title="快進 5 秒"
          className="px-2 py-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-300 text-xs flex items-center gap-1 disabled:opacity-40"
        >
          <span>+5s</span>
          <SkipForward className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Center: Core A/B Cut Controls (always visible, 1-click) */}
      <div className="flex items-center gap-1.5">
        <button
          disabled={disabled}
          onClick={onSetA}
          title="將目前時間設為 A 點 (快速鍵 I)"
          className="px-2.5 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/40 text-xs font-medium flex items-center gap-1 disabled:opacity-40"
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>設為 A 點 (I)</span>
        </button>

        <button
          disabled={disabled}
          onClick={onSetB}
          title="將目前時間設為 B 點 (快速鍵 O)"
          className="px-2.5 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 text-xs font-medium flex items-center gap-1 disabled:opacity-40"
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>設為 B 點 (O)</span>
        </button>

        <button
          disabled={disabled}
          onClick={onPlayAB}
          title="立即播放 A 到 B 範圍確認 (快速鍵 P)"
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 border transition-colors disabled:opacity-40 ${
            isPlayingAB
              ? 'bg-accent-600 text-white border-accent-400'
              : 'bg-accent-600/20 hover:bg-accent-600/35 text-accent-300 border-accent-500/40'
          }`}
        >
          <Repeat className="w-3.5 h-3.5" />
          <span>{isPlayingAB ? '停止 A→B' : '播放 A→B (P)'}</span>
        </button>

        <button
          disabled={disabled}
          onClick={onAddSegment}
          title="將目前 A→B 加入多段剪輯清單 (快速鍵 Enter)"
          className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-40 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>加入片段</span>
        </button>
      </div>

      {/* Right: Direct Speed Pills + Volume (no dropdown) */}
      <div className="flex items-center gap-2">
        <div className="flex items-center bg-surface-950 p-0.5 rounded-lg border border-surface-700">
          {RATES.map((rate) => (
            <button
              key={rate}
              disabled={disabled}
              onClick={() => onChangeRate(rate)}
              className={`px-1.5 py-0.5 rounded text-[11px] font-medium transition-colors ${
                playbackRate === rate
                  ? 'bg-surface-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            disabled={disabled}
            onClick={onToggleMute}
            className="p-1.5 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-300 disabled:opacity-40"
            title={muted ? '取消靜音' : '靜音'}
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-3.5 h-3.5 text-rose-400" />
            ) : (
              <Volume2 className="w-3.5 h-3.5" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.05}
            disabled={disabled}
            value={muted ? 0 : volume}
            onChange={(e) => onChangeVolume(Number(e.target.value))}
            className="w-16 accent-accent-500 cursor-pointer"
          />
        </div>
      </div>
    </div>
  );
};
