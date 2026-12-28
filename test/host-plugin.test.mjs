import assert from 'node:assert/strict';
import test from 'node:test';

import {
  CN_HOLIDAYS,
  COST_UNIT,
  HOLIDAY_RANGES,
  apply,
  billingProjection,
  inject,
} from '../src/index.js';

test('Host apply registers the sessionBilling projection and keeps the inject contract', async () => {
  assert.deepEqual(inject, ['sessionProjections']);
  const registered = [];
  await apply({
    sessionProjections: {
      // Host apply awaits registration, so the mock returns a promise without an async keyword.
      register(projection) {
        registered.push(projection);
        return Promise.resolve(() => null);
      },
    },
  });
  assert.deepEqual(registered, [billingProjection]);
  assert.equal(billingProjection.key, 'sessionBilling');
  assert.equal(billingProjection.stateVersion, 1);
  assert.equal(typeof billingProjection.init, 'function');
  assert.equal(typeof billingProjection.apply, 'function');
  assert.equal(typeof billingProjection.wire.view, 'function');
  assert.equal(typeof billingProjection.stateSchema.parse, 'function');
  assert.equal(typeof billingProjection.wire.viewSchema.parse, 'function');
});

test('Host entry keeps the legacy public cost-unit and holiday exports', () => {
  assert.equal(COST_UNIT, 1e-8);
  assert.equal(Object.isFrozen(HOLIDAY_RANGES), true);
  assert.ok(HOLIDAY_RANGES.length > 0);
  assert.equal(CN_HOLIDAYS instanceof Set, true);
  for (const [start, end] of HOLIDAY_RANGES) {
    assert.equal(CN_HOLIDAYS.has(start), true, start);
    assert.equal(CN_HOLIDAYS.has(end), true, end);
  }
});
