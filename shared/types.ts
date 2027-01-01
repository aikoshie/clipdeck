export type VideoExtension = 'mp4' | 'mkv';

export interface VideoFileEntry {
  id: string;
  name: string;
  path: string;
  relativeFolder: string; // '.' for root folder, or 'subfolder/nested'
  extension: VideoExtension;
  sizeBytes: number;
  modifiedMs: number;
}

export interface AudioTrackInfo {
  streamIndex: number; // global stream index in ffprobe
  audioIndex: number; // 0-based index among audio streams (0:a:<audioIndex>)
  codec: string;
  channels: number;
  channelLayout: string;
  language: string;
  title: string;
  sampleRate: number;
}

export interface VideoMetadata {
  path: string;
  duration: number; // seconds
  width: number;
  height: number;
  displayWidth: number; // accounts for rotation
  displayHeight: number;
  rotation: number;
  orientation: 'landscape' | 'portrait' | 'square';
  fps: number;
  videoCodec: string;
  audioTracks: AudioTrackInfo[];
  sizeBytes: number;
  needsVideoRemux: boolean; // true for MKV or non-web codecs
}

export interface ClipSegment {
  id: string;
  start: number; // A point in seconds
  end: number; // B point in seconds
  keep: boolean; // true = 保留, false = 刪除/略過
  label: string;
  subtitleText?: string; // 該片段專屬標題/字幕（整段顯示）
}

export interface SubtitleCue {
  id: string;
  start: number; // original video timestamp in seconds
  end: number; // original video timestamp in seconds
  text: string;
}

export type SubtitleFontPreset = 'hei' | 'serif' | 'kai' | 'round';
export type SubtitlePosition = 'bottom' | 'center' | 'top';

export interface SubtitleStyle {
  fontSizePx: number; // 20..96 (scaled relative to 1080p short edge)
  fontPreset: SubtitleFontPreset;
  customFontName?: string; // optional system font name override
  bold: boolean;
  position: SubtitlePosition;
}

export type ExportQualityMode = 'accurate' | 'lossless';
export type ExportOutputFormat = 'mp4' | 'mkv';
export type ExportMultiMode = 'merge' | 'separate';

export interface ExportRequest {
  sourcePath: string;
  outputDir: string;
  baseName: string; // desired new file base name (never overwrites original)
  segments: ClipSegment[]; // only keep=true segments will be exported
  audioTrackIndex: number; // 0-based audio stream index, -1 if video has no audio
  audioOffsetMs: number; // negative = audio earlier (提前), positive = audio later (延後)
  qualityMode: ExportQualityMode;
  outputFormat: ExportOutputFormat;
  multiMode: ExportMultiMode;
  subtitles?: SubtitleCue[];
  subtitleStyle?: SubtitleStyle;
  burnSubtitles?: boolean; // true = 燒錄硬字幕進畫面
  exportSrt?: boolean; // true = 順便另存 .srt 字幕檔
  displayWidth?: number;
  displayHeight?: number;
}

export interface ExportProgress {
  percent: number; // 0..100
  stage: string;
  currentTimeSec: number;
  totalTimeSec: number;
}

export interface ExportResult {
  success: boolean;
  outputPaths: string[];
  error?: string;
  cancelled?: boolean;
}

export interface PreviewSession {
  videoUrl: string;
  audioUrlBase: string; // append &track=<idx> to stream an audio track
  hasNativeAudio: boolean;
  remuxed: boolean;
}

export interface NormalizedRect {
  x: number; // 0..1
  y: number; // 0..1
  width: number; // 0..1
  height: number; // 0..1
}

export type AutoDetectMode = 'disappeared' | 'appeared';

export interface AutoDetectRequest {
  sourcePath: string;
  duration: number;
  roi: NormalizedRect;
  referenceTimeSec: number; // timestamp of the frame where the overlay is visible
  mode: AutoDetectMode;
  sensitivity: number; // 0.35..0.85 (similarity threshold below which overlay is considered disappeared)
  minDurationSec: number; // default 5
  paddingSec: number; // default 1
  mergeGapSec?: number; // default 2
}

export interface AutoDetectProgress {
  percent: number; // 0..100
  scannedSec: number;
  totalSec: number;
}

export interface AutoDetectResult {
  success: boolean;
  segments: Array<{ start: number; end: number }>;
  error?: string;
  cancelled?: boolean;
}

export interface ClipDeckAPI {
  selectFolder: () => Promise<string | null>;
  selectOutputFolder: (defaultPath?: string) => Promise<string | null>;
  importSrtFile: () => Promise<{ filePath: string; cues: SubtitleCue[] } | null>;
  scanFolder: (folderPath: string) => Promise<VideoFileEntry[]>;
  probeVideo: (filePath: string) => Promise<VideoMetadata>;
  preparePreview: (filePath: string) => Promise<PreviewSession>;
  suggestOutputName: (sourcePath: string, outputDir: string, ext: ExportOutputFormat) => Promise<string>;
  exportClips: (req: ExportRequest) => Promise<ExportResult>;
  cancelExport: () => Promise<void>;
  autoDetectSegments: (req: AutoDetectRequest) => Promise<AutoDetectResult>;
  cancelAutoDetect: () => Promise<void>;
  revealInFolder: (filePath: string) => Promise<void>;
  getInitialFile: () => Promise<string | null>;
  onOpenExternalFile: (callback: (filePath: string) => void) => () => void;
  onExportProgress: (callback: (progress: ExportProgress) => void) => () => void;
  onAutoDetectProgress: (callback: (progress: AutoDetectProgress) => void) => () => void;
}
