import assert from 'node:assert/strict';
import test from 'node:test';
import { classifyVideoFailure } from '../frontend/src/features/gallery/videoFailure';

test('classifyVideoFailure distinguishes network, recoverable decode, and broken errors', () => {
  assert.equal(classifyVideoFailure({ online: false, errorCode: 3, attempts: 0 }), 'offline');
  assert.equal(classifyVideoFailure({ online: true, errorCode: 1, attempts: 0 }), 'offline');
  assert.equal(classifyVideoFailure({ online: true, errorCode: 2, attempts: 0 }), 'offline');
  assert.equal(classifyVideoFailure({ online: true, errorCode: 3, attempts: 0 }), 'retry');
  assert.equal(classifyVideoFailure({ online: true, errorCode: 4, attempts: 0 }), 'retry');
  assert.equal(classifyVideoFailure({ online: true, errorCode: 3, attempts: 1 }), 'broken');
  assert.equal(classifyVideoFailure({ online: true, errorCode: null, attempts: 0 }), 'broken');
});
