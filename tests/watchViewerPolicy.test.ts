import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyHostColumnCount,
  clampViewerSeekTime,
  computeHostPlaybackTime,
  getAnchorViewportY,
  restoreViewerColumnCount,
  shouldBlockViewerScroll,
} from '../frontend/src/features/games/watch/watchViewerPolicy';
import { shouldAutoAdvanceMedia } from '../frontend/src/shared/utils/utils';

test('viewer policy clamps forward seeks, locks page scroll, and restores private columns', () => {
  assert.equal(clampViewerSeekTime(18, 12, 90), 13);
  assert.equal(clampViewerSeekTime(6, 12, 90), 6);
  assert.equal(clampViewerSeekTime(50, 12, 10), 10);
  assert.equal(shouldBlockViewerScroll(true, false), true);
  assert.equal(shouldBlockViewerScroll(true, true), false);
  assert.equal(shouldBlockViewerScroll(false, false), false);

  const own = { currentColumns: 5, isCustomColumns: false };
  const hostApplied = applyHostColumnCount(own, 3);
  assert.deepEqual(hostApplied, { currentColumns: 3, isCustomColumns: true });
  assert.deepEqual(restoreViewerColumnCount(own), { currentColumns: 5, isCustomColumns: false });
});

test('scroll anchor uses the visible content area below sticky controls', () => {
  assert.equal(getAnchorViewportY(0.25, 800, 200), 350);
  assert.equal(getAnchorViewportY(0.25, 800, 0), 200);
});

test('host playback time extrapolates only from the local receive moment', () => {
  assert.equal(computeHostPlaybackTime(12, false, 5000, 9000), 12);
  assert.equal(computeHostPlaybackTime(12, true, 5000, 6500), 13.5);
  assert.equal(computeHostPlaybackTime(12, true, 5000, 5000), 12);
  assert.equal(computeHostPlaybackTime(Number.NaN, true, 5000, 6000), 1);
});

test('viewer never auto-advances fullscreen media on its own', () => {
  assert.equal(shouldAutoAdvanceMedia(false, true), true);
  assert.equal(shouldAutoAdvanceMedia(true, true), false);
  assert.equal(shouldAutoAdvanceMedia(false, false), false);
});
