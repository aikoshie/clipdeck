import { spawn } from 'child_process';
import crypto from 'crypto';
import fs from 'fs';
import fsp from 'fs/promises';
import http from 'http';
import os from 'os';
import path from 'path';
import { URL } from 'url';
import { PreviewSession } from '../shared/types';
import { getFfmpegPath, probeVideo } from './ffmpeg-service';

function hashKey(input: string): string {
  return crypto.createHash('sha1').update(input).digest('hex').slice(0, 16);
}

function runFfmpegSimple(args: string[]): Promise<void> {
  const ffmpegPath = getFfmpegPath();
  return new Promise((resolve, reject) => {
    const proc = spawn(ffmpegPath, args);
    let stderr = '';
    proc.stderr.on('data', (d) => {
      stderr = (stderr + d.toString()).slice(-1500);
    });
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`FFmpeg preview prep failed (${code}): ${stderr}`));
    });
  });
}

function streamFileWithRange(
  filePath: string,
  contentType: string,
  req: http.IncomingMessage,
  res: http.ServerResponse
): void {
  let stat: fs.Stats;
  try {
    stat = fs.statSync(filePath);
  } catch {
    res.writeHead(404);
    res.end('File not found');
    return;
  }

  const fileSize = stat.size;
  const range = req.headers.range;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Cache-Control', 'no-store');

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;

    if (isNaN(start) || start >= fileSize || end >= fileSize || start > end) {
      res.writeHead(416, { 'Content-Range': `bytes */${fileSize}` });
      res.end();
      return;
    }

    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Content-Length': chunkSize,
    });
    fs.createReadStream(filePath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Length': fileSize });
    fs.createReadStream(filePath).pipe(res);
  }
}

export class LocalMediaServer {
  private server: http.Server | null = null;
  private port = 0;
  private cacheDir = '';
  private videoCache = new Map<string, string>();
  private audioCache = new Map<string, Promise<string>>();

  async start(): Promise<void> {
    this.cacheDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'clipdeck-preview-'));

    await new Promise<void>((resolve, reject) => {
      const server = http.createServer(async (req, res) => {
        try {
          const parsedUrl = new URL(req.url || '/', `http://127.0.0.1:${this.port}`);
          const filePath = parsedUrl.searchParams.get('file');

          if (!filePath || !fs.existsSync(filePath)) {
            res.writeHead(404);
            res.end('Not found');
            return;
          }

          if (parsedUrl.pathname === '/video') {
            const cached = this.videoCache.get(filePath);
            const target = cached && fs.existsSync(cached) ? cached : filePath;
            streamFileWithRange(target, 'video/mp4', req, res);
            return;
          }

          if (parsedUrl.pathname === '/audio') {
            const trackIdx = Math.max(0, parseInt(parsedUrl.searchParams.get('track') || '0', 10) || 0);
            const audioFile = await this.ensureAudioTrack(filePath, trackIdx);
            streamFileWithRange(audioFile, 'audio/mp4', req, res);
            return;
          }

          res.writeHead(404);
          res.end('Unknown route');
        } catch (err: any) {
          res.writeHead(500);
          res.end(err?.message || 'Internal error');
        }
      });

      server.on('error', reject);
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          this.port = addr.port;
        }
        this.server = server;
        resolve();
      });
    });
  }

  private ensureAudioTrack(filePath: string, trackIdx: number): Promise<string> {
    const key = `${filePath}::${trackIdx}`;
    const existing = this.audioCache.get(key);
    if (existing) return existing;

    const promise = (async () => {
      const outPath = path.join(this.cacheDir, `audio_${hashKey(key)}.m4a`);
      if (fs.existsSync(outPath)) return outPath;

      await runFfmpegSimple([
        '-y',
        '-hide_banner',
        '-i',
        filePath,
        '-vn',
        '-map',
        `0:a:${trackIdx}`,
        '-c:a',
        'aac',
        '-b:a',
        '160k',
        '-movflags',
        '+faststart',
        outPath,
      ]);
      return outPath;
    })();

    promise.catch(() => {
      this.audioCache.delete(key);
    });

    this.audioCache.set(key, promise);
    return promise;
  }

  async preparePreview(filePath: string): Promise<PreviewSession> {
    const meta = await probeVideo(filePath);
    let remuxed = false;

    if (meta.needsVideoRemux) {
      const cached = this.videoCache.get(filePath);
      if (!cached || !fs.existsSync(cached)) {
        const outPath = path.join(this.cacheDir, `video_${hashKey(filePath)}.mp4`);
        const canCopyVideo = ['h264', 'vp8', 'vp9', 'av1'].includes(meta.videoCodec);

        if (canCopyVideo) {
          // Fast lossless remux of MKV video stream into MP4 container for instant seeking
          await runFfmpegSimple([
            '-y',
            '-hide_banner',
            '-i',
            filePath,
            '-map',
            '0:v:0',
            '-an',
            '-c:v',
            'copy',
            '-movflags',
            '+faststart',
            outPath,
          ]);
        } else {
          // Transcode exotic codecs (e.g. HEVC / MPEG-2 / WMV) into fast H.264 preview
          await runFfmpegSimple([
            '-y',
            '-hide_banner',
            '-i',
            filePath,
            '-map',
            '0:v:0',
            '-an',
            '-c:v',
            'libx264',
            '-preset',
            'ultrafast',
            '-crf',
            '24',
            '-pix_fmt',
            'yuv420p',
            '-movflags',
            '+faststart',
            outPath,
          ]);
        }

        this.videoCache.set(filePath, outPath);
      }
      remuxed = true;
    }

    const encodedFile = encodeURIComponent(filePath);
    const base = `http://127.0.0.1:${this.port}`;

    // Pre-warm first audio track in background if MKV or multi-track so audio playback is ready immediately
    if (meta.audioTracks.length > 0 && (remuxed || meta.audioTracks.length > 1)) {
      this.ensureAudioTrack(filePath, 0).catch(() => undefined);
    }

    return {
      videoUrl: `${base}/video?file=${encodedFile}`,
      audioUrlBase: `${base}/audio?file=${encodedFile}`,
      hasNativeAudio: !remuxed && meta.audioTracks.length > 0,
      remuxed,
    };
  }

  async stop(): Promise<void> {
    if (this.server) {
      await new Promise<void>((resolve) => this.server?.close(() => resolve()));
      this.server = null;
    }
    if (this.cacheDir) {
      await fsp.rm(this.cacheDir, { recursive: true, force: true }).catch(() => undefined);
      this.cacheDir = '';
    }
    this.videoCache.clear();
    this.audioCache.clear();
  }
}
