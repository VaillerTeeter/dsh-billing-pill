import { BALANCE_BACKOFF_MAX_MS, BALANCE_POLL_HIDDEN_MS, BALANCE_POLL_VISIBLE_MS, BALANCE_REFRESH_SOON_MS } from '../constants.js';
import { addDecimals, compareDecimals, formatWalletAmount, subtractDecimals } from '../money/decimal.js';
import { summarizeWallets } from '../money/wallets.js';
import { readBalanceTracker, writeBalanceTracker } from '../storage/balance-tracker.js';
import { readSpentLedger, writeSpentLedger } from '../storage/spent-ledger.js';

/** Single owner for the balance snapshot; the caption row and status seat share it. */
export function createBalanceRuntime(ctx) {
  let snapshot = { status: 'loading', currencies: [], fetchedAt: 0, stale: false };
  const listeners = new Set();
  let inflight;
  let failures = 0;
  let soonTimer = null;
  const tracker = readBalanceTracker();
  const ledger = readSpentLedger();
  const emit = () => {
    for (const listener of listeners) listener();
  };
  const zero = () => ({ units: 0n, scale: 0 });
  const manualSpent = () => ledger.items.reduce((sum, item) => addDecimals(sum, item.amount), zero());
  const decorate = (currencies) => {
    const manual = manualSpent();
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
  };
  const publishLedger = () => {
    if (snapshot.status !== 'ready') return;
    const currencies = snapshot.currencies.map(item => ({ ...item }));
    decorate(currencies);
    snapshot = { ...snapshot, currencies };
    emit();
  };
  const refresh = () => {
    if (inflight !== undefined) return inflight;
    inflight = (async () => {
      try {
        const metadata = ctx.accountUi.clientMetadata(ctx.locale.getSnapshot().active);
        const result = await ctx.remote.account.getBalance(metadata);
        if (!result.ok) throw new Error('account balance request failed');
        const value = result.value;
        if (value === null) {
          failures = 0;
          snapshot = { status: 'signed-out', currencies: [], fetchedAt: 0, stale: false };
        } else if (value.status !== 'ready') {
          failures += 1;
          snapshot = snapshot.status === 'ready'
            ? { ...snapshot, stale: true }
            : { status: 'error', currencies: [], fetchedAt: 0, stale: false };
        } else {
          failures = 0;
          const currencies = summarizeWallets(value);
          for (const item of currencies) {
            const previous = tracker.get(item.currency);
            if (previous === undefined) {
              tracker.set(item.currency, { spent: { units: 0n, scale: 0 }, last: item.totalDecimal });
            } else {
              if (compareDecimals(item.totalDecimal, previous.last) < 0) {
                previous.spent = addDecimals(previous.spent, subtractDecimals(previous.last, item.totalDecimal));
              }
              previous.last = item.totalDecimal;
            }
          }
          writeBalanceTracker(tracker);
          decorate(currencies);
          snapshot = currencies.length === 0
            ? { status: 'signed-out', currencies: [], fetchedAt: 0, stale: false }
            : { status: 'ready', currencies, fetchedAt: Date.now(), stale: false };
        }
      } catch (_error) {
        failures += 1;
        snapshot = snapshot.status === 'ready'
          ? { ...snapshot, stale: true }
          : { status: 'error', currencies: [], fetchedAt: 0, stale: false };
      } finally {
        inflight = undefined;
        emit();
      }
    })();
    return inflight;
  };
  const subscribe = (listener) => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  };
  /** Debounced follow-up after a settled model call; replaces a pending short timer. */
  const refreshSoon = (delay = BALANCE_REFRESH_SOON_MS) => {
    if (soonTimer !== null) clearTimeout(soonTimer);
    soonTimer = setTimeout(() => {
      soonTimer = null;
      void refresh();
    }, Math.max(0, delay));
  };
  /** Next regular poll delay: 4s while visible, 60s hidden, capped exponential backoff on failures. */
  const pollDelay = (visibilityState) => {
    if (visibilityState !== 'visible') return BALANCE_POLL_HIDDEN_MS;
    return Math.min(BALANCE_BACKOFF_MAX_MS, BALANCE_POLL_VISIBLE_MS * (2 ** Math.min(failures, 4)));
  };
  const dispose = () => {
    if (soonTimer !== null) {
      clearTimeout(soonTimer);
      soonTimer = null;
    }
  };
  const getLedgerItems = () => ledger.items.map(item => ({
    id: item.id,
    name: item.name,
    amount: { units: item.amount.units, scale: item.amount.scale },
  }));
  /**
   * Save the manual CNY ledger. A non-null DeepSeek total is an explicit
   * recalibration: read a fresh balance first, then set the offset so that
   * DeepSeek spend equals the supplied total at that moment. Future balance
   * decreases still add to autoSpent and therefore to DeepSeek spend.
   */
  const saveLedger = async (deepseekTotal, items) => {
    if (deepseekTotal !== null) {
      const cny = snapshot.status === 'ready'
        ? snapshot.currencies.find(item => item.currency === 'CNY')
        : undefined;
      const current = cny === undefined ? zero() : cny.deepseekSpentDecimal;
      if (compareDecimals(deepseekTotal, current) !== 0) {
        await refresh();
        if (snapshot.status !== 'ready' || snapshot.stale) {
          return { ok: false, reason: 'balance-unavailable' };
        }
        const tracked = tracker.get('CNY');
        const autoSpent = tracked === undefined ? zero() : tracked.spent;
        ledger.offsets.set('CNY', subtractDecimals(deepseekTotal, autoSpent));
      }
    }
    ledger.items = items.map(item => ({
      id: item.id,
      name: item.name.trim(),
      amount: { units: item.amount.units, scale: item.amount.scale },
    }));
    writeSpentLedger(ledger);
    publishLedger();
    return { ok: true };
  };
  return {
    refresh, refreshSoon, pollDelay, dispose, subscribe,
    getSnapshot: () => snapshot,
    getLedgerItems,
    saveLedger,
  };
}
