import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import path from 'path';
import { ExportOutputFormat, ExportRequest } from '../shared/types';
import { exportRunner, probeVideo, suggestNewBaseName } from './ffmpeg-service';
import { scanVideoFolder } from './folder-scanner';
import { LocalMediaServer } from './media-server';

let mainWindow: BrowserWindow | null = null;
const mediaServer = new LocalMediaServer();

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
  await mediaServer.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
