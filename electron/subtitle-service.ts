import { ClipSegment, SubtitleCue, SubtitleFontPreset, SubtitleStyle } from '../shared/types';

export interface LocalSubtitleEntry {
  start: number; // relative to clipped segment/output start (seconds)
  end: number;
  text: string;
}

function parseSrtTimestamp(raw: string): number | null {
  const match = raw.trim().match(/^(\d{1,2}):(\d{2}):(\d{2})[,.](\d{1,3})$/);
  if (!match) return null;
  const hrs = Number(match[1]);
  const mins = Number(match[2]);
  const secs = Number(match[3]);
  const ms = Number(match[4].padEnd(3, '0'));
  return hrs * 3600 + mins * 60 + secs + ms / 1000;
}

/**
 * Parses standard .srt file text into SubtitleCue[].
 */
export function parseSrtContent(content: string): SubtitleCue[] {
  const normalized = content.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const blocks = normalized.split(/\n{2,}/);
  const cues: SubtitleCue[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i]
      .split('\n')
      .map((l) => l.trimEnd())
      .filter((l) => l.trim().length > 0);
    if (lines.length < 2) continue;

    // First line may be numeric index, or directly the timestamp line
    let timeLineIdx = 0;
    if (!lines[0].includes('-->') && lines[1]?.includes('-->')) {
      timeLineIdx = 1;
    }
    const timeLine = lines[timeLineIdx];
    if (!timeLine || !timeLine.includes('-->')) continue;

    const [rawStart, rawEnd] = timeLine.split('-->');
    const start = parseSrtTimestamp(rawStart || '');
    const end = parseSrtTimestamp((rawEnd || '').trim().split(/\s+/)[0] || '');
    if (start === null || end === null || end <= start) continue;

    const text = lines
      .slice(timeLineIdx + 1)
      .join('\n')
      .trim();
    if (!text) continue;

    cues.push({
      id: `srt-${i}-${Math.round(start * 1000)}`,
      start,
      end,
      text,
    });
  }

  cues.sort((a, b) => a.start - b.start);
  return cues;
}

/**
 * Collects all subtitles (both segment-level subtitleText and overlapping timed cues)
 * remapped to a single clipped segment's local timeline [0, segmentDuration].
 */
export function collectSegmentLocalSubtitles(
  segment: ClipSegment,
  timedCues: SubtitleCue[]
): LocalSubtitleEntry[] {
  const segDuration = Math.max(0, segment.end - segment.start);
  if (segDuration <= 0.01) return [];

  const entries: LocalSubtitleEntry[] = [];

  const segText = segment.subtitleText?.trim();
  if (segText) {
    entries.push({
      start: 0,
      end: segDuration,
      text: segText,
    });
  }

  for (const cue of timedCues) {
    const text = cue.text.trim();
    if (!text) continue;
    const overlapStart = Math.max(segment.start, cue.start);
    const overlapEnd = Math.min(segment.end, cue.end);
    if (overlapEnd - overlapStart >= 0.05) {
      entries.push({
        start: overlapStart - segment.start,
        end: overlapEnd - segment.start,
        text,
      });
    }
  }

  entries.sort((a, b) => a.start - b.start);
  return entries;
}

/**
 * Collects remapped subtitles for multiple merged segments in sequential order.
 */
export function collectMergedSubtitles(
  keptSegments: ClipSegment[],
  timedCues: SubtitleCue[]
): LocalSubtitleEntry[] {
  const all: LocalSubtitleEntry[] = [];
  let offset = 0;

  for (const seg of keptSegments) {
    const local = collectSegmentLocalSubtitles(seg, timedCues);
    for (const item of local) {
      all.push({
        start: item.start + offset,
        end: item.end + offset,
        text: item.text,
      });
    }
    offset += Math.max(0, seg.end - seg.start);
  }

  return all;
}

function formatSrtTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const totalMs = Math.round(safe * 1000);
  const ms = totalMs % 1000;
  const totalSecs = Math.floor(totalMs / 1000);
  const secs = totalSecs % 60;
  const mins = Math.floor(totalSecs / 60) % 60;
  const hrs = Math.floor(totalSecs / 3600);
  return (
    `${String(hrs).padStart(2, '0')}:` +
    `${String(mins).padStart(2, '0')}:` +
    `${String(secs).padStart(2, '0')},` +
    `${String(ms).padStart(3, '0')}`
  );
}

export function generateSrtContent(entries: LocalSubtitleEntry[]): string {
  return entries
    .map(
      (entry, idx) =>
        `${idx + 1}\n${formatSrtTime(entry.start)} --> ${formatSrtTime(entry.end)}\n${entry.text.trim()}\n`
    )
    .join('\n');
}

function formatAssTime(seconds: number): string {
  const safe = Math.max(0, seconds);
  const totalCs = Math.round(safe * 100);
  const cs = totalCs % 100;
  const totalSecs = Math.floor(totalCs / 100);
  const secs = totalSecs % 60;
  const mins = Math.floor(totalSecs / 60) % 60;
  const hrs = Math.floor(totalSecs / 3600);
  return (
    `${hrs}:` +
    `${String(mins).padStart(2, '0')}:` +
    `${String(secs).padStart(2, '0')}.` +
    `${String(cs).padStart(2, '0')}`
  );
}

function escapeAssText(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/\{/g, '\\{')
    .replace(/\}/g, '\\}')
    .replace(/\r?\n/g, '\\N');
}

export function resolveAssFontName(
  preset: SubtitleFontPreset,
  customFontName?: string,
  platform: NodeJS.Platform = process.platform
): string {
  const custom = customFontName?.trim();
  if (custom) {
    // Strip commas so ASS Style field columns are never broken
    return custom.replace(/,/g, '');
  }

  if (platform === 'darwin') {
    switch (preset) {
      case 'serif':
        return 'Songti TC';
      case 'kai':
        return 'Kaiti TC';
      case 'round':
        return 'Yuanti TC';
      case 'hei':
      default:
        return 'PingFang TC';
    }
  }

  if (platform === 'win32') {
    switch (preset) {
      case 'serif':
        return 'PMingLiU';
      case 'kai':
        return 'DFKai-SB';
      case 'round':
        return 'Microsoft JhengHei UI';
      case 'hei':
      default:
        return 'Microsoft JhengHei';
    }
  }

  switch (preset) {
    case 'serif':
      return 'Noto Serif CJK TC';
    case 'kai':
      return 'AR PL UKai TW';
    case 'round':
      return 'Noto Sans CJK TC';
    case 'hei':
    default:
      return 'Noto Sans CJK TC';
  }
}

/**
 * Generates an ASS subtitle file tuned for crisp Traditional Chinese rendering
 * across both landscape (16:9) and portrait (9:16) videos.
 */
export function generateAssContent(
  entries: LocalSubtitleEntry[],
  style: SubtitleStyle = {
    fontSizePx: 48,
    fontPreset: 'hei',
    bold: true,
    position: 'bottom',
  },
  displayWidth = 1920,
  displayHeight = 1080,
  platform: NodeJS.Platform = process.platform
): string {
  const playResX = Math.max(320, Math.round(displayWidth || 1920));
  const playResY = Math.max(320, Math.round(displayHeight || 1080));
  const minSide = Math.min(playResX, playResY);

  // Scale user's chosen fontSizePx (defined on a 1080p short-edge baseline) to actual video resolution
  const basePx = Math.max(16, Math.min(120, Number(style.fontSizePx) || 48));
  const fontSize = Math.max(18, Math.round((basePx / 1080) * minSide));
  const outline = Math.max(2, Math.round(fontSize * 0.07));
  const marginV = Math.max(28, Math.round(playResY * 0.06));
  const marginLR = Math.max(24, Math.round(playResX * 0.05));
  const alignment = style.position === 'top' ? 8 : style.position === 'center' ? 5 : 2;
  const boldFlag = style.bold === false ? 0 : 1;
  const fontName = resolveAssFontName(style.fontPreset, style.customFontName, platform);

  const header = [
    '[Script Info]',
    'ScriptType: v4.00+',
    `PlayResX: ${playResX}`,
    `PlayResY: ${playResY}`,
    'WrapStyle: 0',
    'ScaledBorderAndShadow: yes',
    '',
    '[V4+ Styles]',
    'Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding',
    `Style: Default,${fontName},${fontSize},&H00FFFFFF,&H000000FF,&H00000000,&H96000000,${boldFlag},0,0,0,100,100,0,0,1,${outline},1,${alignment},${marginLR},${marginLR},${marginV},1`,
    '',
    '[Events]',
    'Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text',
  ];

  const events = entries.map(
    (entry) =>
      `Dialogue: 0,${formatAssTime(entry.start)},${formatAssTime(entry.end)},Default,,0,0,0,,${escapeAssText(entry.text)}`
  );

  return [...header, ...events, ''].join('\n');
}
