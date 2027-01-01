import { contextBridge, ipcRenderer } from 'electron';
import {
  AutoDetectProgress,
  AutoDetectRequest,
  ClipDeckAPI,
  ExportProgress,
  ExportRequest,
  ExportOutputFormat,
} from '../shared/types';

const api: ClipDeckAPI = {
  selectFolder: () => ipcRenderer.invoke('dialog:selectFolder'),
  selectOutputFolder: (defaultPath?: string) =>
    ipcRenderer.invoke('dialog:selectOutputFolder', defaultPath),
  importSrtFile: () => ipcRenderer.invoke('dialog:importSrt'),
  scanFolder: (folderPath: string) => ipcRenderer.invoke('folder:scan', folderPath),
  probeVideo: (filePath: string) => ipcRenderer.invoke('video:probe', filePath),
  preparePreview: (filePath: string) => ipcRenderer.invoke('video:preparePreview', filePath),
  suggestOutputName: (sourcePath: string, outputDir: string, ext: ExportOutputFormat) =>
    ipcRenderer.invoke('export:suggestName', sourcePath, outputDir, ext),
  exportClips: (req: ExportRequest) => ipcRenderer.invoke('export:run', req),
  cancelExport: () => ipcRenderer.invoke('export:cancel'),
  autoDetectSegments: (req: AutoDetectRequest) => ipcRenderer.invoke('detect:run', req),
  cancelAutoDetect: () => ipcRenderer.invoke('detect:cancel'),
  revealInFolder: (filePath: string) => ipcRenderer.invoke('shell:reveal', filePath),
  getInitialFile: () => ipcRenderer.invoke('file:getInitial'),
  onOpenExternalFile: (callback: (filePath: string) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, filePath: string) => {
      callback(filePath);
    };
    ipcRenderer.on('file:openExternal', listener);
    return () => {
      ipcRenderer.removeListener('file:openExternal', listener);
    };
  },
  onExportProgress: (callback: (progress: ExportProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: ExportProgress) => {
      callback(progress);
    };
    ipcRenderer.on('export:progress', listener);
    return () => {
      ipcRenderer.removeListener('export:progress', listener);
    };
  },
  onAutoDetectProgress: (callback: (progress: AutoDetectProgress) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, progress: AutoDetectProgress) => {
      callback(progress);
    };
    ipcRenderer.on('detect:progress', listener);
    return () => {
      ipcRenderer.removeListener('detect:progress', listener);
    };
  },
};

contextBridge.exposeInMainWorld('clipdeck', api);
