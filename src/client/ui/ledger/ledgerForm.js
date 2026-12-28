import { decimalToPlainString, parseUserAmount } from '../../money/decimal.js';

const LEDGER_NAME_MAX_LENGTH = 60;

export function initialLedgerItems(balanceRuntime) {
  return balanceRuntime.getLedgerItems().map((item) => ({
    id: item.id,
    name: item.name,
    amount: decimalToPlainString(item.amount),
  }));
}

export function validateLedgerDraft({ deepseekText, deepseekDirty, items }) {
  let deepseekTotal = null;
  if (deepseekDirty) {
    deepseekTotal = parseUserAmount(deepseekText);
    if (deepseekTotal === null) {
      return { ok: false, errorKey: 'ledgerErrorAmount' };
    }
  }
  const parsedItems = [];
  for (const item of items) {
    const name = item.name.trim();
    if (name === '' || name.length > LEDGER_NAME_MAX_LENGTH) {
      return { ok: false, errorKey: 'ledgerErrorName' };
    }
    const amount = parseUserAmount(item.amount);
    if (amount === null) {
      return { ok: false, errorKey: 'ledgerErrorAmount' };
    }
    parsedItems.push({ id: item.id, name, amount });
  }
  return { ok: true, deepseekTotal, parsedItems };
}

export function saveFailureKey(result) {
  return result && result.reason === 'balance-unavailable'
    ? 'ledgerErrorBalance'
    : 'ledgerErrorSave';
}

export async function saveLedgerOrFailure(balanceRuntime, deepseekTotal, parsedItems) {
  try {
    return await balanceRuntime.saveLedger(deepseekTotal, parsedItems);
  } catch {
    return { ok: false, reason: 'save-failed' };
  }
}
