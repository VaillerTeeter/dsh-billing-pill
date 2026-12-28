import {
  BALANCE_BACKOFF_MAX_MS,
  BALANCE_POLL_HIDDEN_MS,
  BALANCE_POLL_VISIBLE_MS,
  BALANCE_REFRESH_SOON_MS,
} from '../constants.js';
import {
  addDecimals,
  compareDecimals,
  formatWalletAmount,
  subtractDecimals,
} from '../money/decimal.js';
import { summarizeWallets } from '../money/wallets.js';
import { readBalanceTracker, writeBalanceTracker } from '../storage/balance-tracker.js';
import { readSpentLedger, writeSpentLedger } from '../storage/spent-ledger.js';

function zero() {
  return { units: 0n, scale: 0 };
}

function emptySnapshot(status) {
  return { status, currencies: [], fetchedAt: 0, stale: false };
}

function notify(runtime) {
  for (const listener of runtime.listeners) {
    listener();
  }
}

function manualSpent(ledger) {
  return ledger.items.reduce((sum, item) => addDecimals(sum, item.amount), zero());
}

function decorate(currencies, tracker, ledger) {
  const manual = manualSpent(ledger);
  for (const item of currencies) {
    const tracked = tracker.get(item.currency);
    const autoSpent = tracked === undefined ? zero() : tracked.spent;
    const offset = ledger.offsets.get(item.currency);
    const deepseekSpent = addDecimals(autoSpent, offset === undefined ? zero() : offset);
    const other = item.currency === 'CNY' ? manual : zero();
    const totalSpent = addDecimals(deepseekSpent, other);
    item.deepseekSpentDecimal = deepseekSpent;
    item.deepseekSpentText = formatWalletAmount(deepseekSpent, item.symbol);
    item.manualSpentDecimal = other;
    item.manualSpentText = formatWalletAmount(other, item.symbol);
    item.spentDecimal = totalSpent;
    item.spentText = formatWalletAmount(totalSpent, item.symbol);
  }
}

function publishLedger(runtime) {
  if (runtime.snapshot.status !== 'ready') {
    return;
  }
  const currencies = runtime.snapshot.currencies.map((item) => ({ ...item }));
  decorate(currencies, runtime.tracker, runtime.ledger);
  runtime.snapshot = { ...runtime.snapshot, currencies };
  notify(runtime);
}

function recordBalance(tracker, currencies) {
  for (const item of currencies) {
    const previous = tracker.get(item.currency);
    if (previous === undefined) {
      tracker.set(item.currency, {
        spent: zero(),
        last: item.totalDecimal,
      });
      continue;
    }
    if (compareDecimals(item.totalDecimal, previous.last) < 0) {
      previous.spent = addDecimals(
        previous.spent,
        subtractDecimals(previous.last, item.totalDecimal),
      );
    }
    previous.last = item.totalDecimal;
  }
}

function acceptReadyBalance(runtime, value) {
  runtime.failures = 0;
  const currencies = summarizeWallets(value);
  recordBalance(runtime.tracker, currencies);
  writeBalanceTracker(runtime.tracker);
  decorate(currencies, runtime.tracker, runtime.ledger);
  runtime.snapshot =
    currencies.length === 0
      ? emptySnapshot('signed-out')
      : { status: 'ready', currencies, fetchedAt: Date.now(), stale: false };
}

function acceptSignedOut(runtime) {
  runtime.failures = 0;
  runtime.snapshot = emptySnapshot('signed-out');
}

function markFailure(runtime) {
  runtime.failures += 1;
  runtime.snapshot =
    runtime.snapshot.status === 'ready'
      ? { ...runtime.snapshot, stale: true }
      : emptySnapshot('error');
}

async function fetchBalance(runtime, ctx) {
  try {
    const metadata = ctx.accountUi.clientMetadata(ctx.locale.getSnapshot().active);
    const result = await ctx.remote.account.getBalance(metadata);
    if (!result.ok) {
      throw new Error('account balance request failed');
    }
    const { value } = result;
    if (value === null) {
      acceptSignedOut(runtime);
    } else if (value.status === 'ready') {
      acceptReadyBalance(runtime, value);
    } else {
      markFailure(runtime);
    }
  } catch {
    markFailure(runtime);
  } finally {
    runtime.inflight = undefined;
    notify(runtime);
  }
}

function refreshBalance(runtime, ctx) {
  if (runtime.inflight !== undefined) {
    return runtime.inflight;
  }
  runtime.inflight = fetchBalance(runtime, ctx);
  return runtime.inflight;
}

/**
 * Debounced follow-up after a settled model call; replaces a pending short timer.
 * @param {object} runtime Mutable balance runtime state.
 * @param {object} ctx Browser plugin context with locale and remote services.
 * @param {number} delay Requested delay before the follow-up refresh, in milliseconds.
 */
function scheduleRefresh(runtime, ctx, delay = BALANCE_REFRESH_SOON_MS) {
  if (runtime.soonTimer !== null) {
    clearTimeout(runtime.soonTimer);
  }
  runtime.soonTimer = setTimeout(
    () => {
      runtime.soonTimer = null;
      void refreshBalance(runtime, ctx);
    },
    Math.max(0, delay),
  );
}

/**
 * Next regular poll delay: 4s while visible, 60s hidden, capped exponential backoff on failures.
 * @param {object} runtime Mutable balance runtime state.
 * @param {string} visibilityState Current document visibility state.
 * @returns {number} Delay in milliseconds before the next poll.
 */
function computePollDelay(runtime, visibilityState) {
  if (visibilityState !== 'visible') {
    return BALANCE_POLL_HIDDEN_MS;
  }
  return Math.min(
    BALANCE_BACKOFF_MAX_MS,
    BALANCE_POLL_VISIBLE_MS * 2 ** Math.min(runtime.failures, 4),
  );
}

function disposeRuntime(runtime) {
  if (runtime.soonTimer !== null) {
    clearTimeout(runtime.soonTimer);
    runtime.soonTimer = null;
  }
}

function readLedgerItems(ledger) {
  return ledger.items.map((item) => ({
    id: item.id,
    name: item.name,
    amount: { units: item.amount.units, scale: item.amount.scale },
  }));
}

async function calibrateDeepseek(runtime, ctx, deepseekTotal) {
  const cny =
    runtime.snapshot.status === 'ready'
      ? runtime.snapshot.currencies.find((item) => item.currency === 'CNY')
      : undefined;
  const current = cny === undefined ? zero() : cny.deepseekSpentDecimal;
  if (compareDecimals(deepseekTotal, current) === 0) {
    return true;
  }
  await refreshBalance(runtime, ctx);
  if (runtime.snapshot.status !== 'ready' || runtime.snapshot.stale) {
    return false;
  }
  const tracked = runtime.tracker.get('CNY');
  const autoSpent = tracked === undefined ? zero() : tracked.spent;
  runtime.ledger.offsets.set('CNY', subtractDecimals(deepseekTotal, autoSpent));
  return true;
}

/**
 * Save the manual CNY ledger. A non-null DeepSeek total is an explicit
 * recalibration: read a fresh balance first, then set the offset so that
 * DeepSeek spend equals the supplied total at that moment. Future balance
 * decreases still add to autoSpent and therefore to DeepSeek spend.
 * @param {object} runtime Mutable balance runtime state.
 * @param {object} ctx Browser plugin context with locale and remote services.
 * @param {object | null} deepseekTotal Explicit DeepSeek spend total, or null to keep the current calibration.
 * @param {object[]} items Manual ledger entries to persist.
 * @returns {Promise<object>} Result stating whether the ledger was saved or why the balance was unavailable.
 */
async function saveLedger(runtime, ctx, deepseekTotal, items) {
  if (deepseekTotal !== null) {
    const calibrated = await calibrateDeepseek(runtime, ctx, deepseekTotal);
    if (!calibrated) {
      return { ok: false, reason: 'balance-unavailable' };
    }
  }
  runtime.ledger.items = items.map((item) => ({
    id: item.id,
    name: item.name.trim(),
    amount: { units: item.amount.units, scale: item.amount.scale },
  }));
  writeSpentLedger(runtime.ledger);
  publishLedger(runtime);
  return { ok: true };
}

function subscribeListener(runtime, listener) {
  runtime.listeners.add(listener);
  return () => {
    runtime.listeners.delete(listener);
  };
}

/**
 * Single owner for the balance snapshot; the caption row and status seat share it.
 * @param {object} ctx Browser plugin context with locale, accountUi, and remote services.
 * @returns {object} Balance runtime API for refreshing, polling, subscribing, and ledger edits.
 */
export function createBalanceRuntime(ctx) {
  const runtime = {
    snapshot: emptySnapshot('loading'),
    listeners: new Set(),
    inflight: undefined,
    failures: 0,
    soonTimer: null,
    tracker: readBalanceTracker(),
    ledger: readSpentLedger(),
  };
  return {
    refresh: () => refreshBalance(runtime, ctx),
    refreshSoon: (delay) => scheduleRefresh(runtime, ctx, delay),
    pollDelay: (visibilityState) => computePollDelay(runtime, visibilityState),
    dispose: () => disposeRuntime(runtime),
    subscribe: (listener) => subscribeListener(runtime, listener),
    getSnapshot: () => runtime.snapshot,
    getLedgerItems: () => readLedgerItems(runtime.ledger),
    saveLedger: (deepseekTotal, items) => saveLedger(runtime, ctx, deepseekTotal, items),
  };
}
