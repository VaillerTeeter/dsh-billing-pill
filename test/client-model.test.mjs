import assert from 'node:assert/strict';
import test from 'node:test';

import {
  BUCKETS,
  PERIODS,
  RATE_TEXT,
  billingViewOf,
  collectSubagentIds,
  combineRoutes,
  formatCost,
  formatPill,
  formatTokens,
  isBillingView,
} from '../src/client/model/billing.js';
import {
  addDecimals,
  compareDecimals,
  decimalToFixed,
  decimalToPlainString,
  formatWalletAmount,
  parseDecimal,
  parseUserAmount,
  subtractDecimals,
  sumDecimals,
} from '../src/client/money/decimal.js';
import { currencySymbol, summarizeWallets } from '../src/client/money/wallets.js';
import {
  BALANCE_TRACKER_KEY,
  LEGACY_BALANCE_TRACKER_KEY,
  readBalanceTracker,
  writeBalanceTracker,
} from '../src/client/storage/balanceTracker.js';
import { reviveDecimal, serializeDecimal } from '../src/client/storage/decimalJson.js';
import {
  LEGACY_SPENT_LEDGER_KEY,
  SPENT_LEDGER_KEY,
  readSpentLedger,
  writeSpentLedger,
} from '../src/client/storage/spentLedger.js';

const FLASH_MODEL = 'deepseek-flash';
const MANUAL_ENTRY_NAME = 'manual entry';

const view = (units, tokens) => ({
  totalUnits: units,
  totalTokens: tokens,
  unpricedTokens: 0,
  routes: [],
});

test('cost pill formatting and display tables remain unchanged', () => {
  assert.equal(formatTokens(0), '0');
  assert.equal(formatTokens(8_026_515), '8,026,515');
  assert.equal(formatCost(0), '¥0.0000');
  assert.equal(formatCost(58_561_988), '¥0.5856');
  assert.equal(formatCost(1), '< ¥0.0001');
  assert.equal(formatPill(0), '¥0.00');
  assert.equal(formatPill(499_999), '<¥0.01');
  assert.equal(formatPill(500_000), '¥0.01');
  assert.equal(formatPill(123_456_789), '¥1.23');
  assert.deepEqual(
    BUCKETS.map(([key]) => key),
    ['uncachedInput', 'cacheRead', 'cacheWrite', 'output'],
  );
  assert.deepEqual(
    PERIODS.map(([key]) => key),
    ['off', 'peak'],
  );
  // Keep this table lookup a literal so the fixed key stays visible to static analysis.
  assert.equal(RATE_TEXT['deepseek-flash'].off.output, '¥4');
  assert.equal(RATE_TEXT['deepseek-v4-pro'].peak.uncachedInput, '¥9');
});

test('subagent discovery and billing view selection keep their traversal rules', () => {
  const byId = {
    root: { id: 'root', parentId: null, origin: 'user' },
    a: { id: 'a', parentId: 'root', origin: 'subagent' },
    b: { id: 'b', parentId: 'a', origin: 'subagent' },
    c: { id: 'c', parentId: 'root', origin: 'subagent' },
    d: { id: 'd', parentId: 'c', origin: 'subagent' },
    other: { id: 'other', parentId: 'root', origin: 'user' },
  };
  const catalog = [{ id: 'cat1' }, { id: 'a' }, { id: 'root' }];
  assert.deepEqual(collectSubagentIds('root', byId, catalog), ['a', 'c', 'cat1', 'b', 'd']);
  assert.deepEqual(collectSubagentIds('missing', {}, []), []);
  // A cycle through the catalog must not loop forever or duplicate ids.
  assert.deepEqual(collectSubagentIds('root', {}, [{ id: 'root' }, { id: 'root' }]), []);

  const live = view(100, 10);
  const summary = view(200, 20);
  assert.equal(isBillingView(live), true);
  assert.equal(isBillingView({ totalUnits: 1, totalTokens: 1 }), false);
  const state = {
    projectionsBySession: { s1: { values: { sessionBilling: live } } },
    byId: {
      s1: { projectionValues: { sessionBilling: summary } },
      s2: { projectionValues: { sessionBilling: summary } },
    },
  };
  assert.equal(billingViewOf(state, 's1'), live);
  assert.equal(billingViewOf(state, 's2'), summary);
  assert.equal(billingViewOf(state, 'missing'), undefined);
  assert.equal(billingViewOf(state, 's1'), live);
  assert.equal(isBillingView(billingViewOf(state, 's1')), true);
});

const period = (uncachedInput, cacheRead, output, units) => ({
  tokens: { uncachedInput, cacheRead, cacheWrite: 0, output },
  bucketUnits: { uncachedInput: units, cacheRead: 0, cacheWrite: 0, output: 0 },
  totalUnits: units,
  totalTokens: uncachedInput + cacheRead + output,
});

test('combined route breakdowns add tokens, units, and totals by route and period', () => {
  const route = {
    routeKey: 'deepseek-account/deepseek-flash',
    provider: 'deepseek-account',
    model: FLASH_MODEL,
    priced: true,
    label: 'DeepSeek-V4.1-Flash',
    priceModel: FLASH_MODEL,
    totalUnits: 100,
    totalTokens: 30,
    periods: { off: period(10, 5, 2, 80), peak: period(3, 2, 1, 20) },
  };
  const second = {
    ...route,
    totalUnits: 40,
    totalTokens: 11,
    periods: { off: period(1, 1, 1, 40), peak: period(0, 0, 0, 0) },
  };
  const other = {
    ...route,
    routeKey: 'openrouter/unknown',
    provider: 'openrouter',
    model: 'unknown',
    priced: false,
    label: null,
    priceModel: null,
    totalUnits: 0,
    totalTokens: 7,
    periods: { off: period(4, 2, 1, 0), peak: period(0, 0, 0, 0) },
  };
  const combined = combineRoutes([{ routes: [route] }, { routes: [second, other] }]);
  assert.equal(combined.length, 2);
  const [flash, unpriced] = combined;
  assert.equal(flash.totalUnits, 140);
  assert.equal(flash.totalTokens, 41);
  assert.equal(flash.periods.off.totalUnits, 120);
  assert.equal(flash.periods.off.totalTokens, 20);
  assert.deepEqual(flash.periods.off.tokens, {
    uncachedInput: 11,
    cacheRead: 6,
    cacheWrite: 0,
    output: 3,
  });
  assert.equal(flash.periods.peak.totalUnits, 20);
  assert.equal(flash.periods.peak.totalTokens, 6);
  assert.equal(unpriced.priced, false);
  assert.equal(unpriced.totalUnits, 0);
  assert.equal(unpriced.totalTokens, 7);
});

test('BigInt decimal helpers format and validate balances without floating-point money', () => {
  assert.deepEqual(parseDecimal('123.4500'), { units: 1_234_500n, scale: 4 });
  assert.deepEqual(parseDecimal('-0.05'), { units: -5n, scale: 2 });
  assert.equal(parseDecimal('1e3'), null);
  assert.equal(parseDecimal(''), null);
  assert.equal(parseDecimal(12), null);
  assert.deepEqual(sumDecimals(['1.23', '4.5', 'bad', '-0.03']), { units: 570n, scale: 2 });
  assert.deepEqual(sumDecimals([]), { units: 0n, scale: 0 });
  assert.equal(compareDecimals(parseDecimal('-1.2'), parseDecimal('-1.10')), -1);
  assert.equal(compareDecimals(parseDecimal('0.30'), parseDecimal('0.3')), 0);
  assert.deepEqual(subtractDecimals(parseDecimal('5.00'), parseDecimal('3.5')), {
    units: 150n,
    scale: 2,
  });
  assert.deepEqual(addDecimals(parseDecimal('0.1'), parseDecimal('0.2')), { units: 3n, scale: 1 });
  assert.equal(decimalToFixed(parseDecimal('1234.5678'), 2), '1,234.56');
  assert.equal(formatWalletAmount(parseDecimal('0'), '¥'), '¥0.00');
  assert.equal(formatWalletAmount(parseDecimal('0.009'), '¥'), '<¥0.01');
  assert.equal(formatWalletAmount(parseDecimal('12.345'), '¥'), '¥12.34');
  assert.equal(decimalToPlainString(parseDecimal('1234.50')), '1234.5');
  assert.equal(decimalToPlainString(parseDecimal('0.000100')), '0.0001');
  assert.deepEqual(parseUserAmount(' 1,234.50 '), { units: 123_450n, scale: 2 });
  assert.deepEqual(parseUserAmount('1，234.5'), { units: 12_345n, scale: 1 });
  assert.equal(parseUserAmount('-1'), null);
  assert.equal(parseUserAmount('1.123456789'), null);
  assert.equal(parseUserAmount('abc'), null);
  assert.equal(currencySymbol('CNY'), '¥');
  assert.equal(currencySymbol('USD'), '$');
  assert.equal(currencySymbol('EUR'), 'EUR ');
});

test('wallet summaries group currencies and keep recharge, bonus, and total text', () => {
  const summary = summarizeWallets({
    value: [
      { currency: 'USD', balance: '3.1' },
      { currency: 'CNY', balance: '10.00' },
      { currency: 'CNY', balance: '2.50' },
    ],
    bonusWallets: [
      { currency: 'CNY', balance: '0.5' },
      { currency: 'USD', balance: '0.02' },
    ],
  });
  assert.deepEqual(
    summary.map((item) => item.currency),
    ['CNY', 'USD'],
  );
  const [cny, usd] = summary;
  assert.equal(cny.rechargeText, '¥12.50');
  assert.equal(cny.bonusText, '¥0.50');
  assert.equal(cny.totalText, '¥13.00');
  assert.equal(cny.totalUnits, 1300n);
  assert.equal(usd.rechargeText, '$3.10');
  assert.equal(usd.bonusText, '$0.02');
  assert.equal(usd.totalText, '$3.12');
  assert.deepEqual(summarizeWallets({ value: [], bonusWallets: [] }), []);
});

test('persisted decimal strings round-trip exactly and malformed entries are rejected', () => {
  const value = { units: -1_234_500n, scale: 4 };
  const serialized = serializeDecimal(value);
  assert.deepEqual(serialized, { units: '-1234500', scale: 4 });
  assert.deepEqual(reviveDecimal(serialized), value);
  assert.equal(reviveDecimal({ units: '1.5', scale: 2 }), null);
  assert.equal(reviveDecimal({ units: '1', scale: 19 }), null);
  assert.equal(reviveDecimal({ units: '1', scale: -1 }), null);
  assert.equal(reviveDecimal(null), null);
});

function legacyTrackerJson(spent, last) {
  const spentValue = serializeDecimal(parseDecimal(spent));
  const lastValue = serializeDecimal(parseDecimal(last));
  return JSON.stringify({
    version: 1,
    currencies: Object.fromEntries([
      [
        'CNY',
        {
          spent: spentValue,
          last: lastValue,
        },
      ],
    ]),
  });
}

function legacyLedgerJson() {
  const offsetValue = serializeDecimal(parseDecimal('1.5'));
  const amountValue = serializeDecimal(parseDecimal('2.25'));
  return JSON.stringify({
    version: 1,
    offsets: Object.fromEntries([['CNY', offsetValue]]),
    items: [{ id: 'legacy', name: MANUAL_ENTRY_NAME, amount: amountValue }],
  });
}

const createStorageWindow = (store) => ({
  localStorage: {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => {
      store.set(key, String(value));
    },
    removeItem: (key) => {
      store.delete(key);
    },
  },
});

test('legacy billing storage keys are read once and migrated on the next write', () => {
  const store = new Map([
    [LEGACY_BALANCE_TRACKER_KEY, legacyTrackerJson('12.34', '56.78')],
    [LEGACY_SPENT_LEDGER_KEY, legacyLedgerJson()],
  ]);
  Reflect.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: createStorageWindow(store).localStorage,
    writable: true,
  });
  try {
    assert.equal(BALANCE_TRACKER_KEY, 'dsh-billing-pill:balance-tracker:v1');
    assert.equal(SPENT_LEDGER_KEY, 'dsh-billing-pill:spent-ledger:v1');

    const tracker = readBalanceTracker();
    assert.equal(decimalToPlainString(tracker.get('CNY').spent), '12.34');
    assert.equal(decimalToPlainString(tracker.get('CNY').last), '56.78');
    const ledger = readSpentLedger();
    assert.equal(decimalToPlainString(ledger.offsets.get('CNY')), '1.5');
    assert.equal(ledger.items.length, 1);
    assert.equal(ledger.items[0].name, MANUAL_ENTRY_NAME);
    assert.equal(decimalToPlainString(ledger.items[0].amount), '2.25');
    assert.ok(store.has(LEGACY_BALANCE_TRACKER_KEY));
    assert.ok(store.has(LEGACY_SPENT_LEDGER_KEY));

    store.set(LEGACY_BALANCE_TRACKER_KEY, legacyTrackerJson('99', '99'));
    writeBalanceTracker(tracker);
    writeSpentLedger(ledger);
    assert.equal(store.has(LEGACY_BALANCE_TRACKER_KEY), false);
    assert.equal(store.has(LEGACY_SPENT_LEDGER_KEY), false);
    assert.ok(store.has(BALANCE_TRACKER_KEY));
    assert.ok(store.has(SPENT_LEDGER_KEY));

    assert.equal(decimalToPlainString(readBalanceTracker().get('CNY').spent), '12.34');
    const reread = readSpentLedger();
    assert.equal(decimalToPlainString(reread.offsets.get('CNY')), '1.5');
    assert.equal(reread.items[0].name, MANUAL_ENTRY_NAME);
  } finally {
    Reflect.deleteProperty(globalThis, 'localStorage');
  }
});
