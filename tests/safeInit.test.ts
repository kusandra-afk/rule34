import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getFailedInits, safeInit } from '../frontend/src/shared/utils/safeInit';

test('successful initialization returns its value without recording a failure', () => {
    const value = { ready: true };

    assert.equal(safeInit('working', () => value, { ready: false }), value);
    assert.deepEqual(getFailedInits(), []);
});

test('synchronous initialization failures return the fallback and record the name', () => {
    const fallback = { ready: false };
    const result = safeInit('broken', () => {
        throw new Error('failed');
    }, fallback);

    assert.equal(result, fallback);
    assert.deepEqual(getFailedInits(), ['broken']);
});

test('rejected initialization promises are recorded without replacing the promise', async () => {
    const rejected = Promise.reject(new Error('async failed'));
    const result = safeInit('async', () => rejected, Promise.resolve('fallback'));

    assert.equal(result, rejected);
    await assert.rejects(result, /async failed/);
    assert.deepEqual(getFailedInits(), ['broken', 'async']);
});
