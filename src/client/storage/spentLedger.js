import { reviveDecimal, serializeDecimal } from './decimalJson.js';

// Manual ledger: a CNY DeepSeek calibration offset plus arbitrary
// "name + amount" entries (all CNY). The displayed DeepSeek spend stays
// autoSpent + offset, so future balance decreases keep accumulating on
// top of a value copied from the official website.
export const SPENT_LEDGER_KEY = 'dsh-billing-pill:spent-ledger:v1';
export const LEGACY_SPENT_LEDGER_KEY = 'dsh-session-billing:spent-ledger:v1';
let ledgerIdCounter = 0;

function originStorage() {
  // eslint-disable-next-line n/no-unsupported-features/node-builtins -- localStorage is a browser-only API, not a Node built-in
  return window.localStorage;
}

function emptySpentLedger() {
  return { offsets: new Map(), items: [] };
}

export function makeLedgerId() {
  ledgerIdCounter += 1;
  // eslint-disable-next-line n/no-unsupported-features/node-builtins -- Web Crypto is a browser API here, not a Node client built-in
  const random = globalThis.crypto.getRandomValues(new Uint32Array(1))[0].toString(36);
  return `ledger-${Date.now().toString(36)}-${ledgerIdCounter}-${random}`;
}

function reviveLedgerOffsets(offsets) {
  const revived = new Map();
  if (offsets === null || typeof offsets !== 'object') {
    return revived;
  }
  for (const [currency, value] of Object.entries(offsets)) {
    const offset = reviveDecimal(value);
    if (offset !== null) {
      revived.set(currency, offset);
    }
  }
  return revived;
}

function reviveLedgerItem(entry) {
  if (entry === null || typeof entry !== 'object') {
    return null;
  }
  if (typeof entry.id !== 'string' || typeof entry.name !== 'string') {
    return null;
  }
  const name = entry.name.trim();
  if (name === '' || name.length > 60) {
    return null;
  }
  const amount = reviveDecimal(entry.amount);
  if (amount === null || amount.units < 0n) {
    return null;
  }
  return { id: entry.id, name, amount };
}

function reviveLedgerItems(entries) {
  const items = [];
  if (!Array.isArray(entries)) {
    return items;
  }
  for (const entry of entries) {
    const item = reviveLedgerItem(entry);
    if (item !== null) {
      items.push(item);
    }
  }
  return items;
}

function reviveSpentLedger(parsed) {
  const ledger = emptySpentLedger();
  if (parsed === null || typeof parsed !== 'object' || parsed.version !== 1) {
    return ledger;
  }
  ledger.offsets = reviveLedgerOffsets(parsed.offsets);
  ledger.items = reviveLedgerItems(parsed.items);
  return ledger;
}

export function readSpentLedger() {
  try {
    const storage = originStorage();
    const raw = storage.getItem(SPENT_LEDGER_KEY) ?? storage.getItem(LEGACY_SPENT_LEDGER_KEY);
    if (raw === null) {
      return emptySpentLedger();
    }
    return reviveSpentLedger(JSON.parse(raw));
  } catch {
    // Corrupt or unavailable storage starts from an empty ledger.
  }
  return emptySpentLedger();
}

export function writeSpentLedger(ledger) {
  try {
    const offsets = Object.fromEntries(
      [...ledger.offsets].map(([currency, offset]) => [currency, serializeDecimal(offset)]),
    );
    const items = ledger.items.map((item) => ({
      id: item.id,
      name: item.name,
      amount: serializeDecimal(item.amount),
    }));
    const storage = originStorage();
    storage.setItem(SPENT_LEDGER_KEY, JSON.stringify({ version: 1, offsets, items }));
    storage.removeItem(LEGACY_SPENT_LEDGER_KEY);
  } catch {
    // Keep the in-memory ledger if persistence is unavailable.
  }
}
