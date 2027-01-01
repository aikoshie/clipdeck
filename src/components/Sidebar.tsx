import React, { useMemo, useState } from 'react';
import { FolderOpen, Film, Search, RefreshCw, Folder } from 'lucide-react';
import { VideoFileEntry } from '@shared/types';
import { formatFileSize } from '../utils/time';

interface SidebarProps {
  rootFolder: string | null;
  files: VideoFileEntry[];
  selectedFile: VideoFileEntry | null;
  scanning: boolean;
  onSelectFolder: () => void;
  onRefreshFolder: () => void;
  onSelectFile: (file: VideoFileEntry) => void;
}

type ExtFilter = 'all' | 'mp4' | 'mkv';

export const Sidebar: React.FC<SidebarProps> = ({
  rootFolder,
  files,
  selectedFile,
  scanning,
  onSelectFolder,
  onRefreshFolder,
  onSelectFile,
}) => {
  const [query, setQuery] = useState('');
  const [extFilter, setExtFilter] = useState<ExtFilter>('all');

  const filteredFiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return files.filter((f) => {
      if (extFilter !== 'all' && f.extension !== extFilter) return false;
      if (q) {
        return (
          f.name.toLowerCase().includes(q) ||
          f.relativeFolder.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [files, query, extFilter]);

  const groupedByFolder = useMemo(() => {
    const map = new Map<string, VideoFileEntry[]>();
    for (const file of filteredFiles) {
      const list = map.get(file.relativeFolder) ?? [];
      list.push(file);
      map.set(file.relativeFolder, list);
    }
    return Array.from(map.entries());
  }, [filteredFiles]);

  const mp4Count = useMemo(() => files.filter((f) => f.extension === 'mp4').length, [files]);
  const mkvCount = useMemo(() => files.filter((f) => f.extension === 'mkv').length, [files]);

  return (
    <aside className="w-[276px] shrink-0 bg-surface-900 border-r border-surface-700/80 flex flex-col h-full">
      {/* Top Folder Action */}
      <div className="p-3 border-b border-surface-700/80 space-y-2.5">
        <div className="flex items-center gap-1.5">
          <button
            onClick={onSelectFolder}
            className="flex-1 flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-accent-600 hover:bg-accent-500 text-white text-sm font-medium transition-colors"
          >
            <FolderOpen className="w-4 h-4" />
            <span>開啟影片資料夾</span>
          </button>
          {rootFolder && (
            <button
              onClick={onRefreshFolder}
              disabled={scanning}
              title="重新掃描資料夾與子資料夾"
              className="p-2 rounded-lg bg-surface-800 hover:bg-surface-700 text-slate-300 transition-colors disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${scanning ? 'animate-spin' : ''}`} />
            </button>
          )}
        </div>

        {rootFolder && (
          <div
            className="text-[11px] text-slate-400 truncate px-2 py-1 rounded bg-surface-950/70 border border-surface-800"
            title={rootFolder}
          >
            {rootFolder}
          </div>
        )}

        {/* Direct Extension Filter Pills (no dropdown) */}
        <div className="grid grid-cols-3 gap-1">
          <button
            onClick={() => setExtFilter('all')}
            className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
              extFilter === 'all'
                ? 'bg-accent-600/25 text-accent-400 border border-accent-500/40'
                : 'bg-surface-800 text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            全部 ({files.length})
          </button>
          <button
            onClick={() => setExtFilter('mp4')}
            className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
              extFilter === 'mp4'
                ? 'bg-accent-600/25 text-accent-400 border border-accent-500/40'
                : 'bg-surface-800 text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            MP4 ({mp4Count})
          </button>
          <button
            onClick={() => setExtFilter('mkv')}
            className={`px-2 py-1 rounded text-xs font-medium transition-colors ${
              extFilter === 'mkv'
                ? 'bg-accent-600/25 text-accent-400 border border-accent-500/40'
                : 'bg-surface-800 text-slate-400 hover:text-slate-200 border border-transparent'
            }`}
          >
            MKV ({mkvCount})
          </button>
        </div>

        {/* Search input */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="篩選檔名或子資料夾..."
            className="w-full pl-8 pr-2.5 py-1.5 text-xs rounded-md bg-surface-950 border border-surface-700 text-slate-200 placeholder:text-slate-500 focus:outline-none focus:border-accent-500"
          />
        </div>
      </div>

      {/* Recursive Folder + File List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3">
        {!rootFolder ? (
          <div className="h-full flex flex-col items-center justify-center text-center px-4 text-slate-500">
            <Film className="w-9 h-9 mb-2 opacity-40" />
            <p className="text-xs leading-relaxed">
              點擊上方「開啟影片資料夾」
              <br />
              自動讀取同資料夾與所有子資料夾的 MP4、MKV 影片
            </p>
          </div>
        ) : groupedByFolder.length === 0 ? (
          <div className="text-center py-8 text-xs text-slate-500">
            {scanning ? '正在掃描資料夾...' : '找不到符合條件的 MP4 / MKV 影片'}
          </div>
        ) : (
          groupedByFolder.map(([folder, items]) => (
            <div key={folder} className="space-y-1">
              <div className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-medium text-slate-400">
                <Folder className="w-3.5 h-3.5 text-amber-400/80 shrink-0" />
                <span className="truncate" title={folder === '.' ? '主資料夾' : folder}>
                  {folder === '.' ? '主資料夾' : folder}
                </span>
                <span className="ml-auto text-[10px] text-slate-500">{items.length}</span>
              </div>

              <div className="space-y-0.5">
                {items.map((file) => {
                  const active = selectedFile?.path === file.path;
                  return (
                    <button
                      key={file.id}
                      onClick={() => onSelectFile(file)}
                      className={`w-full text-left px-2.5 py-2 rounded-lg transition-colors flex flex-col gap-0.5 ${
                        active
                          ? 'bg-accent-600/20 border border-accent-500/50 text-white'
                          : 'hover:bg-surface-800/80 border border-transparent text-slate-300'
                      }`}
                    >
                      <div className="text-xs font-medium truncate" title={file.name}>
                        {file.name}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400">
                        <span
                          className={`uppercase px-1.5 py-0.2 rounded font-semibold ${
                            file.extension === 'mkv'
                              ? 'bg-purple-500/20 text-purple-300'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {file.extension}
                        </span>
                        <span>{formatFileSize(file.sizeBytes)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>
    </aside>
  );
};
