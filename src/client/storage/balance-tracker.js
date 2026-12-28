import { reviveDecimal, serializeDecimal } from './decimal-json.js';

// Local, per-browser-origin tracker. Each refresh compares the raw wallet
// totals with the previous observation: only a decrease becomes spend;
// an increase (top-up / new grant) resets the comparison baseline without
// changing the accumulated total. Raw decimal strings are stored so the
// accumulation does not inherit the display's two-decimal rounding.
export const BALANCE_TRACKER_KEY = 'dsh-billing-pill:balance-tracker:v1';
export const LEGACY_BALANCE_TRACKER_KEY = 'dsh-session-billing:balance-tracker:v1';

function originStorage() {
  // eslint-disable-next-line n/no-unsupported-features/node-builtins -- localStorage is a browser-only API, not a Node built-in
  return window.localStorage;
}

function reviveTrackerEntry(entry) {
  if (entry === null || typeof entry !== 'object') {
    return null;
  }
  const spent = reviveDecimal(entry.spent);
  const last = reviveDecimal(entry.last);
  if (spent === null || last === null) {
    return null;
  }
  return { spent, last };
}

function reviveTracker(parsed) {
  const tracker = new Map();
  if (parsed === null || typeof parsed !== 'object' || parsed.version !== 1) {
    return tracker;
  }
  if (parsed.currencies === null || typeof parsed.currencies !== 'object') {
    return tracker;
  }
  for (const [currency, entry] of Object.entries(parsed.currencies)) {
    const revived = reviveTrackerEntry(entry);
    if (revived !== null) {
      tracker.set(currency, revived);
    }
  }
  return tracker;
}

export function readBalanceTracker() {
  try {
    const storage = originStorage();
    const raw = storage.getItem(BALANCE_TRACKER_KEY) ?? storage.getItem(LEGACY_BALANCE_TRACKER_KEY);
    if (raw === null) {
      return new Map();
    }
    return reviveTracker(JSON.parse(raw));
  } catch {
    // Storage can be disabled or corrupted; tracking still works in memory.
  }
  return new Map();
}

export function writeBalanceTracker(tracker) {
  try {
    const currencies = Object.fromEntries(
      [...tracker].map(([currency, entry]) => [
        currency,
        {
          spent: serializeDecimal(entry.spent),
          last: serializeDecimal(entry.last),
        },
      ]),
    );
    const storage = originStorage();
    storage.setItem(BALANCE_TRACKER_KEY, JSON.stringify({ version: 1, currencies }));
    storage.removeItem(LEGACY_BALANCE_TRACKER_KEY);
  } catch {
    // Keep the in-memory total if persistence is unavailable.
  }
}
