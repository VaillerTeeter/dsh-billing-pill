import { reviveDecimal, serializeDecimal } from './decimal-json.js';

// Manual ledger: a CNY DeepSeek calibration offset plus arbitrary
// "name + amount" entries (all CNY). The displayed DeepSeek spend stays
// autoSpent + offset, so future balance decreases keep accumulating on
// top of a value copied from the official website.
export const SPENT_LEDGER_KEY = 'dsh-billing-pill:spent-ledger:v1';
export const LEGACY_SPENT_LEDGER_KEY = 'dsh-session-billing:spent-ledger:v1';
let ledgerIdCounter = 0;

export function makeLedgerId() {
  ledgerIdCounter += 1;
  return `ledger-${Date.now().toString(36)}-${ledgerIdCounter}-${Math.random().toString(36).slice(2, 7)}`;
}

export function readSpentLedger() {
  const ledger = { offsets: new Map(), items: [] };
  try {
    const raw =
      window.localStorage.getItem(SPENT_LEDGER_KEY) ??
      window.localStorage.getItem(LEGACY_SPENT_LEDGER_KEY);
    if (raw === null) return ledger;
    const parsed = JSON.parse(raw);
    if (parsed === null || typeof parsed !== 'object' || parsed.version !== 1) return ledger;
    if (parsed.offsets !== null && typeof parsed.offsets === 'object') {
      for (const [currency, value] of Object.entries(parsed.offsets)) {
        const offset = reviveDecimal(value);
        if (offset !== null) ledger.offsets.set(currency, offset);
      }
    }
    if (Array.isArray(parsed.items)) {
      for (const entry of parsed.items) {
        if (entry === null || typeof entry !== 'object') continue;
        if (typeof entry.id !== 'string' || typeof entry.name !== 'string') continue;
        const name = entry.name.trim();
        if (name === '' || name.length > 60) continue;
        const amount = reviveDecimal(entry.amount);
        if (amount === null || amount.units < 0n) continue;
        ledger.items.push({ id: entry.id, name, amount });
      }
    }
  } catch (_error) {
    // Corrupt or unavailable storage starts from an empty ledger.
  }
  return ledger;
}

export function writeSpentLedger(ledger) {
  try {
    const offsets = {};
    for (const [currency, offset] of ledger.offsets) offsets[currency] = serializeDecimal(offset);
    const items = ledger.items.map(item => ({
      id: item.id,
      name: item.name,
      amount: serializeDecimal(item.amount),
    }));
    window.localStorage.setItem(SPENT_LEDGER_KEY, JSON.stringify({ version: 1, offsets, items }));
    window.localStorage.removeItem(LEGACY_SPENT_LEDGER_KEY);
  } catch (_error) {
    // Keep the in-memory ledger if persistence is unavailable.
  }
}
