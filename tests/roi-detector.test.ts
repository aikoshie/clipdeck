import { describe, it, expect } from 'vitest';
import {
  computePatchSimilarity,
  extractSegmentsFromSimilarities,
  FRAME_BYTES,
} from '../electron/roi-detector';

describe('roi-detector', () => {
  it('computes high similarity for identical or slightly shifted patches and low for disappeared overlay', () => {
    // Reference patch with distinct UI pill + text pattern
    const ref = new Uint8Array(FRAME_BYTES);
    for (let i = 0; i < FRAME_BYTES; i++) {
      ref[i] = i % 48 < 24 ? 40 : 230;
    }

    // Slightly noisy same overlay
    const sameOverlay = new Uint8Array(FRAME_BYTES);
    for (let i = 0; i < FRAME_BYTES; i++) {
      sameOverlay[i] = Math.min(255, Math.max(0, ref[i] + ((i % 7) - 3) * 4));
    }

    // Overlay completely disappeared (smooth wall background)
    const disappeared = new Uint8Array(FRAME_BYTES);
    disappeared.fill(180);

    expect(computePatchSimilarity(ref, ref)).toBeCloseTo(1, 3);
    expect(computePatchSimilarity(ref, sameOverlay)).toBeGreaterThan(0.9);
    expect(computePatchSimilarity(ref, disappeared)).toBeLessThan(0.45);
  });

  it('detects disappeared overlay segments, merges short flickers, filters minDuration, and applies padding', () => {
    // 25 seconds of livestream:
    // 0..4s: idle (sim ~0.92)
    // 5..12s: dancing (overlay gone, sim ~0.35), with a 1s flicker at t=8s (sim 0.80)
    // 13..16s: idle (sim ~0.90)
    // 17..18s: brief 2s disappearance (below minDuration 5s -> should be ignored)
    // 19..24s: idle (sim ~0.91)
    const sims = [
      0.92, 0.91, 0.93, 0.90, 0.92, // 0..4 idle
      0.35, 0.32, 0.38, 0.80, 0.34, 0.31, 0.36, 0.35, // 5..12 dance with 1s flicker
      0.90, 0.92, 0.91, 0.89, // 13..16 idle
      0.40, 0.42, // 17..18 brief 2s drop (filtered out)
      0.91, 0.92, 0.90, 0.93, 0.91, 0.92, // 19..24 idle
    ];

    const segments = extractSegmentsFromSimilarities({
      similarities: sims,
      sampleIntervalSec: 1,
      duration: 25,
      mode: 'disappeared',
      threshold: 0.65,
      minDurationSec: 5,
      paddingSec: 1,
      mergeGapSec: 2,
    });

    // Dance was 5..13 (8s), padded by ±1s -> 4..14
    expect(segments).toEqual([{ start: 4, end: 14 }]);
  });

  it('supports appeared mode as well', () => {
    const sims = [0.2, 0.2, 0.85, 0.9, 0.88, 0.87, 0.86, 0.2, 0.2];
    const segments = extractSegmentsFromSimilarities({
      similarities: sims,
      sampleIntervalSec: 1,
      duration: 9,
      mode: 'appeared',
      threshold: 0.7,
      minDurationSec: 4,
      paddingSec: 0,
      mergeGapSec: 1,
    });

    expect(segments).toEqual([{ start: 2, end: 7 }]);
  });
});
