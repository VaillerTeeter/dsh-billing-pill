import assert from 'node:assert/strict';
import test from 'node:test';

import {
  PRICE_TABLE,
  billingPeriodAt,
  billingProjection,
  createInitialState,
  foldEvent,
  viewState,
} from '../src/index.js';

const REQUEST_CONTEXT = 'request/context';
const STEP_START = 'step/start';
const ASSISTANT_MESSAGE = 'assistant/message';
const ASSISTANT_ATTEMPT = 'assistant/attempt';
const ACCOUNT_PROVIDER = 'deepseek-account';
const FLASH_MODEL = 'deepseek-flash';
const FLASH_ROUTE = `${ACCOUNT_PROVIDER}/${FLASH_MODEL}`;
const OFFICIAL_PROVIDER = 'deepseek-official';
const PRO_MODEL = 'deepseek-v4-pro';
const PRO_ROUTE = `${OFFICIAL_PROVIDER}/${PRO_MODEL}`;
const FLASH_ALIAS_MODEL = 'deepseek-v4-flash';
const FLASH_ALIAS_ROUTE = `${OFFICIAL_PROVIDER}/${FLASH_ALIAS_MODEL}`;

/**
 * Epoch milliseconds for a Beijing local date-time string.
 * @param {string} local Local date-time without an offset, for example `2026-12-23T23:17:00`.
 * @returns {number} Epoch milliseconds for that instant at UTC+08:00.
 */
const bj = (local) => Date.parse(`${local}+08:00`);

const USAGE = Object.freeze({
  inputTokens: 190_993,
  outputTokens: 59_778,
  cacheReadTokens: 7_775_744,
  cacheWriteTokens: 0,
  totalTokens: 8_026_515,
});

function usageEvent({ type, time, turn, step, usage, route = FLASH_ROUTE }) {
  const [provider, ...rest] = route.split('/');
  const model = rest.join('/');
  if (type === ASSISTANT_ATTEMPT) {
    return {
      type,
      time,
      data: {
        turn,
        step,
        stream: [{ type: 'chunk', time, chunk: { type: 'usage', usage } }],
      },
    };
  }
  return {
    type,
    time,
    data: {
      turn,
      step,
      message: { source: { provider, model } },
      usage,
      stream: [],
    },
  };
}

function run(events) {
  let state = createInitialState();
  for (const event of events) {
    state = foldEvent(state, event);
  }
  return { state, view: viewState(state) };
}

test('billing periods follow Beijing peak windows, weekends and statutory holidays', () => {
  const cases = [
    ['2026-12-23T23:17:00', 'off'], // ordinary Wednesday evening (the live session)
    ['2026-12-24T09:00:00', 'peak'],
    ['2026-12-24T11:59:59.999', 'peak'],
    ['2026-12-24T12:00:00', 'off'],
    ['2026-12-24T14:00:00', 'peak'],
    ['2026-12-24T17:59:59.999', 'peak'],
    ['2026-12-24T18:00:00', 'off'],
    ['2026-12-26T10:00:00', 'off'], // Saturday
    ['2026-12-27T10:00:00', 'off'], // Sunday
    ['2026-10-10T10:00:00', 'off'], // adjusted working Saturday
    ['2027-02-14T10:00:00', 'off'], // adjusted working Sunday
    ['2026-10-09T10:00:00', 'peak'], // ordinary Friday before the holiday
    ['2026-10-01T10:00:00', 'off'], // National Day
    ['2026-05-04T10:00:00', 'off'], // Labor Day holiday Monday
    ['2027-01-01T10:00:00', 'off'], // New Year's Day Friday
    ['2027-02-05T10:00:00', 'off'], // Spring Festival holiday Friday
    ['2027-02-08T10:00:00', 'off'], // Spring Festival holiday Monday
    ['2027-02-14T10:00:00', 'off'], // adjusted working Sunday
    ['2027-06-09T10:00:00', 'off'], // Dragon Boat Festival Wednesday
    ['2027-06-10T10:00:00', 'peak'], // ordinary Thursday after it
  ];
  for (const [local, expected] of cases) {
    assert.equal(billingPeriodAt(bj(local)), expected, local);
  }
});

test('deepseek-flash off-peak cost uses the four buckets and exact integer units', () => {
  const t = bj('2026-12-23T23:17:00');
  const { view } = run([
    {
      type: REQUEST_CONTEXT,
      time: t,
      data: { provider: ACCOUNT_PROVIDER, model: FLASH_MODEL },
    },
    { type: STEP_START, time: t, data: { turn: 1, step: 1 } },
    usageEvent({ type: ASSISTANT_MESSAGE, time: t + 1000, turn: 1, step: 1, usage: USAGE }),
  ]);
  assert.equal(view.totalTokens, 8_026_515);
  assert.equal(view.pricedTokens, 8_026_515);
  assert.equal(view.unpricedTokens, 0);
  // 190993*100 + 7775744*2 + 59778*400 = 58561988 units = CNY 0.58561988
  assert.equal(view.totalUnits, 58_561_988);
  assert.equal(view.routes.length, 1);
  assert.equal(view.routes[0].label, 'DeepSeek-V4.1-Flash');
  assert.deepEqual(view.routes[0].periods.off.tokens, {
    uncachedInput: 190_993,
    cacheRead: 7_775_744,
    cacheWrite: 0,
    output: 59_778,
  });
  assert.deepEqual(view.routes[0].periods.peak.tokens, {
    uncachedInput: 0,
    cacheRead: 0,
    cacheWrite: 0,
    output: 0,
  });
  assert.equal(view.routes[0].periods.off.totalUnits, 58_561_988);
  assert.equal(view.routes[0].periods.peak.totalUnits, 0);
});

test('peak doubles the off-peak price for the same buckets', () => {
  const t = bj('2026-12-24T10:00:00');
  const { view } = run([
    {
      type: REQUEST_CONTEXT,
      time: t,
      data: { provider: ACCOUNT_PROVIDER, model: FLASH_MODEL },
    },
    { type: STEP_START, time: t, data: { turn: 1, step: 1 } },
    usageEvent({ type: ASSISTANT_MESSAGE, time: t + 1000, turn: 1, step: 1, usage: USAGE }),
  ]);
  assert.equal(view.totalUnits, 117_123_976);
  assert.equal(view.routes[0].periods.peak.totalUnits, 117_123_976);
  assert.equal(view.routes[0].periods.off.totalUnits, 0);
});

test('a closing sample replaces earlier streaming usage, and a retry adds another attempt', () => {
  const peak = bj('2026-12-24T11:59:30');
  const afterNoon = bj('2026-12-24T12:01:00');
  const u1 = { inputTokens: 1000, outputTokens: 100, cacheReadTokens: 500 };
  const u2 = { inputTokens: 1100, outputTokens: 120, cacheReadTokens: 600 };
  const u3 = { inputTokens: 2000, outputTokens: 50, cacheReadTokens: 0 };
  const events = [
    {
      type: REQUEST_CONTEXT,
      time: peak,
      data: { provider: ACCOUNT_PROVIDER, model: FLASH_MODEL },
    },
    { type: STEP_START, time: peak, data: { turn: 1, step: 1 } },
    usageEvent({ type: ASSISTANT_MESSAGE, time: peak + 100, turn: 1, step: 1, usage: u1 }),
    usageEvent({ type: ASSISTANT_MESSAGE, time: peak + 200, turn: 1, step: 1, usage: u2 }), // same attempt: replaces u1
    { type: 'llm/retry-started', time: afterNoon, data: { turn: 1, step: 1 } },
    usageEvent({ type: ASSISTANT_MESSAGE, time: afterNoon + 100, turn: 1, step: 1, usage: u3 }), // retry starts at off-peak
  ];
  const { state, view } = run(events);
  const [route] = view.routes;
  assert.deepEqual(route.periods.peak.tokens, {
    uncachedInput: 1100,
    cacheRead: 600,
    cacheWrite: 0,
    output: 120,
  });
  assert.deepEqual(route.periods.off.tokens, {
    uncachedInput: 2000,
    cacheRead: 0,
    cacheWrite: 0,
    output: 50,
  });
  // Peak: 1100*200 + 600*4 + 120*800 = 318400 units.
  // Off:  2000*100 + 50*400 = 220000 units.
  assert.equal(route.periods.peak.totalUnits, 318_400);
  assert.equal(route.periods.off.totalUnits, 220_000);
  assert.equal(view.totalUnits, 538_400);
  assert.equal(state.last.period, 'off');
  assert.equal(state.last.step, 1);

  // An ignored event keeps the exact state reference.
  const ignored = foldEvent(state, {
    type: 'tool/call',
    time: afterNoon + 500,
    data: { turn: 1, step: 1 },
  });
  assert.equal(ignored, state);
});

test('attempt-only usage is read from the final stream sample and attributed to the current route', () => {
  const t = bj('2026-12-23T23:30:00');
  const u = { inputTokens: 10, outputTokens: 5, cacheReadTokens: 3, cacheWriteTokens: 0 };
  const { view } = run([
    {
      type: REQUEST_CONTEXT,
      time: t,
      data: { provider: ACCOUNT_PROVIDER, model: FLASH_MODEL },
    },
    { type: STEP_START, time: t, data: { turn: 1, step: 1 } },
    usageEvent({ type: ASSISTANT_ATTEMPT, time: t + 100, turn: 1, step: 1, usage: u }),
  ]);
  assert.equal(view.totalTokens, 18);
  assert.equal(view.totalUnits, 10 * 100 + 3 * 2 + 5 * 400);
});

test('route switches are priced separately, including the Pro table and retired aliases', () => {
  const morning = bj('2026-12-24T10:00:00');
  const evening = bj('2026-12-24T20:00:00');
  const uA = { inputTokens: 100_000, outputTokens: 10_000, cacheReadTokens: 200_000 };
  const uB = { inputTokens: 100_000, outputTokens: 1000, cacheReadTokens: 200_000 };
  const events = [
    {
      type: REQUEST_CONTEXT,
      time: morning,
      data: { provider: ACCOUNT_PROVIDER, model: FLASH_MODEL },
    },
    { type: STEP_START, time: morning, data: { turn: 1, step: 1 } },
    usageEvent({
      type: ASSISTANT_MESSAGE,
      time: morning + 100,
      turn: 1,
      step: 1,
      usage: uA,
      route: FLASH_ROUTE,
    }),
    {
      type: REQUEST_CONTEXT,
      time: evening,
      data: { provider: OFFICIAL_PROVIDER, model: PRO_MODEL },
    },
    { type: STEP_START, time: evening, data: { turn: 1, step: 2 } },
    usageEvent({
      type: ASSISTANT_MESSAGE,
      time: evening + 100,
      turn: 1,
      step: 2,
      usage: uB,
      route: PRO_ROUTE,
    }),
    { type: STEP_START, time: evening + 200, data: { turn: 1, step: 3 } },
    usageEvent({
      type: ASSISTANT_MESSAGE,
      time: evening + 300,
      turn: 1,
      step: 3,
      usage: uB,
      route: FLASH_ALIAS_ROUTE,
    }),
  ];
  const { view } = run(events);
  assert.equal(view.routes.length, 3);
  const flash = view.routes.find((r) => r.routeKey === FLASH_ROUTE);
  const pro = view.routes.find((r) => r.routeKey === PRO_ROUTE);
  const alias = view.routes.find((r) => r.routeKey === FLASH_ALIAS_ROUTE);
  // Flash peak: 100000*200 + 200000*4 + 10000*800 = 28800000.
  assert.equal(flash.totalUnits, 28_800_000);
  // Pro off-peak: 100000*450 + 200000*15 + 1000*1350 = 49350000.
  assert.equal(pro.totalUnits, 49_350_000);
  assert.equal(pro.label, 'DeepSeek-V4-Pro');
  // Retired alias is Flash, off-peak: 100000*100 + 200000*2 + 1000*400 = 10800000.
  assert.equal(alias.totalUnits, 10_800_000);
  assert.equal(alias.priceModel, FLASH_MODEL);
  assert.equal(view.totalUnits, 28_800_000 + 49_350_000 + 10_800_000);
});

test('non-official providers or unknown models are reported as unpriced, never silently priced', () => {
  const t = bj('2026-12-23T23:40:00');
  const u = { inputTokens: 1000, outputTokens: 100, cacheReadTokens: 0 };
  const foreign = run([
    {
      type: REQUEST_CONTEXT,
      time: t,
      data: { provider: 'openrouter', model: FLASH_MODEL },
    },
    { type: STEP_START, time: t, data: { turn: 1, step: 1 } },
    usageEvent({
      type: ASSISTANT_MESSAGE,
      time: t + 10,
      turn: 1,
      step: 1,
      usage: u,
      route: 'openrouter/deepseek-flash',
    }),
  ]);
  assert.equal(foreign.view.totalUnits, 0);
  assert.equal(foreign.view.unpricedTokens, 1100);
  assert.equal(foreign.view.pricedTokens, 0);
  assert.equal(foreign.view.routes[0].priced, false);
  assert.equal(foreign.view.routes[0].label, null);

  const unknown = run([
    {
      type: REQUEST_CONTEXT,
      time: t,
      data: { provider: ACCOUNT_PROVIDER, model: 'some-future-model' },
    },
    { type: STEP_START, time: t, data: { turn: 1, step: 1 } },
    usageEvent({
      type: ASSISTANT_MESSAGE,
      time: t + 10,
      turn: 1,
      step: 1,
      usage: u,
      route: 'deepseek-account/some-future-model',
    }),
  ]);
  assert.equal(unknown.view.totalUnits, 0);
  assert.equal(unknown.view.unpricedTokens, 1100);
  assert.equal(unknown.view.routes[0].priced, false);
});

test('missing message route falls back to request/context and then to unknown', () => {
  const t = bj('2026-12-23T23:50:00');
  const u = { inputTokens: 100, outputTokens: 10, cacheReadTokens: 0 };
  const noMessageSource = {
    type: ASSISTANT_MESSAGE,
    time: t + 10,
    data: { turn: 1, step: 1, message: { source: {} }, usage: u, stream: [] },
  };
  const withContext = run([
    {
      type: REQUEST_CONTEXT,
      time: t,
      data: { provider: ACCOUNT_PROVIDER, model: FLASH_MODEL },
    },
    { type: STEP_START, time: t, data: { turn: 1, step: 1 } },
    noMessageSource,
  ]);
  assert.equal(withContext.view.totalTokens, 110);
  assert.equal(withContext.view.routes[0].provider, ACCOUNT_PROVIDER);
  assert.equal(withContext.view.routes[0].priced, true);

  const withoutAnything = run([
    { type: STEP_START, time: t, data: { turn: 1, step: 1 } },
    noMessageSource,
  ]);
  assert.equal(withoutAnything.view.unpricedTokens, 110);
  assert.equal(withoutAnything.view.routes[0].routeKey, 'unknown/unknown');
});

test('malformed usage is skipped and the projection schema rejects bad persisted state', () => {
  const t = bj('2026-12-23T23:55:00');
  const { state, view } = run([
    {
      type: REQUEST_CONTEXT,
      time: t,
      data: { provider: ACCOUNT_PROVIDER, model: FLASH_MODEL },
    },
    { type: STEP_START, time: t, data: { turn: 1, step: 1 } },
    usageEvent({
      type: ASSISTANT_MESSAGE,
      time: t + 1,
      turn: 1,
      step: 1,
      usage: { inputTokens: -1, outputTokens: 10 },
    }),
  ]);
  assert.equal(view.totalTokens, 0);
  assert.equal(state.routes.length, 0);
  assert.doesNotThrow(() => billingProjection.stateSchema.parse(state));
  assert.throws(() =>
    billingProjection.stateSchema.parse({
      ...state,
      routes: [{ routeKey: 'x', peak: {}, off: {} }],
    }),
  );
  assert.doesNotThrow(() => billingProjection.wire.viewSchema.parse(view));
});

test('the view reuses its reference while only non-billing state changes', () => {
  const t = bj('2026-12-23T23:56:00');
  const u = { inputTokens: 100, outputTokens: 10, cacheReadTokens: 0 };
  const { state, view } = run([
    {
      type: REQUEST_CONTEXT,
      time: t,
      data: { provider: ACCOUNT_PROVIDER, model: FLASH_MODEL },
    },
    { type: STEP_START, time: t, data: { turn: 1, step: 1 } },
    usageEvent({ type: ASSISTANT_MESSAGE, time: t + 1, turn: 1, step: 1, usage: u }),
  ]);
  assert.equal(viewState(state), view);
  const retry = foldEvent(state, {
    type: 'llm/retry-started',
    time: t + 2,
    data: { turn: 1, step: 1 },
  });
  assert.notEqual(retry, state);
  assert.equal(viewState(retry), view);
  assert.equal(Object.keys(PRICE_TABLE).length, 2);
});
