import { reviveDecimal, serializeDecimal } from './decimal-json.js';

// Local, per-browser-origin tracker. Each refresh compares the raw wallet
// totals with the previous observation: only a decrease becomes spend;
// an increase (top-up / new grant) resets the comparison baseline without
// changing the accumulated total. Raw decimal strings are stored so the
// accumulation does not inherit the display's two-decimal rounding.
export const BALANCE_TRACKER_KEY = 'dsh-billing-pill:balance-tracker:v1';
export const LEGACY_BALANCE_TRACKER_KEY = 'dsh-session-billing:balance-tracker:v1';

export function readBalanceTracker() {
  const tracker = new Map();
  try {
    const raw =
      window.localStorage.getItem(BALANCE_TRACKER_KEY) ??
      window.localStorage.getItem(LEGACY_BALANCE_TRACKER_KEY);
    if (raw === null) return tracker;
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || parsed.version !== 1) return tracker;
    if (parsed.currencies === null || typeof parsed.currencies !== 'object') return tracker;
    for (const [currency, entry] of Object.entries(parsed.currencies)) {
      if (entry === null || typeof entry !== 'object') continue;
      const spent = reviveDecimal(entry.spent);
      const last = reviveDecimal(entry.last);
      if (spent !== null && last !== null) tracker.set(currency, { spent, last });
    }
  } catch (_error) {
    // Storage can be disabled or corrupted; tracking still works in memory.
  }
  return tracker;
}

export function writeBalanceTracker(tracker) {
  try {
    const currencies = {};
    for (const [currency, entry] of tracker) {
      currencies[currency] = { spent: serializeDecimal(entry.spent), last: serializeDecimal(entry.last) };
    }
    window.localStorage.setItem(BALANCE_TRACKER_KEY, JSON.stringify({ version: 1, currencies }));
    window.localStorage.removeItem(LEGACY_BALANCE_TRACKER_KEY);
  } catch (_error) {
    // Keep the in-memory total if persistence is unavailable.
  }
}
