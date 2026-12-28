import assert from 'node:assert/strict';
import test from 'node:test';

import { apply, billingProjection, inject } from '../src/index.js';

test('Host apply registers the sessionBilling projection and keeps the inject contract', async () => {
  assert.deepEqual(inject, ['sessionProjections']);
  const registered = [];
  await apply({
    sessionProjections: {
      // Host apply awaits registration, so the mock returns a promise without an async keyword.
      register(projection) {
        registered.push(projection);
        return Promise.resolve(() => {});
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
