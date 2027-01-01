import React from 'react';
import { Download, FolderOutput, ShieldCheck, XCircle, ExternalLink } from 'lucide-react';
import {
  ExportMultiMode,
  ExportOutputFormat,
  ExportProgress,
  ExportQualityMode,
  ExportResult,
} from '@shared/types';

interface ExportPanelProps {
  disabled: boolean;
  exporting: boolean;
  outputDir: string;
  baseName: string;
  qualityMode: ExportQualityMode;
  outputFormat: ExportOutputFormat;
  multiMode: ExportMultiMode;
  keptCount: number;
  hasAnySubtitles: boolean;
  burnSubtitles: boolean;
  exportSrt: boolean;
  progress: ExportProgress | null;
  lastResult: ExportResult | null;
  onChangeBaseName: (name: string) => void;
  onPickOutputDir: () => void;
  onChangeQualityMode: (mode: ExportQualityMode) => void;
  onChangeOutputFormat: (fmt: ExportOutputFormat) => void;
  onChangeMultiMode: (mode: ExportMultiMode) => void;
  onToggleBurnSubtitles: () => void;
  onToggleExportSrt: () => void;
  onExport: () => void;
  onCancelExport: () => void;
  onRevealFile: (filePath: string) => void;
}

export const ExportPanel: React.FC<ExportPanelProps> = ({
  disabled,
  exporting,
  outputDir,
  baseName,
  qualityMode,
  outputFormat,
  multiMode,
  keptCount,
  hasAnySubtitles,
  burnSubtitles,
  exportSrt,
  progress,
  lastResult,
  onChangeBaseName,
  onPickOutputDir,
  onChangeQualityMode,
  onChangeOutputFormat,
  onChangeMultiMode,
  onToggleBurnSubtitles,
  onToggleExportSrt,
  onExport,
  onCancelExport,
  onRevealFile,
}) => {
  return (
    <section className="p-3 space-y-2.5 bg-surface-900">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
          <Download className="w-3.5 h-3.5 text-accent-400" />
          <span>另存新檔匯出</span>
        </h3>
        <span className="text-[10px] text-emerald-400 flex items-center gap-1 bg-emerald-500/10 px-1.5 py-0.5 rounded border border-emerald-500/25">
          <ShieldCheck className="w-3 h-3" />
          絕不覆蓋原檔
        </span>
      </div>

      {/* Quality Mode Direct Toggle */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          disabled={disabled || exporting}
          onClick={() => onChangeQualityMode('accurate')}
          className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-center transition-colors ${
            qualityMode === 'accurate'
              ? 'bg-accent-600/25 text-accent-300 border-accent-500/60'
              : 'bg-surface-800 text-slate-400 border-surface-700 hover:text-slate-200'
          }`}
        >
          精準模式（預設）
        </button>
        <button
          disabled={disabled || exporting}
          onClick={() => onChangeQualityMode('lossless')}
          className={`px-2 py-1.5 rounded-lg text-[11px] font-medium border text-center transition-colors ${
            qualityMode === 'lossless'
              ? 'bg-accent-600/25 text-accent-300 border-accent-500/60'
              : 'bg-surface-800 text-slate-400 border-surface-700 hover:text-slate-200'
          }`}
        >
          極速無損
        </button>
      </div>

      {/* Output Format + Multi-segment Mode Direct Toggles */}
      <div className="grid grid-cols-2 gap-1.5">
        <div className="grid grid-cols-2 gap-1 bg-surface-950 p-0.5 rounded-lg border border-surface-700">
          <button
            disabled={disabled || exporting}
            onClick={() => onChangeOutputFormat('mp4')}
            className={`py-1 rounded text-[11px] font-semibold transition-colors ${
              outputFormat === 'mp4' ? 'bg-surface-700 text-white' : 'text-slate-400'
            }`}
          >
            MP4
          </button>
          <button
            disabled={disabled || exporting}
            onClick={() => onChangeOutputFormat('mkv')}
            className={`py-1 rounded text-[11px] font-semibold transition-colors ${
              outputFormat === 'mkv' ? 'bg-surface-700 text-white' : 'text-slate-400'
            }`}
          >
            MKV
          </button>
        </div>

        <div className="grid grid-cols-2 gap-1 bg-surface-950 p-0.5 rounded-lg border border-surface-700">
          <button
            disabled={disabled || exporting}
            onClick={() => onChangeMultiMode('merge')}
            className={`py-1 rounded text-[11px] font-semibold transition-colors ${
              multiMode === 'merge' ? 'bg-surface-700 text-white' : 'text-slate-400'
            }`}
          >
            合併新檔
          </button>
          <button
            disabled={disabled || exporting}
            onClick={() => onChangeMultiMode('separate')}
            className={`py-1 rounded text-[11px] font-semibold transition-colors ${
              multiMode === 'separate' ? 'bg-surface-700 text-white' : 'text-slate-400'
            }`}
          >
            各段分存
          </button>
        </div>
      </div>

      {/* Subtitle Export Direct Toggles */}
      {hasAnySubtitles && (
        <div className="space-y-1">
          <div className="grid grid-cols-2 gap-1.5">
            <button
              disabled={disabled || exporting}
              onClick={onToggleBurnSubtitles}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                burnSubtitles
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                  : 'bg-surface-800 text-slate-400 border-surface-700 hover:text-slate-200'
              }`}
            >
              {burnSubtitles ? '✓ 燒錄硬字幕' : '不燒錄硬字幕'}
            </button>
            <button
              disabled={disabled || exporting}
              onClick={onToggleExportSrt}
              className={`px-2 py-1 rounded-lg text-[11px] font-medium border transition-colors ${
                exportSrt
                  ? 'bg-accent-600/25 text-accent-300 border-accent-500/50'
                  : 'bg-surface-800 text-slate-400 border-surface-700 hover:text-slate-200'
              }`}
            >
              {exportSrt ? '✓ 另存 .srt 檔' : '順便另存 .srt'}
            </button>
          </div>
          {burnSubtitles && qualityMode === 'lossless' && (
            <p className="text-[10px] text-amber-300/90">
              * 含硬字幕燒錄時，該段將自動以精準模式重編碼以確保字幕顯示
            </p>
          )}
        </div>
      )}

      {/* Output filename & folder */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-1">
          <input
            type="text"
            disabled={disabled || exporting}
            value={baseName}
            onChange={(e) => onChangeBaseName(e.target.value)}
            placeholder="新檔名（自動避免重名）"
            className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md bg-surface-950 border border-surface-700 text-slate-100 focus:outline-none focus:border-accent-500 disabled:opacity-50"
          />
          <span className="text-xs font-mono text-slate-400">.{outputFormat}</span>
        </div>

        <button
          disabled={disabled || exporting}
          onClick={onPickOutputDir}
          title={outputDir || '選擇存檔資料夾'}
          className="w-full flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-surface-950 hover:bg-surface-800 border border-surface-700 text-[11px] text-slate-400 transition-colors disabled:opacity-50"
        >
          <FolderOutput className="w-3.5 h-3.5 shrink-0 text-slate-400" />
          <span className="truncate">{outputDir || '預設存於原影片資料夾'}</span>
        </button>
      </div>

      {/* Progress or Export Action */}
      {exporting ? (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-accent-300 truncate">{progress?.stage || '正在匯出...'}</span>
            <span className="font-mono text-white font-semibold">{progress?.percent ?? 0}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-950 overflow-hidden border border-surface-700">
            <div
              style={{ width: `${progress?.percent ?? 0}%` }}
              className="h-full bg-accent-500 transition-all duration-150"
            />
          </div>
          <button
            onClick={onCancelExport}
            className="w-full py-1.5 rounded-lg bg-rose-600/20 hover:bg-rose-600/35 text-rose-300 border border-rose-500/40 text-xs font-medium flex items-center justify-center gap-1"
          >
            <XCircle className="w-3.5 h-3.5" />
            <span>取消匯出</span>
          </button>
        </div>
      ) : (
        <button
          disabled={disabled}
          onClick={onExport}
          className="w-full py-2 rounded-lg bg-accent-600 hover:bg-accent-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors disabled:opacity-40"
        >
          <Download className="w-4 h-4" />
          <span>
            {keptCount > 1
              ? multiMode === 'merge'
                ? `合併 ${keptCount} 段並另存新檔`
                : `分別另存 ${keptCount} 個新檔`
              : '另存新檔匯出'}
          </span>
        </button>
      )}

      {/* Result Banner */}
      {lastResult && !exporting && (
        <div
          className={`p-2 rounded-lg text-[11px] border ${
            lastResult.success
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : lastResult.cancelled
                ? 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          {lastResult.success ? (
            <div className="flex items-center justify-between gap-2">
              <span className="truncate">
                已另存 {lastResult.outputPaths.length} 個新檔
              </span>
              {lastResult.outputPaths[0] && (
                <button
                  onClick={() => onRevealFile(lastResult.outputPaths[0])}
                  className="shrink-0 flex items-center gap-1 px-2 py-0.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-200 font-medium"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>開啟位置</span>
                </button>
              )}
            </div>
          ) : lastResult.cancelled ? (
            <span>已取消匯出</span>
          ) : (
            <span className="break-all">{lastResult.error || '匯出失敗'}</span>
          )}
        </div>
      )}
    </section>
  );
};
