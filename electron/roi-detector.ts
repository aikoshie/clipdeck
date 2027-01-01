import { spawn, ChildProcess } from 'child_process';
import {
  AutoDetectMode,
  AutoDetectProgress,
  AutoDetectRequest,
  AutoDetectResult,
  NormalizedRect,
} from '../shared/types';
import { getFfmpegPath } from './ffmpeg-service';

export const PATCH_SIZE = 48;
export const FRAME_BYTES = PATCH_SIZE * PATCH_SIZE;

/**
 * Computes a combined similarity score in [0, 1] between two grayscale patches
 * using Zero-Mean Normalized Cross-Correlation (structural edges) + MAD (intensity).
 */
export function computePatchSimilarity(ref: Uint8Array, sample: Uint8Array): number {
  const n = Math.min(ref.length, sample.length);
  if (n === 0) return 0;

  let sumA = 0;
  let sumB = 0;
  let madSum = 0;

  for (let i = 0; i < n; i++) {
    const a = ref[i];
    const b = sample[i];
    sumA += a;
    sumB += b;
    madSum += Math.abs(a - b);
  }

  const meanA = sumA / n;
  const meanB = sumB / n;
  const madSim = 1 - madSum / (n * 255);

  let cov = 0;
  let varA = 0;
  let varB = 0;
  for (let i = 0; i < n; i++) {
    const da = ref[i] - meanA;
    const db = sample[i] - meanB;
    cov += da * db;
    varA += da * da;
    varB += db * db;
  }

  const denom = Math.sqrt(varA * varB);
  // Only fall back to intensity similarity when BOTH patches are flat;
  // if one has UI structure and the other is a plain wall, structural similarity is 0.
  const bothFlat = varA < 1e-3 && varB < 1e-3;
  const znccSim = bothFlat ? madSim : denom < 1e-3 ? 0 : Math.max(0, cov / denom);

  return Math.max(0, Math.min(1, 0.55 * znccSim + 0.45 * madSim));
}

export interface ExtractSegmentsOptions {
  similarities: number[]; // one score per sample step
  sampleIntervalSec: number; // e.g. 1.0 sec
  duration: number;
  mode: AutoDetectMode;
  threshold: number; // e.g. 0.65
  minDurationSec: number;
  paddingSec: number;
  mergeGapSec: number;
}

/**
 * Converts per-second ROI similarity scores into merged, filtered, and padded clip segments.
 */
export function extractSegmentsFromSimilarities(
  opts: ExtractSegmentsOptions
): Array<{ start: number; end: number }> {
  const {
    similarities,
    sampleIntervalSec,
    duration,
    mode,
    threshold,
    minDurationSec,
    paddingSec,
    mergeGapSec,
  } = opts;

  if (similarities.length === 0 || duration <= 0) return [];

  const flags = similarities.map((sim) =>
    mode === 'disappeared' ? sim < threshold : sim >= threshold
  );

  // 1. Collect raw contiguous active intervals
  const raw: Array<{ start: number; end: number }> = [];
  let inSeg = false;
  let segStart = 0;

  for (let i = 0; i < flags.length; i++) {
    const t = i * sampleIntervalSec;
    if (flags[i] && !inSeg) {
      inSeg = true;
      segStart = t;
    } else if (!flags[i] && inSeg) {
      inSeg = false;
      raw.push({ start: segStart, end: t });
    }
  }
  if (inSeg) {
    raw.push({ start: segStart, end: Math.min(duration, flags.length * sampleIntervalSec) });
  }

  if (raw.length === 0) return [];

  // 2. Merge short gaps (e.g. <= 2s glitch where overlay briefly flickered)
  const merged: Array<{ start: number; end: number }> = [raw[0]];
  for (let i = 1; i < raw.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = raw[i];
    if (curr.start - prev.end <= mergeGapSec) {
      prev.end = curr.end;
    } else {
      merged.push({ ...curr });
    }
  }

  // 3. Filter out clips shorter than minDurationSec
  const filtered = merged.filter((s) => s.end - s.start >= minDurationSec);
  if (filtered.length === 0) return [];

  // 4. Apply start/end padding and merge any newly overlapping segments
  const padded: Array<{ start: number; end: number }> = [];
  for (const seg of filtered) {
    const start = Math.max(0, Math.round((seg.start - paddingSec) * 10) / 10);
    const end = Math.min(duration, Math.round((seg.end + paddingSec) * 10) / 10);
    if (padded.length > 0 && start <= padded[padded.length - 1].end) {
      padded[padded.length - 1].end = Math.max(padded[padded.length - 1].end, end);
    } else {
      padded.push({ start, end });
    }
  }

  return padded;
}

function buildCropFilter(roi: NormalizedRect): string {
  const x = Math.max(0, Math.min(0.98, roi.x));
  const y = Math.max(0, Math.min(0.98, roi.y));
  const w = Math.max(0.02, Math.min(1 - x, roi.width));
  const h = Math.max(0.02, Math.min(1 - y, roi.height));
  return `crop=max(2\\,floor(iw*${w.toFixed(4)})):max(2\\,floor(ih*${h.toFixed(4)})):floor(iw*${x.toFixed(4)}):floor(ih*${y.toFixed(4)})`;
}

class RoiDetectorRunner {
  private activeProc: ChildProcess | null = null;
  private cancelled = false;

  cancel(): void {
    this.cancelled = true;
    if (this.activeProc && !this.activeProc.killed) {
      this.activeProc.kill('SIGKILL');
    }
  }

  private captureReferencePatch(
    sourcePath: string,
    referenceTimeSec: number,
    cropExpr: string
  ): Promise<Uint8Array> {
    const ffmpegPath = getFfmpegPath();
    return new Promise((resolve, reject) => {
      if (this.cancelled) {
        reject(new Error('CANCELLED'));
        return;
      }

      const args = [
        '-hide_banner',
        '-loglevel',
        'error',
        '-ss',
        Math.max(0, referenceTimeSec).toFixed(3),
        '-i',
        sourcePath,
        '-frames:v',
        '1',
        '-vf',
        `${cropExpr},scale=${PATCH_SIZE}:${PATCH_SIZE}:flags=area,format=gray`,
        '-f',
        'rawvideo',
        'pipe:1',
      ];

      const proc = spawn(ffmpegPath, args);
      this.activeProc = proc;
      const chunks: Buffer[] = [];
      let stderr = '';

      proc.stdout.on('data', (chunk: Buffer) => chunks.push(chunk));
      proc.stderr.on('data', (d) => {
        stderr += d.toString();
      });
      proc.on('error', (err) => {
        this.activeProc = null;
        reject(err);
      });
      proc.on('close', (code) => {
        this.activeProc = null;
        if (this.cancelled) {
          reject(new Error('CANCELLED'));
          return;
        }
        const buf = Buffer.concat(chunks);
        if (code === 0 && buf.length >= FRAME_BYTES) {
          resolve(new Uint8Array(buf.subarray(0, FRAME_BYTES)));
        } else {
          reject(new Error(`無法擷取參考畫面區域 (code ${code}): ${stderr.trim()}`));
        }
      });
    });
  }

  async detect(
    req: AutoDetectRequest,
    onProgress: (progress: AutoDetectProgress) => void
  ): Promise<AutoDetectResult> {
    this.cancelled = false;
    const sampleFps = 1;
    const sampleIntervalSec = 1 / sampleFps;
    const cropExpr = buildCropFilter(req.roi);

    try {
      onProgress({ percent: 1, scannedSec: 0, totalSec: req.duration });
      const refPatch = await this.captureReferencePatch(
        req.sourcePath,
        req.referenceTimeSec,
        cropExpr
      );

      const similarities: number[] = [];
      const ffmpegPath = getFfmpegPath();

      await new Promise<void>((resolve, reject) => {
        if (this.cancelled) {
          reject(new Error('CANCELLED'));
          return;
        }

        const args = [
          '-hide_banner',
          '-loglevel',
          'error',
          '-i',
          req.sourcePath,
          '-vf',
          `fps=${sampleFps},${cropExpr},scale=${PATCH_SIZE}:${PATCH_SIZE}:flags=area,format=gray`,
          '-f',
          'rawvideo',
          'pipe:1',
        ];

        const proc = spawn(ffmpegPath, args);
        this.activeProc = proc;
        let carry: Buffer = Buffer.alloc(0);
        let stderr = '';

        proc.stdout.on('data', (chunk: Buffer) => {
          carry = carry.length > 0 ? Buffer.concat([carry, chunk]) : chunk;

          while (carry.length >= FRAME_BYTES) {
            const frameSlice = carry.subarray(0, FRAME_BYTES);
            carry = carry.subarray(FRAME_BYTES);
            const sim = computePatchSimilarity(refPatch, frameSlice);
            similarities.push(sim);
          }

          const scannedSec = Math.min(req.duration, similarities.length * sampleIntervalSec);
          const pct =
            req.duration > 0 ? Math.min(99, Math.round((scannedSec / req.duration) * 100)) : 50;
          onProgress({
            percent: pct,
            scannedSec,
            totalSec: req.duration,
          });
        });

        proc.stderr.on('data', (d) => {
          stderr = (stderr + d.toString()).slice(-1500);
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
            reject(new Error(`自動掃描失敗 (code ${code}): ${stderr.trim()}`));
          }
        });
      });

      const segments = extractSegmentsFromSimilarities({
        similarities,
        sampleIntervalSec,
        duration: req.duration,
        mode: req.mode,
        threshold: req.sensitivity,
        minDurationSec: req.minDurationSec,
        paddingSec: req.paddingSec,
        mergeGapSec: req.mergeGapSec ?? 2,
      });

      onProgress({ percent: 100, scannedSec: req.duration, totalSec: req.duration });
      return { success: true, segments };
    } catch (err: any) {
      if (err?.message === 'CANCELLED' || this.cancelled) {
        return { success: false, segments: [], cancelled: true };
      }
      return {
        success: false,
        segments: [],
        error: err?.message || '自動偵測發生未知錯誤',
      };
    }
  }
}

export const roiDetectorRunner = new RoiDetectorRunner();
