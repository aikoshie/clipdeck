import { spawn, ChildProcess } from 'child_process';
import fs from 'fs';
import fsp from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  AudioTrackInfo,
  ClipSegment,
  ExportOutputFormat,
  ExportProgress,
  ExportQualityMode,
  ExportRequest,
  ExportResult,
  VideoMetadata,
} from '../shared/types';
import {
  collectMergedSubtitles,
  collectSegmentLocalSubtitles,
  generateAssContent,
  generateSrtContent,
} from './subtitle-service';

function fixAsarPath(binPath: string): string {
  return binPath.replace('app.asar' + path.sep, 'app.asar.unpacked' + path.sep);
}

export function getFfmpegPath(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const staticPath: string | null = require('ffmpeg-static');
    if (staticPath) {
      const unpacked = fixAsarPath(staticPath);
      if (fs.existsSync(unpacked)) return unpacked;
      if (fs.existsSync(staticPath)) return staticPath;
    }
  } catch {
    // Fallback to system PATH
  }
  return 'ffmpeg';
}

export function getFfprobePath(): string {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const probe: { path?: string } = require('ffprobe-static');
    if (probe?.path) {
      const unpacked = fixAsarPath(probe.path);
      if (fs.existsSync(unpacked)) return unpacked;
      if (fs.existsSync(probe.path)) return probe.path;
    }
  } catch {
    // Fallback to system PATH
  }
  return 'ffprobe';
}

function parseFrameRate(raw?: string): number {
  if (!raw || raw === '0/0') return 30;
  const parts = raw.split('/');
  if (parts.length === 2) {
    const num = Number(parts[0]);
    const den = Number(parts[1]);
    if (den > 0 && Number.isFinite(num / den)) {
      return Math.round((num / den) * 100) / 100;
    }
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 30;
}

function extractRotation(videoStream: Record<string, any>): number {
  const tagRotate = videoStream?.tags?.rotate;
  if (tagRotate !== undefined) {
    const r = Number(tagRotate);
    if (Number.isFinite(r)) return ((r % 360) + 360) % 360;
  }
  if (Array.isArray(videoStream?.side_data_list)) {
    for (const sd of videoStream.side_data_list) {
      if (typeof sd?.rotation === 'number') {
        return ((sd.rotation % 360) + 360) % 360;
      }
    }
  }
  return 0;
}

export async function probeVideo(filePath: string): Promise<VideoMetadata> {
  const ffprobePath = getFfprobePath();
  const stat = await fsp.stat(filePath);

  const rawJson = await new Promise<string>((resolve, reject) => {
    const proc = spawn(ffprobePath, [
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      filePath,
    ]);

    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (chunk) => {
      stdout += chunk.toString();
    });
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
    });
    proc.on('error', (err) => reject(err));
    proc.on('close', (code) => {
      if (code === 0) resolve(stdout);
      else reject(new Error(`ffprobe exited with code ${code}: ${stderr}`));
    });
  });

  const data = JSON.parse(rawJson);
  const streams: Array<Record<string, any>> = Array.isArray(data.streams) ? data.streams : [];
  const videoStream = streams.find((s) => s.codec_type === 'video');
  const audioStreams = streams.filter((s) => s.codec_type === 'audio');

  const duration = Number(data?.format?.duration) || Number(videoStream?.duration) || 0;
  const width = Number(videoStream?.width) || 1920;
  const height = Number(videoStream?.height) || 1080;
  const rotation = videoStream ? extractRotation(videoStream) : 0;
  const isRotated = rotation === 90 || rotation === 270;
  const displayWidth = isRotated ? height : width;
  const displayHeight = isRotated ? width : height;

  const orientation: VideoMetadata['orientation'] =
    displayHeight > displayWidth
      ? 'portrait'
      : displayWidth > displayHeight
        ? 'landscape'
        : 'square';

  const videoCodec = String(videoStream?.codec_name || 'unknown').toLowerCase();
  const fps = parseFrameRate(videoStream?.avg_frame_rate || videoStream?.r_frame_rate);

  const audioTracks: AudioTrackInfo[] = audioStreams.map((stream, idx) => ({
    streamIndex: Number(stream.index),
    audioIndex: idx,
    codec: String(stream.codec_name || 'unknown').toUpperCase(),
    channels: Number(stream.channels) || 2,
    channelLayout: String(stream.channel_layout || ''),
    language: String(stream?.tags?.language || '').toUpperCase(),
    title: String(stream?.tags?.title || ''),
    sampleRate: Number(stream.sample_rate) || 48000,
  }));

  const ext = path.extname(filePath).toLowerCase();
  const webFriendlyVideo = ['h264', 'vp8', 'vp9', 'av1'].includes(videoCodec);
  const needsVideoRemux = ext !== '.mp4' || !webFriendlyVideo;

  return {
    path: filePath,
    duration,
    width,
    height,
    displayWidth,
    displayHeight,
    rotation,
    orientation,
    fps,
    videoCodec,
    audioTracks,
    sizeBytes: stat.size,
    needsVideoRemux,
  };
}

/**
 * Resolves a guaranteed non-existing output file path that NEVER equals the sourcePath.
 */
export function resolveSafeOutputPath(
  sourcePath: string,
  outputDir: string,
  baseName: string,
  ext: ExportOutputFormat,
  suffix = ''
): string {
  const normalizedSource = path.resolve(sourcePath);
  const cleanDir = path.resolve(outputDir);
  const sanitizedBase =
    baseName
      .trim()
      .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
      .replace(/\.+$/, '') || 'clip';

  let counter = 0;
  while (counter < 10000) {
    const indexPart = counter === 0 ? '' : `_${String(counter).padStart(2, '0')}`;
    const candidate = path.join(cleanDir, `${sanitizedBase}${suffix}${indexPart}.${ext}`);
    const resolvedCandidate = path.resolve(candidate);

    const isSameAsSource =
      process.platform === 'win32'
        ? resolvedCandidate.toLowerCase() === normalizedSource.toLowerCase()
        : resolvedCandidate === normalizedSource;

    if (!isSameAsSource && !fs.existsSync(resolvedCandidate)) {
      return resolvedCandidate;
    }
    counter += 1;
  }

  // Fallback with timestamp
  return path.join(cleanDir, `${sanitizedBase}${suffix}_${Date.now()}.${ext}`);
}

export function suggestNewBaseName(sourcePath: string, outputDir: string, ext: ExportOutputFormat): string {
  const originalBase = path.basename(sourcePath, path.extname(sourcePath));
  const candidatePath = resolveSafeOutputPath(sourcePath, outputDir, `${originalBase}_clip`, ext);
  return path.basename(candidatePath, `.${ext}`);
}

export interface SingleSegmentArgsOptions {
  sourcePath: string;
  outputPath: string;
  start: number;
  end: number;
  audioTrackIndex: number;
  audioOffsetMs: number;
  qualityMode: ExportQualityMode;
  outputFormat: ExportOutputFormat;
  assFilename?: string; // relative filename in ffmpeg cwd (e.g. 'sub.ass')
}

/**
 * Builds FFmpeg CLI arguments for exporting a single segment with optional audio track selection,
 * A/V sync offset (negative = audio earlier, positive = audio later), and ASS hardsub burning.
 */
export function buildSingleSegmentArgs(opts: SingleSegmentArgsOptions): string[] {
  const duration = Math.max(0.05, opts.end - opts.start);
  const offsetSec = opts.audioOffsetMs / 1000;
  const hasAudio = opts.audioTrackIndex >= 0;
  const hasHardsub = Boolean(opts.assFilename);

  const args: string[] = ['-y', '-hide_banner'];

  if (!hasAudio || opts.audioOffsetMs === 0) {
    args.push('-ss', opts.start.toFixed(3), '-i', opts.sourcePath, '-t', duration.toFixed(3));
    args.push('-map', '0:v:0');
    if (hasAudio) {
      args.push('-map', `0:a:${opts.audioTrackIndex}?`);
    } else {
      args.push('-an');
    }
  } else {
    // Dual-input strategy so both negative (advance) and positive (delay) offsets work
    // identically in both accurate and lossless modes.
    // Video input #0 starts at opts.start
    args.push('-ss', opts.start.toFixed(3), '-i', opts.sourcePath);

    // Audio input #1 starts at opts.start - offsetSec
    const desiredAudioStart = opts.start - offsetSec;
    if (desiredAudioStart >= 0) {
      args.push('-ss', desiredAudioStart.toFixed(3), '-i', opts.sourcePath);
    } else {
      // Audio needs to be delayed past t=0: start reading audio at 0 and shift forward
      args.push('-itsoffset', Math.abs(desiredAudioStart).toFixed(3), '-i', opts.sourcePath);
    }

    args.push('-t', duration.toFixed(3));
    args.push('-map', '0:v:0', '-map', `1:a:${opts.audioTrackIndex}?`);
  }

  if (hasHardsub && opts.assFilename) {
    args.push('-vf', `ass=${opts.assFilename}`);
  }

  // Burning hard subtitles requires video re-encoding even if user selected lossless
  if (opts.qualityMode === 'accurate' || hasHardsub) {
    args.push(
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-crf',
      '18',
      '-pix_fmt',
      'yuv420p'
    );
    if (hasAudio) {
      args.push('-c:a', 'aac', '-b:a', '192k');
    }
  } else {
    // Lossless stream copy
    args.push('-c:v', 'copy');
    if (hasAudio) {
      args.push('-c:a', 'copy');
    }
  }

  if (opts.outputFormat === 'mp4') {
    args.push('-movflags', '+faststart');
  }

  args.push('-avoid_negative_ts', 'make_zero', opts.outputPath);
  return args;
}

function parseFfmpegTimeSeconds(stderrChunk: string): number | null {
  const match = stderrChunk.match(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/);
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  const seconds = Number(match[3]);
  return hours * 3600 + minutes * 60 + seconds;
}

class ExportRunner {
  private activeProc: ChildProcess | null = null;
  private cancelled = false;

  cancel(): void {
    this.cancelled = true;
    if (this.activeProc && !this.activeProc.killed) {
      this.activeProc.kill('SIGKILL');
    }
  }

  private runFfmpeg(
    args: string[],
    onTime?: (sec: number) => void,
    cwd?: string
  ): Promise<void> {
    const ffmpegPath = getFfmpegPath();
    return new Promise((resolve, reject) => {
      if (this.cancelled) {
        reject(new Error('CANCELLED'));
        return;
      }

      const proc = spawn(ffmpegPath, args, cwd ? { cwd } : undefined);
      this.activeProc = proc;
      let stderrTail = '';

      proc.stderr.on('data', (chunk) => {
        const text = chunk.toString();
        stderrTail = (stderrTail + text).slice(-2000);
        if (onTime) {
          const sec = parseFfmpegTimeSeconds(text);
          if (sec !== null) onTime(sec);
        }
      });

      proc.on('error', (err) => {
        this.activeProc = null;
        reject(err);
      });

      proc.on('close', (code) => {
        this.activeProc = null;
        if (this.cancelled) {
          reject(new Error('CANCELLED'));
        } else if (code === 0) {
          resolve();
        } else {
          reject(new Error(`FFmpeg 匯出失敗 (code ${code}): ${stderrTail.trim()}`));
        }
      });
    });
  }

  async exportClips(
    req: ExportRequest,
    onProgress: (p: ExportProgress) => void
  ): Promise<ExportResult> {
    this.cancelled = false;

    const keptSegments: ClipSegment[] = req.segments.filter(
      (s) => s.keep && s.end > s.start + 0.05
    );

    if (keptSegments.length === 0) {
      return {
        success: false,
        outputPaths: [],
        error: '沒有可匯出的保留片段，請先設定 A/B 範圍或勾選要保留的片段。',
      };
    }

    await fsp.mkdir(req.outputDir, { recursive: true });

    const totalDuration = keptSegments.reduce((acc, seg) => acc + (seg.end - seg.start), 0);
    const outputPaths: string[] = [];
    const timedCues = req.subtitles ?? [];
    const subtitleStyle = req.subtitleStyle ?? {
      fontSizePx: 48,
      fontPreset: 'hei',
      bold: true,
      position: 'bottom',
    };
    const shouldBurn = req.burnSubtitles !== false;
    const shouldExportSrt = Boolean(req.exportSrt);

    try {
      if (keptSegments.length === 1 || req.multiMode === 'separate') {
        let completedDuration = 0;

        for (let i = 0; i < keptSegments.length; i++) {
          const seg = keptSegments[i];
          const segDur = seg.end - seg.start;
          const suffix =
            keptSegments.length > 1 ? `_part${String(i + 1).padStart(2, '0')}` : '';
          const outPath = resolveSafeOutputPath(
            req.sourcePath,
            req.outputDir,
            req.baseName,
            req.outputFormat,
            suffix
          );

          const localSubs = collectSegmentLocalSubtitles(seg, timedCues);
          let subTempDir: string | undefined;
          let assFilename: string | undefined;

          try {
            if (shouldBurn && localSubs.length > 0) {
              subTempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'clipdeck-sub-'));
              assFilename = 'sub.ass';
              const assText = generateAssContent(
                localSubs,
                subtitleStyle,
                req.displayWidth,
                req.displayHeight
              );
              await fsp.writeFile(path.join(subTempDir, assFilename), assText, 'utf8');
            }

            const args = buildSingleSegmentArgs({
              sourcePath: req.sourcePath,
              outputPath: outPath,
              start: seg.start,
              end: seg.end,
              audioTrackIndex: req.audioTrackIndex,
              audioOffsetMs: req.audioOffsetMs,
              qualityMode: req.qualityMode,
              outputFormat: req.outputFormat,
              assFilename,
            });

            const stageLabel =
              keptSegments.length > 1
                ? `匯出片段 ${i + 1} / ${keptSegments.length}`
                : '正在匯出新影片';

            onProgress({
              percent: Math.min(99, Math.round((completedDuration / totalDuration) * 100)),
              stage: stageLabel,
              currentTimeSec: completedDuration,
              totalTimeSec: totalDuration,
            });

            await this.runFfmpeg(
              args,
              (sec) => {
                const current = Math.min(totalDuration, completedDuration + sec);
                onProgress({
                  percent: Math.min(99, Math.round((current / totalDuration) * 100)),
                  stage: stageLabel,
                  currentTimeSec: current,
                  totalTimeSec: totalDuration,
                });
              },
              subTempDir
            );

            if (shouldExportSrt && localSubs.length > 0) {
              const srtPath = outPath.replace(/\.[^.]+$/, '.srt');
              await fsp.writeFile(srtPath, generateSrtContent(localSubs), 'utf8');
            }

            completedDuration += segDur;
            outputPaths.push(outPath);
          } finally {
            if (subTempDir) {
              await fsp.rm(subTempDir, { recursive: true, force: true }).catch(() => undefined);
            }
          }
        }
      } else {
        // Merge multiple segments into one new output file
        const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'clipdeck-merge-'));
        const listPath = path.join(tempDir, 'concat_list.txt');
        let completedDuration = 0;

        // If any kept segment needs hardsub burning, encode all parts consistently so concat copy is seamless
        const anyBurned =
          shouldBurn &&
          keptSegments.some((seg) => collectSegmentLocalSubtitles(seg, timedCues).length > 0);
        const effectiveQuality: ExportQualityMode = anyBurned ? 'accurate' : req.qualityMode;

        try {
          const partPaths: string[] = [];
          for (let i = 0; i < keptSegments.length; i++) {
            const seg = keptSegments[i];
            const segDur = seg.end - seg.start;
            const partPath = path.join(
              tempDir,
              `seg_${String(i).padStart(3, '0')}.${req.outputFormat}`
            );
            partPaths.push(partPath);

            const localSubs = collectSegmentLocalSubtitles(seg, timedCues);
            let assFilename: string | undefined;
            if (shouldBurn && localSubs.length > 0) {
              assFilename = `sub_${String(i).padStart(3, '0')}.ass`;
              const assText = generateAssContent(
                localSubs,
                subtitleStyle,
                req.displayWidth,
                req.displayHeight
              );
              await fsp.writeFile(path.join(tempDir, assFilename), assText, 'utf8');
            }

            const args = buildSingleSegmentArgs({
              sourcePath: req.sourcePath,
              outputPath: partPath,
              start: seg.start,
              end: seg.end,
              audioTrackIndex: req.audioTrackIndex,
              audioOffsetMs: req.audioOffsetMs,
              qualityMode: effectiveQuality,
              outputFormat: req.outputFormat,
              assFilename,
            });

            const stageLabel = `處理片段 ${i + 1} / ${keptSegments.length}`;
            await this.runFfmpeg(
              args,
              (sec) => {
                const current = Math.min(totalDuration, completedDuration + sec);
                onProgress({
                  percent: Math.min(90, Math.round((current / totalDuration) * 90)),
                  stage: stageLabel,
                  currentTimeSec: current,
                  totalTimeSec: totalDuration,
                });
              },
              tempDir
            );
            completedDuration += segDur;
          }

          const listContent = partPaths
            .map((p) => `file '${p.replace(/'/g, "'\\''")}'`)
            .join('\n');
          await fsp.writeFile(listPath, listContent, 'utf8');

          const finalPath = resolveSafeOutputPath(
            req.sourcePath,
            req.outputDir,
            req.baseName,
            req.outputFormat
          );

          onProgress({
            percent: 92,
            stage: '正在合併所有保留片段...',
            currentTimeSec: totalDuration,
            totalTimeSec: totalDuration,
          });

          const concatArgs = [
            '-y',
            '-hide_banner',
            '-f',
            'concat',
            '-safe',
            '0',
            '-i',
            listPath,
            '-c',
            'copy',
          ];
          if (req.outputFormat === 'mp4') {
            concatArgs.push('-movflags', '+faststart');
          }
          concatArgs.push(finalPath);

          await this.runFfmpeg(concatArgs);

          if (shouldExportSrt) {
            const mergedSubs = collectMergedSubtitles(keptSegments, timedCues);
            if (mergedSubs.length > 0) {
              const srtPath = finalPath.replace(/\.[^.]+$/, '.srt');
              await fsp.writeFile(srtPath, generateSrtContent(mergedSubs), 'utf8');
            }
          }

          outputPaths.push(finalPath);
        } finally {
          await fsp.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
        }
      }

      onProgress({
        percent: 100,
        stage: '匯出完成',
        currentTimeSec: totalDuration,
        totalTimeSec: totalDuration,
      });

      return { success: true, outputPaths };
    } catch (err: any) {
      if (err?.message === 'CANCELLED' || this.cancelled) {
        return { success: false, outputPaths, cancelled: true };
      }
      return {
        success: false,
        outputPaths,
        error: err?.message || '未知匯出錯誤',
      };
    }
  }
}

export const exportRunner = new ExportRunner();
