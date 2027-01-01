import React from 'react';
import { Volume2, RotateCcw, Sliders } from 'lucide-react';
import { AudioTrackInfo } from '@shared/types';

interface AudioSyncPanelProps {
  audioTracks: AudioTrackInfo[];
  selectedTrackIndex: number;
  audioOffsetMs: number;
  disabled: boolean;
  onSelectTrack: (audioIndex: number) => void;
  onChangeOffset: (ms: number) => void;
}

export const AudioSyncPanel: React.FC<AudioSyncPanelProps> = ({
  audioTracks,
  selectedTrackIndex,
  audioOffsetMs,
  disabled,
  onSelectTrack,
  onChangeOffset,
}) => {
  const offsetLabel =
    audioOffsetMs === 0
      ? '同步 0 ms'
      : audioOffsetMs < 0
        ? `音訊提前 ${Math.abs(audioOffsetMs)} ms`
        : `音訊延後 +${audioOffsetMs} ms`;

  return (
    <section className="p-3 border-b border-surface-700/80 space-y-3">
      {/* Audio Track Direct Pills (no dropdown) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Volume2 className="w-3.5 h-3.5 text-accent-400" />
            <span>音軌選擇</span>
          </h3>
          <span className="text-[11px] text-slate-500">
            {audioTracks.length > 0 ? `共 ${audioTracks.length} 軌` : '無音軌'}
          </span>
        </div>

        {audioTracks.length === 0 ? (
          <div className="text-[11px] text-slate-500 bg-surface-950/60 rounded px-2.5 py-1.5 border border-surface-800">
            此影片沒有音訊軌道
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {audioTracks.map((track) => {
              const active = track.audioIndex === selectedTrackIndex;
              const desc = [
                track.title || track.language || `軌道 ${track.audioIndex + 1}`,
                track.codec,
                `${track.channels}ch`,
              ]
                .filter(Boolean)
                .join(' · ');
              return (
                <button
                  key={track.streamIndex}
                  disabled={disabled}
                  onClick={() => onSelectTrack(track.audioIndex)}
                  className={`px-2.5 py-1 rounded-md text-[11px] font-medium border transition-colors ${
                    active
                      ? 'bg-accent-600/25 text-accent-300 border-accent-500/60'
                      : 'bg-surface-800 hover:bg-surface-700 text-slate-300 border-surface-700'
                  }`}
                >
                  #{track.audioIndex + 1} {desc}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Audio Sync Offset Controls */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <Sliders className="w-3.5 h-3.5 text-amber-400" />
            <span>音畫同步微調</span>
          </h3>
          <span
            className={`text-[11px] font-mono font-semibold px-1.5 py-0.5 rounded ${
              audioOffsetMs === 0
                ? 'bg-surface-800 text-slate-300'
                : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {offsetLabel}
          </span>
        </div>

        <input
          type="range"
          min={-2000}
          max={2000}
          step={10}
          disabled={disabled || audioTracks.length === 0}
          value={audioOffsetMs}
          onChange={(e) => onChangeOffset(Number(e.target.value))}
          className="w-full accent-amber-400 cursor-pointer disabled:opacity-40"
        />

        <div className="grid grid-cols-5 gap-1">
          <button
            disabled={disabled || audioTracks.length === 0}
            onClick={() => onChangeOffset(Math.max(-5000, audioOffsetMs - 100))}
            className="py-1 rounded bg-surface-800 hover:bg-surface-700 text-[11px] text-slate-300 disabled:opacity-40"
          >
            -100ms
          </button>
          <button
            disabled={disabled || audioTracks.length === 0}
            onClick={() => onChangeOffset(Math.max(-5000, audioOffsetMs - 20))}
            className="py-1 rounded bg-surface-800 hover:bg-surface-700 text-[11px] text-slate-300 disabled:opacity-40"
          >
            -20ms
          </button>
          <button
            disabled={disabled || audioOffsetMs === 0}
            onClick={() => onChangeOffset(0)}
            title="重設為 0ms"
            className="py-1 rounded bg-surface-800 hover:bg-surface-700 text-[11px] text-slate-300 flex items-center justify-center gap-0.5 disabled:opacity-40"
          >
            <RotateCcw className="w-3 h-3" />
            <span>歸零</span>
          </button>
          <button
            disabled={disabled || audioTracks.length === 0}
            onClick={() => onChangeOffset(Math.min(5000, audioOffsetMs + 20))}
            className="py-1 rounded bg-surface-800 hover:bg-surface-700 text-[11px] text-slate-300 disabled:opacity-40"
          >
            +20ms
          </button>
          <button
            disabled={disabled || audioTracks.length === 0}
            onClick={() => onChangeOffset(Math.min(5000, audioOffsetMs + 100))}
            className="py-1 rounded bg-surface-800 hover:bg-surface-700 text-[11px] text-slate-300 disabled:opacity-40"
          >
            +100ms
          </button>
        </div>
      </div>
    </section>
  );
};
