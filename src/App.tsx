import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Captions,
  Film,
  ListVideo,
  Loader2,
  Monitor,
  ScanSearch,
  Smartphone,
  Square as SquareIcon,
} from 'lucide-react';
import {
  AutoDetectMode,
  AutoDetectProgress,
  AutoDetectResult,
  ClipSegment,
  ExportMultiMode,
  ExportOutputFormat,
  ExportProgress,
  ExportQualityMode,
  ExportResult,
  NormalizedRect,
  PreviewSession,
  SubtitleCue,
  SubtitleStyle,
  VideoFileEntry,
  VideoMetadata,
} from '@shared/types';
import { Sidebar } from './components/Sidebar';
import { Timeline } from './components/Timeline';
import { TransportBar } from './components/TransportBar';
import { AudioSyncPanel } from './components/AudioSyncPanel';
import { SegmentList } from './components/SegmentList';
import { SubtitlePanel } from './components/SubtitlePanel';
import { AutoDetectPanel } from './components/AutoDetectPanel';
import { RoiOverlay } from './components/RoiOverlay';
import { ExportPanel } from './components/ExportPanel';
import { clamp } from './utils/time';

type PlaybackMode = 'normal' | 'ab' | 'single-segment' | 'sequence';
type RightWorkbenchTab = 'segments' | 'subtitles' | 'detect';

function dirnameOf(filePath: string): string {
  const idx = Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\'));
  return idx >= 0 ? filePath.slice(0, idx) : '';
}

export const App: React.FC = () => {
  // Folder & file state
  const [rootFolder, setRootFolder] = useState<string | null>(null);
  const [files, setFiles] = useState<VideoFileEntry[]>([]);
  const [scanning, setScanning] = useState(false);
  const [selectedFile, setSelectedFile] = useState<VideoFileEntry | null>(null);

  // Active video state
  const [metadata, setMetadata] = useState<VideoMetadata | null>(null);
  const [preview, setPreview] = useState<PreviewSession | null>(null);
  const [loadingVideo, setLoadingVideo] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);

  // Playback & timeline state
  const videoRef = useRef<HTMLVideoElement>(null);
  const audioRef = useRef<HTMLAudioElement>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [muted, setMuted] = useState(false);

  // A/B & multi-segment state
  const [pointA, setPointA] = useState(0);
  const [pointB, setPointB] = useState(0);
  const [segments, setSegments] = useState<ClipSegment[]>([]);
  const [playbackMode, setPlaybackMode] = useState<PlaybackMode>('normal');
  const [activePreviewSegmentId, setActivePreviewSegmentId] = useState<string | null>(null);
  const sequenceIndexRef = useRef<number>(0);

  // Subtitle state
  const [rightTab, setRightTab] = useState<RightWorkbenchTab>('segments');
  const [subtitleCues, setSubtitleCues] = useState<SubtitleCue[]>([]);
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>({
    fontSizePx: 48,
    fontPreset: 'hei',
    customFontName: '',
    bold: true,
    position: 'bottom',
  });
  const [burnSubtitles, setBurnSubtitles] = useState(true);
  const [exportSrt, setExportSrt] = useState(false);

  // Auto-detect (ROI overlay) state
  const [selectingRoi, setSelectingRoi] = useState(false);
  const [roi, setRoi] = useState<NormalizedRect | null>(null);
  const [roiRefTime, setRoiRefTime] = useState<number | null>(null);
  const [detectMode, setDetectMode] = useState<AutoDetectMode>('disappeared');
  const [detectMinDuration, setDetectMinDuration] = useState(5);
  const [detectPadding, setDetectPadding] = useState(1);
  const [detectSensitivity, setDetectSensitivity] = useState(0.65);
  const [detectScanning, setDetectScanning] = useState(false);
  const [detectProgress, setDetectProgress] = useState<AutoDetectProgress | null>(null);
  const [detectResult, setDetectResult] = useState<AutoDetectResult | null>(null);

  // Audio track & A/V sync state
  const [selectedTrackIndex, setSelectedTrackIndex] = useState(0);
  const [audioOffsetMs, setAudioOffsetMs] = useState(0);

  // Export state
  const [outputDir, setOutputDir] = useState('');
  const [baseName, setBaseName] = useState('');
  const [qualityMode, setQualityMode] = useState<ExportQualityMode>('accurate');
  const [outputFormat, setOutputFormat] = useState<ExportOutputFormat>('mp4');
  const [multiMode, setMultiMode] = useState<ExportMultiMode>('merge');
  const [exporting, setExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState<ExportProgress | null>(null);
  const [lastExportResult, setLastExportResult] = useState<ExportResult | null>(null);

  const keptSegments = useMemo(() => segments.filter((s) => s.keep), [segments]);

  const hasAnySubtitles = useMemo(() => {
    const hasSegSub = segments.some((s) => s.keep && Boolean(s.subtitleText?.trim()));
    const hasTimedSub = subtitleCues.some((c) => Boolean(c.text.trim()));
    return hasSegSub || hasTimedSub;
  }, [segments, subtitleCues]);

  // Live preview subtitle lines at currentTime
  const activeSubtitleLines = useMemo(() => {
    const lines: string[] = [];
    for (const seg of keptSegments) {
      const txt = seg.subtitleText?.trim();
      if (txt && currentTime >= seg.start && currentTime <= seg.end) {
        lines.push(txt);
      }
    }
    for (const cue of subtitleCues) {
      const txt = cue.text.trim();
      if (txt && currentTime >= cue.start && currentTime <= cue.end) {
        lines.push(txt);
      }
    }
    return lines;
  }, [keptSegments, subtitleCues, currentTime]);

  const hasAudio = (metadata?.audioTracks.length ?? 0) > 0;
  const useExternalAudio = Boolean(
    preview &&
      hasAudio &&
      (!preview.hasNativeAudio || selectedTrackIndex > 0 || audioOffsetMs !== 0)
  );

  const externalAudioUrl = useMemo(() => {
    if (!preview || !useExternalAudio) return '';
    return `${preview.audioUrlBase}&track=${selectedTrackIndex}`;
  }, [preview, useExternalAudio, selectedTrackIndex]);

  // Listen for export & auto-detect progress events from Electron main process
  useEffect(() => {
    if (!window.clipdeck) return;
    const unsubExport = window.clipdeck.onExportProgress((progress) => {
      setExportProgress(progress);
    });
    const unsubDetect = window.clipdeck.onAutoDetectProgress((progress) => {
      setDetectProgress(progress);
    });
    return () => {
      unsubExport();
      unsubDetect();
    };
  }, []);

  // Sync volume & mute to video / external audio
  useEffect(() => {
    const v = videoRef.current;
    const a = audioRef.current;
    if (v) {
      v.muted = useExternalAudio ? true : muted;
      v.volume = volume;
      v.playbackRate = playbackRate;
    }
    if (a) {
      a.muted = muted;
      a.volume = volume;
      a.playbackRate = playbackRate;
    }
  }, [useExternalAudio, muted, volume, playbackRate]);

  // Helper to sync external audio clock to video clock + audioOffsetMs
  const syncExternalAudio = useCallback(
    (forceSeek = false) => {
      const v = videoRef.current;
      const a = audioRef.current;
      if (!v || !a) return;

      if (!useExternalAudio) {
        if (!a.paused) a.pause();
        return;
      }

      const targetAudioTime = v.currentTime - audioOffsetMs / 1000;
      if (targetAudioTime < 0) {
        if (!a.paused) a.pause();
        if (a.currentTime !== 0) a.currentTime = 0;
        return;
      }

      const drift = Math.abs(a.currentTime - targetAudioTime);
      if (forceSeek || drift > 0.08) {
        try {
          a.currentTime = targetAudioTime;
        } catch {
          // Audio element may not be ready yet
        }
      }

      if (!v.paused && a.paused && a.readyState >= 2) {
        a.play().catch(() => undefined);
      } else if (v.paused && !a.paused) {
        a.pause();
      }
    },
    [useExternalAudio, audioOffsetMs]
  );

  // Immediately re-sync audio when offset or track changes
  useEffect(() => {
    syncExternalAudio(true);
  }, [audioOffsetMs, selectedTrackIndex, useExternalAudio, syncExternalAudio]);

  // Folder scanning
  const scanFolderPath = useCallback(async (folderPath: string) => {
    if (!window.clipdeck) return;
    setScanning(true);
    try {
      const scanned = await window.clipdeck.scanFolder(folderPath);
      setFiles(scanned);
    } finally {
      setScanning(false);
    }
  }, []);

  const handleSelectFolder = useCallback(async () => {
    if (!window.clipdeck) return;
    const folder = await window.clipdeck.selectFolder();
    if (!folder) return;
    setRootFolder(folder);
    await scanFolderPath(folder);
  }, [scanFolderPath]);

  const handleRefreshFolder = useCallback(() => {
    if (rootFolder) {
      scanFolderPath(rootFolder);
    }
  }, [rootFolder, scanFolderPath]);

  // Load selected video
  const handleSelectFile = useCallback(async (file: VideoFileEntry) => {
    if (!window.clipdeck) return;
    setSelectedFile(file);
    setLoadingVideo(true);
    setVideoError(null);
    setIsPlaying(false);
    setPlaybackMode('normal');
    setActivePreviewSegmentId(null);
    setSegments([]);
    setSubtitleCues([]);
    setSelectingRoi(false);
    setRoi(null);
    setRoiRefTime(null);
    setDetectResult(null);
    setDetectProgress(null);
    setAudioOffsetMs(0);
    setSelectedTrackIndex(0);
    setLastExportResult(null);
    setExportProgress(null);

    try {
      const [meta, session] = await Promise.all([
        window.clipdeck.probeVideo(file.path),
        window.clipdeck.preparePreview(file.path),
      ]);
      setMetadata(meta);
      setPreview(session);
      setDuration(meta.duration);
      setCurrentTime(0);
      setPointA(0);
      setPointB(meta.duration);

      const dir = dirnameOf(file.path);
      const ext: ExportOutputFormat = file.extension === 'mkv' ? 'mkv' : 'mp4';
      setOutputDir(dir);
      setOutputFormat(ext);
      const suggested = await window.clipdeck.suggestOutputName(file.path, dir, ext);
      setBaseName(suggested);
    } catch (err: any) {
      setVideoError(err?.message || '無法讀取此影片檔案');
      setMetadata(null);
      setPreview(null);
    } finally {
      setLoadingVideo(false);
    }
  }, []);

  // Handle video opened externally from macOS Finder / Windows Explorer (default player launch)
  const handleOpenExternalFile = useCallback(
    async (filePath: string) => {
      if (!window.clipdeck || !filePath) return;
      const folder = dirnameOf(filePath);
      if (folder) {
        setRootFolder(folder);
        setScanning(true);
        try {
          const scanned = await window.clipdeck.scanFolder(folder);
          setFiles(scanned);
          const matched = scanned.find((f) => f.path === filePath);
          if (matched) {
            await handleSelectFile(matched);
            return;
          }
        } finally {
          setScanning(false);
        }
      }

      // Fallback if file wasn't in scanned list
      const name = filePath.slice(Math.max(filePath.lastIndexOf('/'), filePath.lastIndexOf('\\')) + 1);
      const ext = name.toLowerCase().endsWith('.mkv') ? 'mkv' : 'mp4';
      await handleSelectFile({
        id: filePath,
        name,
        path: filePath,
        relativeFolder: '.',
        extension: ext,
        sizeBytes: 0,
        modifiedMs: Date.now(),
      });
    },
    [handleSelectFile]
  );

  useEffect(() => {
    if (!window.clipdeck) return;
    let active = true;
    window.clipdeck.getInitialFile().then((initialPath) => {
      if (active && initialPath) {
        handleOpenExternalFile(initialPath);
      }
    });
    const unsubscribe = window.clipdeck.onOpenExternalFile((filePath) => {
      handleOpenExternalFile(filePath);
    });
    return () => {
      active = false;
      unsubscribe();
    };
  }, [handleOpenExternalFile]);

  // Seek helper
  const seekTo = useCallback(
    (time: number) => {
      const v = videoRef.current;
      if (!v) return;
      const clamped = clamp(time, 0, Math.max(0, duration));
      v.currentTime = clamped;
      setCurrentTime(clamped);
      syncExternalAudio(true);
    },
    [duration, syncExternalAudio]
  );

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v || !preview) return;
    if (v.paused) {
      setPlaybackMode('normal');
      setActivePreviewSegmentId(null);
      v.play().catch(() => undefined);
    } else {
      v.pause();
      setPlaybackMode('normal');
      setActivePreviewSegmentId(null);
    }
  }, [preview]);

  const stepSeconds = useCallback(
    (delta: number) => {
      const v = videoRef.current;
      if (!v) return;
      v.pause();
      setPlaybackMode('normal');
      setActivePreviewSegmentId(null);
      seekTo(v.currentTime + delta);
    },
    [seekTo]
  );

  const handleSetA = useCallback(() => {
    const t = videoRef.current?.currentTime ?? currentTime;
    const nextA = clamp(t, 0, Math.max(0, duration - 0.1));
    setPointA(nextA);
    if (pointB <= nextA + 0.05) {
      setPointB(clamp(duration, nextA + 0.1, duration));
    }
  }, [currentTime, duration, pointB]);

  const handleSetB = useCallback(() => {
    const t = videoRef.current?.currentTime ?? currentTime;
    const nextB = clamp(t, 0.1, duration);
    setPointB(nextB);
    if (pointA >= nextB - 0.05) {
      setPointA(0);
    }
  }, [currentTime, duration, pointA]);

  const handlePlayAB = useCallback(() => {
    const v = videoRef.current;
    if (!v || !preview) return;

    if (playbackMode === 'ab' && !v.paused) {
      v.pause();
      setPlaybackMode('normal');
      return;
    }

    setActivePreviewSegmentId(null);
    setPlaybackMode('ab');
    v.currentTime = pointA;
    setCurrentTime(pointA);
    syncExternalAudio(true);
    v.play().catch(() => undefined);
  }, [preview, playbackMode, pointA, syncExternalAudio]);

  const handleAddSegment = useCallback(() => {
    if (pointB <= pointA + 0.05) return;
    const newSeg: ClipSegment = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      start: pointA,
      end: pointB,
      keep: true,
      label: `片段 ${segments.length + 1}`,
    };
    setSegments((prev) => [...prev, newSeg]);
  }, [pointA, pointB, segments.length]);

  const handlePlaySegment = useCallback(
    (seg: ClipSegment) => {
      const v = videoRef.current;
      if (!v || !preview) return;
      setPlaybackMode('single-segment');
      setActivePreviewSegmentId(seg.id);
      v.currentTime = seg.start;
      setCurrentTime(seg.start);
      syncExternalAudio(true);
      v.play().catch(() => undefined);
    },
    [preview, syncExternalAudio]
  );

  const handleToggleSequencePreview = useCallback(() => {
    const v = videoRef.current;
    if (!v || !preview) return;

    if (playbackMode === 'sequence' && !v.paused) {
      v.pause();
      setPlaybackMode('normal');
      setActivePreviewSegmentId(null);
      return;
    }

    if (keptSegments.length === 0) return;
    sequenceIndexRef.current = 0;
    const first = keptSegments[0];
    setPlaybackMode('sequence');
    setActivePreviewSegmentId(first.id);
    v.currentTime = first.start;
    setCurrentTime(first.start);
    syncExternalAudio(true);
    v.play().catch(() => undefined);
  }, [preview, playbackMode, keptSegments, syncExternalAudio]);

  // High-precision playback loop for A→B stop, sequential multi-segment jump, and audio sync
  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      const v = videoRef.current;
      if (v && !v.paused) {
        const now = v.currentTime;
        setCurrentTime(now);
        syncExternalAudio(false);

        if (playbackMode === 'ab') {
          if (now >= pointB) {
            v.pause();
            v.currentTime = pointB;
            setCurrentTime(pointB);
            setPlaybackMode('normal');
            syncExternalAudio(true);
          }
        } else if (playbackMode === 'single-segment' && activePreviewSegmentId) {
          const seg = segments.find((s) => s.id === activePreviewSegmentId);
          if (seg && now >= seg.end) {
            v.pause();
            v.currentTime = seg.end;
            setCurrentTime(seg.end);
            setPlaybackMode('normal');
            setActivePreviewSegmentId(null);
            syncExternalAudio(true);
          }
        } else if (playbackMode === 'sequence') {
          const idx = sequenceIndexRef.current;
          const currentSeg = keptSegments[idx];
          if (!currentSeg) {
            v.pause();
            setPlaybackMode('normal');
            setActivePreviewSegmentId(null);
          } else if (now >= currentSeg.end) {
            const nextIdx = idx + 1;
            if (nextIdx < keptSegments.length) {
              const nextSeg = keptSegments[nextIdx];
              sequenceIndexRef.current = nextIdx;
              setActivePreviewSegmentId(nextSeg.id);
              v.currentTime = nextSeg.start;
              setCurrentTime(nextSeg.start);
              syncExternalAudio(true);
            } else {
              v.pause();
              setPlaybackMode('normal');
              setActivePreviewSegmentId(null);
              syncExternalAudio(true);
            }
          }
        }
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [
    playbackMode,
    pointB,
    segments,
    keptSegments,
    activePreviewSegmentId,
    syncExternalAudio,
  ]);

  // Keyboard shortcuts (ignored when typing in inputs)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) {
        return;
      }
      if (!preview) return;

      if (e.code === 'Space') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'i' || e.key === 'I') {
        e.preventDefault();
        handleSetA();
      } else if (e.key === 'o' || e.key === 'O') {
        e.preventDefault();
        handleSetB();
      } else if (e.key === 'p' || e.key === 'P') {
        e.preventDefault();
        handlePlayAB();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        handleAddSegment();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        stepSeconds(e.shiftKey ? -5 : -1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        stepSeconds(e.shiftKey ? 5 : 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [preview, togglePlay, handleSetA, handleSetB, handlePlayAB, handleAddSegment, stepSeconds]);

  // Subtitle handlers
  const handleAddCueFromAB = useCallback(() => {
    if (pointB <= pointA + 0.05) return;
    const newCue: SubtitleCue = {
      id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      start: pointA,
      end: pointB,
      text: '',
    };
    setSubtitleCues((prev) => [...prev, newCue].sort((a, b) => a.start - b.start));
  }, [pointA, pointB]);

  const handleAddCueAtCurrent = useCallback(() => {
    const start = clamp(currentTime, 0, Math.max(0, duration - 0.2));
    const end = clamp(start + 3, start + 0.2, Math.max(start + 0.2, duration));
    const newCue: SubtitleCue = {
      id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      start,
      end,
      text: '',
    };
    setSubtitleCues((prev) => [...prev, newCue].sort((a, b) => a.start - b.start));
  }, [currentTime, duration]);

  const handleImportSrt = useCallback(async () => {
    if (!window.clipdeck) return;
    const res = await window.clipdeck.importSrtFile();
    if (!res || res.cues.length === 0) return;
    setSubtitleCues((prev) => [...prev, ...res.cues].sort((a, b) => a.start - b.start));
  }, []);

  const handleUpdateCue = useCallback((id: string, patch: Partial<SubtitleCue>) => {
    setSubtitleCues((prev) =>
      prev
        .map((c) => (c.id === id ? { ...c, ...patch } : c))
        .sort((a, b) => a.start - b.start)
    );
  }, []);

  const handleRemoveCue = useCallback((id: string) => {
    setSubtitleCues((prev) => prev.filter((c) => c.id !== id));
  }, []);

  // Auto-detect ROI handlers
  const handleToggleSelectRoi = useCallback(() => {
    setSelectingRoi((prev) => {
      const next = !prev;
      if (next && videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
      return next;
    });
  }, []);

  const handleFinishSelectRoi = useCallback(
    (rect: NormalizedRect) => {
      const refTime = videoRef.current?.currentTime ?? currentTime;
      setRoi(rect);
      setRoiRefTime(refTime);
      setSelectingRoi(false);
      setDetectResult(null);
    },
    [currentTime]
  );

  const handleStartAutoDetect = useCallback(async () => {
    if (!window.clipdeck || !selectedFile || !metadata || !roi) return;
    setDetectScanning(true);
    setDetectResult(null);
    setDetectProgress({ percent: 0, scannedSec: 0, totalSec: metadata.duration });

    try {
      const res = await window.clipdeck.autoDetectSegments({
        sourcePath: selectedFile.path,
        duration: metadata.duration,
        roi,
        referenceTimeSec: roiRefTime ?? currentTime,
        mode: detectMode,
        sensitivity: detectSensitivity,
        minDurationSec: detectMinDuration,
        paddingSec: detectPadding,
      });
      setDetectResult(res);

      if (res.success && res.segments.length > 0) {
        const now = Date.now();
        const detectedClips: ClipSegment[] = res.segments.map((seg, idx) => ({
          id: `detect-${now}-${idx}`,
          start: seg.start,
          end: seg.end,
          keep: true,
          label: `自動偵測 #${idx + 1}`,
        }));
        setSegments((prev) => [...prev, ...detectedClips]);
      }
    } finally {
      setDetectScanning(false);
    }
  }, [
    selectedFile,
    metadata,
    roi,
    roiRefTime,
    currentTime,
    detectMode,
    detectSensitivity,
    detectMinDuration,
    detectPadding,
  ]);

  const handleCancelAutoDetect = useCallback(() => {
    window.clipdeck?.cancelAutoDetect();
  }, []);

  // Export handler
  const handlePickOutputDir = useCallback(async () => {
    if (!window.clipdeck) return;
    const picked = await window.clipdeck.selectOutputFolder(outputDir || undefined);
    if (picked) setOutputDir(picked);
  }, [outputDir]);

  const handleExport = useCallback(async () => {
    if (!window.clipdeck || !selectedFile || !metadata) return;

    // If user hasn't added any segments to the list yet, export current A→B directly
    const segmentsToExport: ClipSegment[] =
      segments.length > 0
        ? segments
        : [
            {
              id: 'current-ab',
              start: pointA,
              end: pointB,
              keep: true,
              label: 'A→B',
            },
          ];

    setExporting(true);
    setLastExportResult(null);
    setExportProgress({ percent: 0, stage: '準備匯出...', currentTimeSec: 0, totalTimeSec: 0 });

    try {
      const targetDir = outputDir || dirnameOf(selectedFile.path);
      const res = await window.clipdeck.exportClips({
        sourcePath: selectedFile.path,
        outputDir: targetDir,
        baseName: baseName || 'clip',
        segments: segmentsToExport,
        audioTrackIndex: hasAudio ? selectedTrackIndex : -1,
        audioOffsetMs,
        qualityMode,
        outputFormat,
        multiMode,
        subtitles: subtitleCues,
        subtitleStyle,
        burnSubtitles,
        exportSrt,
        displayWidth: metadata.displayWidth,
        displayHeight: metadata.displayHeight,
      });
      setLastExportResult(res);

      // Refresh suggested name & folder list if exported into scanned folder
      if (res.success) {
        const nextName = await window.clipdeck.suggestOutputName(
          selectedFile.path,
          targetDir,
          outputFormat
        );
        setBaseName(nextName);
        if (rootFolder) {
          scanFolderPath(rootFolder);
        }
      }
    } finally {
      setExporting(false);
    }
  }, [
    selectedFile,
    metadata,
    segments,
    pointA,
    pointB,
    outputDir,
    baseName,
    hasAudio,
    selectedTrackIndex,
    audioOffsetMs,
    qualityMode,
    outputFormat,
    multiMode,
    subtitleCues,
    subtitleStyle,
    burnSubtitles,
    exportSrt,
    rootFolder,
    scanFolderPath,
  ]);

  const handleCancelExport = useCallback(() => {
    window.clipdeck?.cancelExport();
  }, []);

  const handleRevealFile = useCallback((filePath: string) => {
    window.clipdeck?.revealInFolder(filePath);
  }, []);

  return (
    <div className="h-screen w-screen flex bg-surface-950 text-slate-100 overflow-hidden">
      {/* Left: Folder & Subfolder Browser */}
      <Sidebar
        rootFolder={rootFolder}
        files={files}
        selectedFile={selectedFile}
        scanning={scanning}
        onSelectFolder={handleSelectFolder}
        onRefreshFolder={handleRefreshFolder}
        onSelectFile={handleSelectFile}
      />

      {/* Center: Main Video Preview + Timeline + Direct Transport */}
      <main className="flex-1 min-w-0 flex flex-col bg-surface-950">
        {/* Top Info Strip */}
        <header className="h-11 px-4 border-b border-surface-700/80 bg-surface-900/90 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Film className="w-4 h-4 text-accent-400 shrink-0" />
            <span className="text-sm font-semibold truncate">
              {selectedFile ? selectedFile.name : 'ClipDeck 單一工作台'}
            </span>
          </div>

          {metadata && (
            <div className="flex items-center gap-2 text-[11px] shrink-0">
              <span className="px-2 py-0.5 rounded bg-surface-800 border border-surface-700 text-slate-200 flex items-center gap-1">
                {metadata.orientation === 'portrait' ? (
                  <>
                    <Smartphone className="w-3 h-3 text-pink-400" />
                    <span>直式</span>
                  </>
                ) : metadata.orientation === 'landscape' ? (
                  <>
                    <Monitor className="w-3 h-3 text-sky-400" />
                    <span>橫式</span>
                  </>
                ) : (
                  <>
                    <SquareIcon className="w-3 h-3 text-amber-400" />
                    <span>方形</span>
                  </>
                )}
                <span className="font-mono text-slate-300">
                  {metadata.displayWidth}×{metadata.displayHeight}
                </span>
              </span>
              <span className="px-2 py-0.5 rounded bg-surface-800 border border-surface-700 text-slate-300 font-mono">
                {metadata.fps} fps
              </span>
              <span className="px-2 py-0.5 rounded bg-surface-800 border border-surface-700 text-slate-300 uppercase">
                {metadata.videoCodec}
              </span>
            </div>
          )}
        </header>

        {/* Full-fit Video Stage (handles both Landscape and Portrait completely without cropping) */}
        <div className="flex-1 min-h-0 relative bg-black flex items-center justify-center p-3 overflow-hidden">
          {loadingVideo ? (
            <div className="flex flex-col items-center gap-2 text-slate-400">
              <Loader2 className="w-8 h-8 animate-spin text-accent-400" />
              <span className="text-xs">正在載入影片與音軌預覽...</span>
            </div>
          ) : videoError ? (
            <div className="max-w-md text-center p-4 rounded-xl bg-rose-950/40 border border-rose-500/40 text-rose-200 text-xs">
              {videoError}
            </div>
          ) : preview ? (
            <>
              <video
                ref={videoRef}
                src={preview.videoUrl}
                onClick={togglePlay}
                onPlay={() => {
                  setIsPlaying(true);
                  syncExternalAudio(true);
                }}
                onPause={() => {
                  setIsPlaying(false);
                  if (audioRef.current && !audioRef.current.paused) {
                    audioRef.current.pause();
                  }
                }}
                onLoadedMetadata={(e) => {
                  const vid = e.currentTarget;
                  if (Number.isFinite(vid.duration) && vid.duration > 0) {
                    setDuration(vid.duration);
                    setPointB((prev) => (prev <= 0 ? vid.duration : prev));
                  }
                }}
                className="max-w-full max-h-full w-auto h-auto object-contain cursor-pointer rounded shadow-2xl"
              />
              {/* Hidden synced audio element for MKV / alternate track / real-time A/V sync offset */}
              <audio
                ref={audioRef}
                src={externalAudioUrl || undefined}
                preload="auto"
                onCanPlay={() => syncExternalAudio(true)}
                className="hidden"
              />

              {/* Mode status badge */}
              {(playbackMode === 'ab' || playbackMode === 'sequence') && (
                <div className="absolute top-4 left-4 px-2.5 py-1 rounded-full bg-accent-600/90 text-white text-xs font-semibold shadow-lg">
                  {playbackMode === 'ab' ? '正在播放 A → B 範圍' : '正在依序預覽保留片段'}
                </div>
              )}

              {/* Interactive ROI Selection Overlay for Auto-Detect */}
              <RoiOverlay
                videoRef={videoRef}
                selecting={selectingRoi}
                visible={rightTab === 'detect' || selectingRoi}
                roi={roi}
                onFinishSelect={handleFinishSelectRoi}
              />

              {/* Live Subtitle Preview Overlay */}
              {activeSubtitleLines.length > 0 && (
                <div
                  className={`pointer-events-none absolute inset-x-6 flex flex-col items-center text-center z-10 ${
                    subtitleStyle.position === 'top'
                      ? 'top-8'
                      : subtitleStyle.position === 'center'
                        ? 'top-1/2 -translate-y-1/2'
                        : 'bottom-8'
                  }`}
                >
                  <div
                    className="px-3 py-1 rounded bg-black/55 text-white whitespace-pre-wrap leading-snug shadow-lg"
                    style={{
                      fontSize: `${Math.max(12, Math.round(subtitleStyle.fontSizePx * 0.42))}px`,
                      fontWeight: subtitleStyle.bold ? 700 : 400,
                      fontFamily: subtitleStyle.customFontName?.trim()
                        ? `"${subtitleStyle.customFontName.trim()}", "PingFang TC", "Microsoft JhengHei", sans-serif`
                        : subtitleStyle.fontPreset === 'serif'
                          ? '"Songti TC", "PMingLiU", "Noto Serif TC", serif'
                          : subtitleStyle.fontPreset === 'kai'
                            ? '"Kaiti TC", "DFKai-SB", "BiauKai", serif'
                            : subtitleStyle.fontPreset === 'round'
                              ? '"Yuanti TC", "Microsoft JhengHei UI", "PingFang TC", sans-serif'
                              : '"PingFang TC", "Microsoft JhengHei", "Noto Sans TC", sans-serif',
                      textShadow:
                        '0 1px 4px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)',
                    }}
                  >
                    {activeSubtitleLines.join('\n')}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-center space-y-2 text-slate-500">
              <Film className="w-12 h-12 mx-auto opacity-30" />
              <p className="text-sm font-medium text-slate-400">請從左側選擇影片開始預覽與剪輯</p>
              <p className="text-xs">
                快速鍵：<code className="px-1 bg-surface-800 rounded">Space</code> 播放/暫停 ·{' '}
                <code className="px-1 bg-surface-800 rounded">I</code> 設 A 點 ·{' '}
                <code className="px-1 bg-surface-800 rounded">O</code> 設 B 點 ·{' '}
                <code className="px-1 bg-surface-800 rounded">P</code> 播 A→B ·{' '}
                <code className="px-1 bg-surface-800 rounded">Enter</code> 加入片段
              </p>
            </div>
          )}
        </div>

        {/* Bottom Workbench Deck: Timeline + Direct Transport Bar */}
        <div className="shrink-0 bg-surface-900 border-t border-surface-700/80 px-4 py-3 space-y-2.5">
          <Timeline
            duration={duration}
            currentTime={currentTime}
            pointA={pointA}
            pointB={pointB}
            segments={segments}
            activePreviewSegmentId={activePreviewSegmentId}
            onSeek={seekTo}
            onChangeA={setPointA}
            onChangeB={setPointB}
          />
          <TransportBar
            disabled={!preview || loadingVideo}
            isPlaying={isPlaying}
            isPlayingAB={playbackMode === 'ab' && isPlaying}
            playbackRate={playbackRate}
            volume={volume}
            muted={muted}
            onTogglePlay={togglePlay}
            onStepSeconds={stepSeconds}
            onSetA={handleSetA}
            onSetB={handleSetB}
            onPlayAB={handlePlayAB}
            onAddSegment={handleAddSegment}
            onChangeRate={setPlaybackRate}
            onChangeVolume={(v) => {
              setVolume(v);
              if (v > 0 && muted) setMuted(false);
            }}
            onToggleMute={() => setMuted((m) => !m)}
          />
        </div>
      </main>

      {/* Right Panel: Audio Track + A/V Sync + Segments/Subtitles Workbench + Export */}
      <aside className="w-[356px] shrink-0 bg-surface-900 border-l border-surface-700/80 flex flex-col h-full">
        <AudioSyncPanel
          audioTracks={metadata?.audioTracks ?? []}
          selectedTrackIndex={selectedTrackIndex}
          audioOffsetMs={audioOffsetMs}
          disabled={!preview || loadingVideo}
          onSelectTrack={setSelectedTrackIndex}
          onChangeOffset={setAudioOffsetMs}
        />

        {/* Direct 1-click Switcher: Segments / Subtitles / Auto-Detect (zero dropdowns) */}
        <div className="px-3 pt-2.5 pb-1.5 border-b border-surface-700/80 bg-surface-900/80 shrink-0">
          <div className="grid grid-cols-3 gap-1 bg-surface-950 p-0.5 rounded-lg border border-surface-700">
            <button
              onClick={() => setRightTab('segments')}
              className={`py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                rightTab === 'segments'
                  ? 'bg-surface-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ListVideo className="w-3.5 h-3.5 text-emerald-400" />
              <span>片段 ({segments.length})</span>
            </button>
            <button
              onClick={() => setRightTab('subtitles')}
              className={`py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                rightTab === 'subtitles'
                  ? 'bg-surface-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Captions className="w-3.5 h-3.5 text-accent-400" />
              <span>字幕 ({subtitleCues.length})</span>
            </button>
            <button
              onClick={() => setRightTab('detect')}
              className={`py-1.5 rounded-md text-[11px] font-semibold flex items-center justify-center gap-1 transition-colors ${
                rightTab === 'detect'
                  ? 'bg-surface-700 text-white'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <ScanSearch className="w-3.5 h-3.5 text-amber-400" />
              <span>自動篩選</span>
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 flex flex-col border-b border-surface-700/80">
          {rightTab === 'segments' ? (
            <SegmentList
              segments={segments}
              activePreviewSegmentId={activePreviewSegmentId}
              isSequencePreviewing={playbackMode === 'sequence' && isPlaying}
              onToggleKeep={(id) =>
                setSegments((prev) =>
                  prev.map((s) => (s.id === id ? { ...s, keep: !s.keep } : s))
                )
              }
              onRemoveSegment={(id) =>
                setSegments((prev) => prev.filter((s) => s.id !== id))
              }
              onPlaySegment={handlePlaySegment}
              onLoadSegmentToAB={(seg) => {
                setPointA(seg.start);
                setPointB(seg.end);
                seekTo(seg.start);
              }}
              onUpdateSubtitle={(id, subtitleText) =>
                setSegments((prev) =>
                  prev.map((s) => (s.id === id ? { ...s, subtitleText } : s))
                )
              }
              onToggleSequencePreview={handleToggleSequencePreview}
              onClearAll={() => setSegments([])}
            />
          ) : rightTab === 'subtitles' ? (
            <SubtitlePanel
              cues={subtitleCues}
              style={subtitleStyle}
              currentTime={currentTime}
              disabled={!preview || loadingVideo}
              onChangeStyle={setSubtitleStyle}
              onAddCueFromAB={handleAddCueFromAB}
              onAddCueAtCurrent={handleAddCueAtCurrent}
              onImportSrt={handleImportSrt}
              onUpdateCue={handleUpdateCue}
              onRemoveCue={handleRemoveCue}
              onClearCues={() => setSubtitleCues([])}
              onSeekTo={seekTo}
            />
          ) : (
            <AutoDetectPanel
              disabled={!preview || loadingVideo}
              selectingRoi={selectingRoi}
              roi={roi}
              referenceTimeSec={roiRefTime}
              mode={detectMode}
              minDurationSec={detectMinDuration}
              paddingSec={detectPadding}
              sensitivity={detectSensitivity}
              scanning={detectScanning}
              progress={detectProgress}
              lastResult={detectResult}
              onToggleSelectRoi={handleToggleSelectRoi}
              onClearRoi={() => {
                setRoi(null);
                setRoiRefTime(null);
                setDetectResult(null);
              }}
              onChangeMode={setDetectMode}
              onChangeMinDuration={setDetectMinDuration}
              onChangePadding={setDetectPadding}
              onChangeSensitivity={setDetectSensitivity}
              onStartScan={handleStartAutoDetect}
              onCancelScan={handleCancelAutoDetect}
              onGoToSegments={() => setRightTab('segments')}
            />
          )}
        </div>

        <ExportPanel
          disabled={!preview || loadingVideo}
          exporting={exporting}
          outputDir={outputDir}
          baseName={baseName}
          qualityMode={qualityMode}
          outputFormat={outputFormat}
          multiMode={multiMode}
          keptCount={segments.length > 0 ? keptSegments.length : 1}
          hasAnySubtitles={hasAnySubtitles}
          burnSubtitles={burnSubtitles}
          exportSrt={exportSrt}
          progress={exportProgress}
          lastResult={lastExportResult}
          onChangeBaseName={setBaseName}
          onPickOutputDir={handlePickOutputDir}
          onChangeQualityMode={setQualityMode}
          onChangeOutputFormat={setOutputFormat}
          onChangeMultiMode={setMultiMode}
          onToggleBurnSubtitles={() => setBurnSubtitles((v) => !v)}
          onToggleExportSrt={() => setExportSrt((v) => !v)}
          onExport={handleExport}
          onCancelExport={handleCancelExport}
          onRevealFile={handleRevealFile}
        />
      </aside>
    </div>
  );
};
