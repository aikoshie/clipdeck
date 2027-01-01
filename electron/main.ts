import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { AutoDetectRequest, ExportOutputFormat, ExportRequest } from '../shared/types';
import { exportRunner, probeVideo, suggestNewBaseName } from './ffmpeg-service';
import { scanVideoFolder } from './folder-scanner';
import { LocalMediaServer } from './media-server';
import { roiDetectorRunner } from './roi-detector';
import { parseSrtContent } from './subtitle-service';

let mainWindow: BrowserWindow | null = null;
const mediaServer = new LocalMediaServer();
let pendingOpenFilePath: string | null = null;

const SUPPORTED_VIDEO_EXTS = new Set(['.mp4', '.mkv']);

function isSupportedVideoFile(filePath: string): boolean {
  try {
    const ext = path.extname(filePath).toLowerCase();
    return SUPPORTED_VIDEO_EXTS.has(ext) && fs.existsSync(filePath) && fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function extractVideoArg(argv: string[]): string | null {
  for (const arg of argv.slice(1)) {
    if (!arg || arg.startsWith('-')) continue;
    if (isSupportedVideoFile(arg)) {
      return path.resolve(arg);
    }
  }
  return null;
}

function dispatchOpenExternalFile(filePath: string): void {
  const resolved = path.resolve(filePath);
  if (!isSupportedVideoFile(resolved)) return;

  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isLoading()) {
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.show();
    mainWindow.focus();
    mainWindow.webContents.send('file:openExternal', resolved);
  } else {
    pendingOpenFilePath = resolved;
  }
}

// Capture Windows/Linux CLI file argument on cold launch
const initialArgFile = extractVideoArg(process.argv);
if (initialArgFile) {
  pendingOpenFilePath = initialArgFile;
}

// Single-instance lock so double-clicking another video reuses the open ClipDeck window
const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', (_event, commandLine) => {
    const file = extractVideoArg(commandLine);
    if (file) {
      dispatchOpenExternalFile(file);
    } else if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });
}

// macOS: fired when user double-clicks an associated video in Finder or drags it onto the Dock icon
app.on('open-file', (event, filePath) => {
  event.preventDefault();
  dispatchOpenExternalFile(filePath);
});

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1480,
    height: 920,
    minWidth: 1120,
    minHeight: 720,
    backgroundColor: '#0b0d12',
    title: 'ClipDeck — 硬碟影片整理與快速剪輯工作台',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  const devUrl = process.env.VITE_DEV_SERVER_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else if (!app.isPackaged && process.env.NODE_ENV === 'development') {
    mainWindow.loadURL('http://localhost:5173');
  } else {
    mainWindow.loadFile(path.join(__dirname, '../../dist/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('dialog:selectFolder', async () => {
    const win = mainWindow ?? BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win ?? undefined!, {
      title: '選擇包含影片的資料夾（將自動讀取子資料夾）',
      properties: ['openDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('dialog:selectOutputFolder', async (_event, defaultPath?: string) => {
    const win = mainWindow ?? BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win ?? undefined!, {
      title: '選擇另存新檔的目標資料夾',
      defaultPath,
      properties: ['openDirectory', 'createDirectory'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    return result.filePaths[0];
  });

  ipcMain.handle('dialog:importSrt', async () => {
    const win = mainWindow ?? BrowserWindow.getFocusedWindow();
    const result = await dialog.showOpenDialog(win ?? undefined!, {
      title: '匯入 .srt 字幕檔',
      filters: [{ name: 'SRT 字幕檔', extensions: ['srt'] }],
      properties: ['openFile'],
    });
    if (result.canceled || result.filePaths.length === 0) return null;
    const filePath = result.filePaths[0];
    const content = await fsp.readFile(filePath, 'utf8');
    const cues = parseSrtContent(content);
    return { filePath, cues };
  });

  ipcMain.handle('file:getInitial', async () => {
    const file = pendingOpenFilePath;
    pendingOpenFilePath = null;
    return file;
  });

  ipcMain.handle('folder:scan', async (_event, folderPath: string) => {
    return scanVideoFolder(folderPath);
  });

  ipcMain.handle('video:probe', async (_event, filePath: string) => {
    return probeVideo(filePath);
  });

  ipcMain.handle('video:preparePreview', async (_event, filePath: string) => {
    return mediaServer.preparePreview(filePath);
  });

  ipcMain.handle(
    'export:suggestName',
    async (_event, sourcePath: string, outputDir: string, ext: ExportOutputFormat) => {
      return suggestNewBaseName(sourcePath, outputDir, ext);
    }
  );

  ipcMain.handle('export:run', async (event, req: ExportRequest) => {
    return exportRunner.exportClips(req, (progress) => {
      event.sender.send('export:progress', progress);
    });
  });

  ipcMain.handle('export:cancel', async () => {
    exportRunner.cancel();
  });

  ipcMain.handle('detect:run', async (event, req: AutoDetectRequest) => {
    return roiDetectorRunner.detect(req, (progress) => {
      event.sender.send('detect:progress', progress);
    });
  });

  ipcMain.handle('detect:cancel', async () => {
    roiDetectorRunner.cancel();
  });

  ipcMain.handle('shell:reveal', async (_event, filePath: string) => {
    shell.showItemInFolder(filePath);
  });
}

app.whenReady().then(async () => {
  await mediaServer.start();
  registerIpcHandlers();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on('before-quit', async () => {
  exportRunner.cancel();
  roiDetectorRunner.cancel();
  await mediaServer.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
