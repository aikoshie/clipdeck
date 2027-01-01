import React from 'react';
import {
  ScanSearch,
  Crosshair,
  Play,
  XCircle,
  Trash2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  AutoDetectMode,
  AutoDetectProgress,
  AutoDetectResult,
  NormalizedRect,
} from '@shared/types';
import { formatTime } from '../utils/time';

interface AutoDetectPanelProps {
  disabled: boolean;
  selectingRoi: boolean;
  roi: NormalizedRect | null;
  referenceTimeSec: number | null;
  mode: AutoDetectMode;
  minDurationSec: number;
  paddingSec: number;
  sensitivity: number;
  scanning: boolean;
  progress: AutoDetectProgress | null;
  lastResult: AutoDetectResult | null;
  onToggleSelectRoi: () => void;
  onClearRoi: () => void;
  onChangeMode: (mode: AutoDetectMode) => void;
  onChangeMinDuration: (sec: number) => void;
  onChangePadding: (sec: number) => void;
  onChangeSensitivity: (val: number) => void;
  onStartScan: () => void;
  onCancelScan: () => void;
  onGoToSegments: () => void;
}

export const AutoDetectPanel: React.FC<AutoDetectPanelProps> = ({
  disabled,
  selectingRoi,
  roi,
  referenceTimeSec,
  mode,
  minDurationSec,
  paddingSec,
  sensitivity,
  scanning,
  progress,
  lastResult,
  onToggleSelectRoi,
  onClearRoi,
  onChangeMode,
  onChangeMinDuration,
  onChangePadding,
  onChangeSensitivity,
  onStartScan,
  onCancelScan,
  onGoToSegments,
}) => {
  return (
    <section className="flex-1 min-h-0 overflow-y-auto p-3 space-y-3">
      {/* Step 1: Select ROI on video */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-200 font-semibold">1. 框選固定顯示的參考區域</span>
          {roi && (
            <button
              disabled={scanning}
              onClick={onClearRoi}
              className="text-slate-500 hover:text-rose-400 flex items-center gap-0.5 disabled:opacity-40"
            >
              <Trash2 className="w-3 h-3" />
              <span>清除</span>
            </button>
          )}
        </div>

        <p className="text-[11px] text-slate-400 leading-relaxed">
          先暫停在「一般待機狀態」（禮物清單有顯示的畫面），再點下方按鈕，於左側影片上拖曳框出「互動區」或「舞蹈區」清單。
        </p>

        <button
          disabled={disabled || scanning}
          onClick={onToggleSelectRoi}
          className={`w-full py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-center gap-1.5 border transition-colors disabled:opacity-40 ${
            selectingRoi
              ? 'bg-amber-500/25 text-amber-200 border-amber-400 animate-pulse'
              : roi
                ? 'bg-surface-800 hover:bg-surface-700 text-slate-200 border-surface-600'
                : 'bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border-amber-500/50'
          }`}
        >
          <Crosshair className="w-4 h-4" />
          <span>
            {selectingRoi
              ? '請直接在左側影片畫面上拖曳框選...'
              : roi
                ? '重新框選偵測區域'
                : '在畫面上拖曳框選區域'}
          </span>
        </button>

        {roi && referenceTimeSec !== null && (
          <div className="px-2.5 py-1.5 rounded-md bg-emerald-500/10 border border-emerald-500/30 text-[11px] text-emerald-300 flex items-center justify-between">
            <span>✓ 已鎖定參考區域</span>
            <span className="font-mono text-[10px] text-emerald-200/80">
              參考點 {formatTime(referenceTimeSec)}
            </span>
          </div>
        )}
      </div>

      {/* Step 2: Condition Mode */}
      <div className="space-y-1.5">
        <span className="text-[11px] text-slate-200 font-semibold block">2. 篩選條件</span>
        <div className="grid grid-cols-2 gap-1 bg-surface-950 p-0.5 rounded-lg border border-surface-700">
          <button
            disabled={scanning}
            onClick={() => onChangeMode('disappeared')}
            className={`py-1.5 rounded text-[11px] font-semibold transition-colors ${
              mode === 'disappeared'
                ? 'bg-accent-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            區塊消失時（跳舞）
          </button>
          <button
            disabled={scanning}
            onClick={() => onChangeMode('appeared')}
            className={`py-1.5 rounded text-[11px] font-semibold transition-colors ${
              mode === 'appeared'
                ? 'bg-accent-600 text-white'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            區塊出現時
          </button>
        </div>
      </div>

      {/* Step 3: Fine-tuning Sliders */}
      <div className="space-y-2.5 bg-surface-950/60 p-2.5 rounded-lg border border-surface-800">
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">最短片段秒數</span>
            <span className="font-mono text-accent-300 font-semibold">{minDurationSec} 秒</span>
          </div>
          <input
            type="range"
            min={2}
            max={30}
            step={1}
            disabled={scanning}
            value={minDurationSec}
            onChange={(e) => onChangeMinDuration(Number(e.target.value))}
            className="w-full accent-accent-500 cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">前後各多留緩衝</span>
            <span className="font-mono text-accent-300 font-semibold">±{paddingSec} 秒</span>
          </div>
          <input
            type="range"
            min={0}
            max={5}
            step={0.5}
            disabled={scanning}
            value={paddingSec}
            onChange={(e) => onChangePadding(Number(e.target.value))}
            className="w-full accent-accent-500 cursor-pointer"
          />
        </div>

        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-300">判定靈敏度</span>
            <span className="font-mono text-amber-300 font-semibold">
              {Math.round(sensitivity * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.35}
            max={0.85}
            step={0.05}
            disabled={scanning}
            value={sensitivity}
            onChange={(e) => onChangeSensitivity(Number(e.target.value))}
            className="w-full accent-amber-400 cursor-pointer"
          />
          <p className="text-[10px] text-slate-500">
            數值越高越敏感（若漏抓跳舞片段可調高，若誤抓待機畫面可調低）
          </p>
        </div>
      </div>

      {/* Step 4: Scan Action / Progress */}
      {scanning ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-amber-300">
              正在掃描 {formatTime(progress?.scannedSec ?? 0, false)} /{' '}
              {formatTime(progress?.totalSec ?? 0, false)}
            </span>
            <span className="font-mono text-white font-semibold">{progress?.percent ?? 0}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-950 overflow-hidden border border-surface-700">
            <div
              style={{ width: `${progress?.percent ?? 0}%` }}
              className="h-full bg-amber-400 transition-all duration-150"
            />
          </div>
          <button
            onClick={onCancelScan}
            className="w-full py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 border border-rose-500/40 text-xs font-medium flex items-center justify-center gap-1"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>取消掃描</span>
          </button>
        </div>
      ) : (
        <button
          disabled={disabled || !roi}
          onClick={onStartScan}
          className="w-full py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
        >
          <ScanSearch className="w-4 h-4" />
          <span>開始自動掃描並加入片段清單</span>
        </button>
      )}

      {/* Result Banner */}
      {lastResult && !scanning && (
        <div
          className={`p-2.5 rounded-lg border text-[11px] space-y-1.5 ${
            lastResult.success
              ? lastResult.segments.length > 0
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {lastResult.success ? (
            lastResult.segments.length > 0 ? (
              <>
                <div className="flex items-center gap-1.5 font-semibold">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span>已找到 {lastResult.segments.length} 個符合片段並自動加入清單！</span>
                </div>
                <button
                  onClick={onGoToSegments}
                  className="w-full py-1 rounded bg-emerald-500/25 hover:bg-emerald-500/35 text-emerald-200 font-semibold flex items-center justify-center gap-1"
                >
                  <Play className="w-3 h-3" />
                  <span>前往「多段剪輯」預覽與微調</span>
                </button>
              </>
            ) : (
              <div className="flex items-start gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>沒有偵測到符合條件的片段，建議調高「判定靈敏度」或縮短「最短秒數」後重試。</span>
              </div>
            )
          ) : lastResult.cancelled ? (
            <span>已取消掃描</span>
          ) : (
            <span className="break-all">{lastResult.error || '掃描失敗'}</span>
          )}
        </div>
      )}
    </section>
  );
};
