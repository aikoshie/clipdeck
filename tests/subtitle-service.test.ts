import { describe, it, expect } from 'vitest';
import {
  collectMergedSubtitles,
  collectSegmentLocalSubtitles,
  generateAssContent,
  generateSrtContent,
  parseSrtContent,
} from '../electron/subtitle-service';
import { buildSingleSegmentArgs } from '../electron/ffmpeg-service';
import { ClipSegment, SubtitleCue } from '../shared/types';

describe('subtitle-service', () => {
  it('parses standard SRT content with Traditional Chinese and multi-line cues', () => {
    const srt = [
      '1',
      '00:00:01,500 --> 00:00:04,200',
      '第一句字幕',
      '第二行內容',
      '',
      '2',
      '00:01:10,000 --> 00:01:12,500',
      '台北出發！',
      '',
    ].join('\n');

    const cues = parseSrtContent(srt);
    expect(cues).toHaveLength(2);
    expect(cues[0].start).toBeCloseTo(1.5, 3);
    expect(cues[0].end).toBeCloseTo(4.2, 3);
    expect(cues[0].text).toBe('第一句字幕\n第二行內容');
    expect(cues[1].start).toBeCloseTo(70, 3);
    expect(cues[1].text).toBe('台北出發！');
  });

  it('remaps segment-level subtitleText and overlapping timed cues to local segment time', () => {
    const seg: ClipSegment = {
      id: 's1',
      start: 10,
      end: 20,
      keep: true,
      label: '片段 1',
      subtitleText: '片段一標題',
    };

    const cues: SubtitleCue[] = [
      { id: 'c1', start: 2, end: 8, text: '範圍外' },
      { id: 'c2', start: 8, end: 13, text: '部分重疊前段' },
      { id: 'c3', start: 15, end: 18, text: '完整落在片段內' },
    ];

    const local = collectSegmentLocalSubtitles(seg, cues);
    expect(local).toEqual([
      { start: 0, end: 10, text: '片段一標題' },
      { start: 0, end: 3, text: '部分重疊前段' },
      { start: 5, end: 8, text: '完整落在片段內' },
    ]);
  });

  it('remaps multiple merged segments into sequential SRT timestamps', () => {
    const segs: ClipSegment[] = [
      { id: 's1', start: 10, end: 15, keep: true, label: '#1', subtitleText: '第一段' },
      { id: 's2', start: 30, end: 36, keep: true, label: '#2', subtitleText: '第二段' },
    ];

    const merged = collectMergedSubtitles(segs, []);
    expect(merged).toEqual([
      { start: 0, end: 5, text: '第一段' },
      { start: 5, end: 11, text: '第二段' },
    ]);

    const srt = generateSrtContent(merged);
    expect(srt).toContain('00:00:00,000 --> 00:00:05,000\n第一段');
    expect(srt).toContain('00:00:05,000 --> 00:00:11,000\n第二段');
  });

  it('generates platform-aware ASS content with chosen font family, custom font, bold, and numeric size', () => {
    const assMac = generateAssContent(
      [{ start: 0, end: 3.5, text: '測試\n換行' }],
      { fontSizePx: 64, fontPreset: 'kai', bold: true, position: 'top' },
      1080,
      1920,
      'darwin'
    );
    expect(assMac).toContain('PlayResX: 1080');
    expect(assMac).toContain('PlayResY: 1920');
    expect(assMac).toContain('Style: Default,Kaiti TC,64,');
    expect(assMac).toContain(',8,'); // top alignment
    expect(assMac).toContain('測試\\N換行');

    const assWin = generateAssContent(
      [{ start: 0, end: 2, text: 'Windows 字幕' }],
      { fontSizePx: 48, fontPreset: 'serif', bold: false, position: 'bottom' },
      1920,
      1080,
      'win32'
    );
    expect(assWin).toContain('Style: Default,PMingLiU,48,');
    expect(assWin).toContain(',2,'); // bottom alignment

    const assCustom = generateAssContent(
      [{ start: 0, end: 2, text: '自訂字體' }],
      {
        fontSizePx: 72,
        fontPreset: 'hei',
        customFontName: 'GenSenRounded TW',
        bold: true,
        position: 'center',
      },
      1920,
      1080,
      'darwin'
    );
    expect(assCustom).toContain('Style: Default,GenSenRounded TW,72,');
    expect(assCustom).toContain(',5,'); // center alignment
  });

  it('forces libx264 re-encode and adds -vf ass= when assFilename is passed even in lossless mode', () => {
    const args = buildSingleSegmentArgs({
      sourcePath: '/videos/a.mp4',
      outputPath: '/videos/a_clip.mp4',
      start: 5,
      end: 15,
      audioTrackIndex: 0,
      audioOffsetMs: 0,
      qualityMode: 'lossless',
      outputFormat: 'mp4',
      assFilename: 'sub.ass',
    });

    expect(args).toContain('-vf');
    expect(args).toContain('ass=sub.ass');
    expect(args).toContain('libx264');
    expect(args).not.toContain('copy');
  });
});
