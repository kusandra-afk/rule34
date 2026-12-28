import assert from 'node:assert/strict';
import test from 'node:test';
import {
  applyHostColumnCount,
  clampViewerSeekTime,
  computeAnchorScrollTop,
  computeCenterAnchorScrollTop,
  computeHostPlaybackTime,
  getAnchorViewportY,
  pickCenterAnchorCandidate,
  pickTopAnchorCandidate,
  restoreViewerColumnCount,
  shouldBlockViewerScroll,
  shouldSnapScrollToTop,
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

test('cross-screen anchor scroll math aligns card 0 and varied card heights proportionally', () => {
  // Desktop host: contentTop=160, card 0 height=360, half scrolled past header -> progress=-0.5.
  const hostAnchor = pickTopAnchorCandidate(
    [
      { postIndex: 2, top: 200, bottom: 560, height: 360 },
      { postIndex: 0, top: -20, bottom: 340, height: 360 },
      { postIndex: 5, top: -400, bottom: -40, height: 360 },
    ],
    160,
  );
  assert.equal(hostAnchor.postIndex, 0);
  assert.equal(hostAnchor.progress, -0.5);

  // Mobile viewer: contentTop=64, card 0 starts at docTop=64, height=110.
  const mobileTop = computeAnchorScrollTop({
    cardDocTop: 64,
    cardHeight: 110,
    contentTop: 64,
    anchorProgress: hostAnchor.progress,
  });
  assert.equal(mobileTop, 55);

  // Tall feed where host scrolled past top of card 0 should not snap back to 0.
  assert.equal(shouldSnapScrollToTop(0, 0.004, -0.25, 'top'), false);
  assert.equal(shouldSnapScrollToTop(0, 0.002, 0.3, 'top'), true);
  assert.equal(shouldSnapScrollToTop(3, 0.002, 0, 'top'), false);
  // In center mode, scrollRatio=0 snaps to top even when center card progress is negative.
  assert.equal(shouldSnapScrollToTop(5, 0.002, -0.8, 'center'), true);
  assert.equal(shouldSnapScrollToTop(5, 0.05, -0.1, 'center'), false);
});

test('center anchor keeps PC center row centered on a narrow phone screen', () => {
  // Desktop 1440x900, contentTop=100 -> visibleCenter=500. 3 rows visible; row 5 (idx=15) is dead center.
  const desktopCenter = pickCenterAnchorCandidate(
    [
      { postIndex: 12, top: 50, bottom: 350, height: 300 },
      { postIndex: 15, top: 350, bottom: 650, height: 300 },
      { postIndex: 18, top: 650, bottom: 950, height: 300 },
    ],
    100,
    900,
  );
  assert.equal(desktopCenter.postIndex, 15);
  assert.equal(desktopCenter.progress, 0);

  // Phone 390x844, contentTop=64 -> visibleCenter=454. Row 5 (idx=15) is 90px tall at docTop=1200.
  const phoneScrollY = computeCenterAnchorScrollTop({
    cardDocTop: 1200,
    cardHeight: 90,
    contentTop: 64,
    viewportHeight: 844,
    anchorProgress: desktopCenter.progress,
  });
  const phoneCardCenterY = (1200 + 45) - phoneScrollY;
  assert.equal(phoneCardCenterY, 454);
});
