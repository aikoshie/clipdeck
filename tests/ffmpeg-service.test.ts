import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import {
  buildSingleSegmentArgs,
  resolveSafeOutputPath,
  suggestNewBaseName,
} from '../electron/ffmpeg-service';
import { scanVideoFolder } from '../electron/folder-scanner';

describe('resolveSafeOutputPath (never overwrite original)', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'clipdeck-test-'));
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('never returns the sourcePath even if user enters the same base name', async () => {
    const source = path.join(tmpDir, 'movie.mp4');
    await fs.writeFile(source, 'original');

    const safe = resolveSafeOutputPath(source, tmpDir, 'movie', 'mp4');
    expect(path.resolve(safe)).not.toBe(path.resolve(source));
    expect(path.basename(safe)).toBe('movie_01.mp4');
  });

  it('auto-increments when output files already exist', async () => {
    const source = path.join(tmpDir, 'vlog.mkv');
    await fs.writeFile(source, 'original');
    await fs.writeFile(path.join(tmpDir, 'vlog_clip.mp4'), 'v1');
    await fs.writeFile(path.join(tmpDir, 'vlog_clip_01.mp4'), 'v2');

    const safe = resolveSafeOutputPath(source, tmpDir, 'vlog_clip', 'mp4');
    expect(path.basename(safe)).toBe('vlog_clip_02.mp4');
  });

  it('suggestNewBaseName appends _clip and avoids collisions', async () => {
    const source = path.join(tmpDir, 'trip.mp4');
    await fs.writeFile(source, 'original');
    expect(suggestNewBaseName(source, tmpDir, 'mp4')).toBe('trip_clip');
  });
});

describe('buildSingleSegmentArgs', () => {
  it('builds accurate mode args with selected audio track and zero offset', () => {
    const args = buildSingleSegmentArgs({
      sourcePath: '/videos/a.mkv',
      outputPath: '/videos/a_clip.mp4',
      start: 10.5,
      end: 25.0,
      audioTrackIndex: 1,
      audioOffsetMs: 0,
      qualityMode: 'accurate',
      outputFormat: 'mp4',
    });

    expect(args).toContain('-ss');
    expect(args).toContain('10.500');
    expect(args).toContain('-t');
    expect(args).toContain('14.500');
    expect(args).toContain('0:a:1?');
    expect(args).toContain('libx264');
    expect(args).toContain('aac');
  });

  it('builds lossless mode args with stream copy', () => {
    const args = buildSingleSegmentArgs({
      sourcePath: '/videos/a.mkv',
      outputPath: '/videos/a_clip.mkv',
      start: 5,
      end: 15,
      audioTrackIndex: 0,
      audioOffsetMs: 0,
      qualityMode: 'lossless',
      outputFormat: 'mkv',
    });

    expect(args).toContain('-c:v');
    expect(args).toContain('copy');
    expect(args).toContain('-c:a');
  });

  it('shifts audio earlier when audioOffsetMs is negative', () => {
    const args = buildSingleSegmentArgs({
      sourcePath: '/videos/a.mp4',
      outputPath: '/videos/a_clip.mp4',
      start: 10,
      end: 20,
      audioTrackIndex: 0,
      audioOffsetMs: -500, // audio 0.5s earlier -> read audio from 10.5s
      qualityMode: 'accurate',
      outputFormat: 'mp4',
    });

    expect(args).toContain('10.000');
    expect(args).toContain('10.500');
    expect(args).toContain('1:a:0?');
  });

  it('shifts audio later with -itsoffset when start < positive offset', () => {
    const args = buildSingleSegmentArgs({
      sourcePath: '/videos/a.mp4',
      outputPath: '/videos/a_clip.mp4',
      start: 0.2,
      end: 10,
      audioTrackIndex: 0,
      audioOffsetMs: 500, // audio 0.5s later -> start - 0.5 = -0.3 -> itsoffset 0.3
      qualityMode: 'accurate',
      outputFormat: 'mp4',
    });

    expect(args).toContain('-itsoffset');
    expect(args).toContain('0.300');
    expect(args).toContain('1:a:0?');
  });
});

describe('scanVideoFolder (recursive MP4 & MKV)', () => {
  let tmpDir: string;

  beforeEach(async () => {
    tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'clipdeck-scan-'));
    await fs.writeFile(path.join(tmpDir, 'root.mp4'), 'a');
    await fs.writeFile(path.join(tmpDir, 'ignore.txt'), 'b');
    await fs.mkdir(path.join(tmpDir, 'sub', 'deep'), { recursive: true });
    await fs.writeFile(path.join(tmpDir, 'sub', 'episode1.mkv'), 'c');
    await fs.writeFile(path.join(tmpDir, 'sub', 'deep', 'portrait.MP4'), 'd');
  });

  afterEach(async () => {
    await fs.rm(tmpDir, { recursive: true, force: true });
  });

  it('recursively finds MP4 and MKV files across root and nested subfolders', async () => {
    const results = await scanVideoFolder(tmpDir);
    expect(results.map((r) => `${r.relativeFolder}/${r.name}`)).toEqual([
      './root.mp4',
      'sub/episode1.mkv',
      'sub/deep/portrait.MP4',
    ]);
  });
});
