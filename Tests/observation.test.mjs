import {strict as assert} from 'node:assert';
import test from 'node:test';
import {observe} from './observation.mjs';

test('a timed-out foreground check is an unknown observation, never a retry or success', () => {
  let calls = 0;
  const read = () => {
    calls++;
    throw Object.assign(new Error('slow observer'), {code:'ETIMEDOUT'});
  };
  assert.equal(observe(read), null);
  assert.equal(calls, 1);
  assert.throws(() => observe(() => { throw new Error('unavailable'); }), /unavailable/);
  assert.equal(observe(() => 'front'), 'front');
});
